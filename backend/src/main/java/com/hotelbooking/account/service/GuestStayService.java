package com.hotelbooking.account.service;

import com.hotelbooking.account.db.BookingHistoryRepository;
import com.hotelbooking.account.db.GuestStayRepository;
import com.hotelbooking.account.model.AccountSummary;
import com.hotelbooking.account.model.CancellationResult;
import com.hotelbooking.account.model.MyBooking;
import com.hotelbooking.account.model.MyBookingDetails;
import com.hotelbooking.account.model.MyReview;
import com.hotelbooking.account.model.MyReviewRequest;
import com.hotelbooking.account.model.StayStage;
import com.hotelbooking.booking.db.BookingEntity;
import com.hotelbooking.booking.model.BookingDto;
import com.hotelbooking.booking.model.PricingStatus;
import com.hotelbooking.booking.service.BookingService;
import com.hotelbooking.guest.db.GuestEntity;
import com.hotelbooking.hotel.db.HotelEntity;
import com.hotelbooking.hotel.db.HotelRepository;
import com.hotelbooking.refund.model.RefundDto;
import com.hotelbooking.refund.service.RefundPolicyService;
import com.hotelbooking.review.db.ReviewEntity;
import com.hotelbooking.review.db.ReviewRepository;
import com.hotelbooking.review.model.ReviewStatus;
import com.hotelbooking.room.db.RoomEntity;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Bookings, cancellations and reviews of the signed-in guest.
 * The guest is always taken from the login, never from the request, and every query is limited to that guest:
 * a booking of another guest answers 404, exactly like a booking that does not exist.
 */
@Service
@Slf4j
@Transactional(readOnly = true)
public class GuestStayService {

    public enum Scope { ALL, UPCOMING, PAST, CANCELLED }

    private final GuestAccountService accounts;
    private final GuestStayRepository stays;
    private final BookingHistoryRepository history;
    private final HotelRepository hotels;
    private final ReviewRepository reviews;
    private final BookingService bookingService;
    private final RefundPolicyService refundPolicy;
    private Clock clock = Clock.systemDefaultZone();

    public GuestStayService(GuestAccountService accounts, GuestStayRepository stays,
                            BookingHistoryRepository history, HotelRepository hotels,
                            ReviewRepository reviews, BookingService bookingService, RefundPolicyService refundPolicy) {
        this.accounts = accounts;
        this.stays = stays;
        this.history = history;
        this.hotels = hotels;
        this.reviews = reviews;
        this.bookingService = bookingService;
        this.refundPolicy = refundPolicy;
    }

    /** Tests set a fixed time. */
    void setClock(Clock clock) {
        this.clock = clock;
    }

    public static Scope parseScope(String scope) {
        if (scope == null || scope.isBlank()) {
            return Scope.ALL;
        }
        try {
            return Scope.valueOf(scope.strip().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "scope: одно из значений all, upcoming, past, cancelled");
        }
    }

    public AccountSummary summary(String username) {
        GuestEntity guest = accounts.currentAccount(username).getGuest();
        List<MyBooking> all = toMyBookings(stays.findAllOfGuest(guest.getGuestId()), guest.getGuestId());

        MyBooking current = all.stream().filter(b -> b.stage() == StayStage.CURRENT)
                .min(Comparator.comparing(MyBooking::expectedArrival)).orElse(null);
        List<MyBooking> upcoming = byStage(all, StayStage.UPCOMING);
        MyBooking next = upcoming.stream().min(Comparator.comparing(MyBooking::expectedArrival)).orElse(null);
        List<MyBooking> completed = byStage(all, StayStage.COMPLETED);

        long nights = completed.stream().map(MyBooking::nights).filter(Objects::nonNull).mapToLong(Long::longValue).sum();
        int hotelsVisited = (int) completed.stream().map(b -> b.hotel().hotelId()).distinct().count();
        List<MyBooking> awaitingReview = completed.stream().filter(MyBooking::canReview).toList();

        return new AccountSummary(guest.getFirstName(), current, next, upcoming.size(), completed.size(),
                byStage(all, StayStage.CANCELLED).size(), nights, hotelsVisited, awaitingReview);
    }

    /**
     * Bookings of the guest. Upcoming: the stay in progress first, then by arrival date.
     * Past and cancelled: newest first.
     */
    public List<MyBooking> bookings(String username, Scope scope) {
        Long guestId = currentGuestId(username);
        List<MyBooking> all = toMyBookings(stays.findAllOfGuest(guestId), guestId);
        return switch (scope) {
            case ALL -> all;
            case UPCOMING -> all.stream()
                    .filter(b -> b.stage() == StayStage.CURRENT || b.stage() == StayStage.UPCOMING)
                    .sorted(Comparator.comparing((MyBooking b) -> b.stage() != StayStage.CURRENT)
                            .thenComparing(MyBooking::expectedArrival))
                    .toList();
            case PAST -> byStage(all, StayStage.COMPLETED);
            case CANCELLED -> byStage(all, StayStage.CANCELLED);
        };
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public MyBookingDetails booking(String username, Long bookingId) {
        Long guestId = currentGuestId(username);
        BookingEntity booking = owned(bookingId, guestId);
        MyBooking view = toMyBookings(List.of(booking), guestId).getFirst();
        List<RefundDto> refunds = stays.findRefunds(bookingId, guestId).stream().map(RefundDto::fromEntity).toList();
        return new MyBookingDetails(view, history.findByBooking(bookingId), refunds,
                stays.hasActiveKeycard(bookingId),
                view.canCancel() ? StayRules.preview(refundPolicy.quote(booking, now())) : null);
    }

    /**
     * Cancels a booking of the guest. The refund amount is shown by the hotel rules; the refund itself is issued
     * by the front desk (POST /api/bookings/{id}/refund), the same as for a cancellation made at the desk.
     */
    @Transactional
    public CancellationResult cancel(String username, Long bookingId) {
        Long guestId = currentGuestId(username);
        BookingEntity booking = stays.lockOwned(bookingId, guestId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Бронь не найдена"));
        if (!StayRules.canCancel(booking, now())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, StayRules.whyNotCancellable(booking));
        }
        bookingService.cancel(bookingId);
        BookingEntity cancelled = owned(bookingId, guestId);
        log.info("Guest id={} cancelled booking id={} in the personal account", guestId, bookingId);
        return new CancellationResult(toMyBookings(List.of(cancelled), guestId).getFirst(),
                refundPolicy.quote(cancelled, now()));
    }

    public List<MyReview> reviews(String username) {
        return stays.findReviews(currentGuestId(username)).stream().map(MyReview::fromEntity).toList();
    }

    /** A review of a finished stay. It waits for the administrator (status PENDING) like every other review. */
    @Transactional
    public MyReview createReview(String username, MyReviewRequest request) {
        GuestEntity guest = accounts.currentAccount(username).getGuest();
        BookingEntity booking = owned(request.bookingId(), guest.getGuestId());
        if (StayRules.stage(booking) != StayStage.COMPLETED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Отзыв можно оставить после выезда из отеля");
        }
        if (stays.reviewExistsForBooking(booking.getBookingId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Отзыв об этом проживании уже оставлен");
        }
        HotelEntity hotel = hotels.findById(booking.getRoom().getHotelId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT, "Отель больше не доступен"));

        ReviewEntity review = new ReviewEntity();
        review.setHotel(hotel);
        review.setGuestId(guest.getGuestId());
        review.setBookingId(booking.getBookingId());
        review.setAuthorName(authorName(guest));
        review.setRating(request.rating().shortValue());
        review.setComment(request.comment().strip());
        review.setStatus(ReviewStatus.PENDING);
        try {
            review = reviews.saveAndFlush(review);
        } catch (DataIntegrityViolationException exception) {
            // The same stay was reviewed by a parallel request.
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Отзыв об этом проживании уже оставлен", exception);
        }
        log.info("Guest id={} reviewed booking id={} (review id={})",
                guest.getGuestId(), booking.getBookingId(), review.getReviewId());
        return MyReview.fromEntity(review);
    }

    /** "Riley M.": the review is public, so only the first letter of the last name is shown. */
    static String authorName(GuestEntity guest) {
        String last = guest.getLastName() == null ? "" : guest.getLastName().strip();
        return last.isEmpty() ? guest.getFirstName() : guest.getFirstName() + " " + last.charAt(0) + ".";
    }

    private Long currentGuestId(String username) {
        return accounts.currentAccount(username).getGuest().getGuestId();
    }

    private BookingEntity owned(Long bookingId, Long guestId) {
        return stays.findOwned(bookingId, guestId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Бронь не найдена"));
    }

    private OffsetDateTime now() {
        return OffsetDateTime.now(clock);
    }

    private static List<MyBooking> byStage(List<MyBooking> bookings, StayStage stage) {
        return bookings.stream().filter(b -> b.stage() == stage).toList();
    }

    /** Loads the hotels and reviewed stays once for the whole list. */
    private List<MyBooking> toMyBookings(Collection<BookingEntity> bookings, Long guestId) {
        if (bookings.isEmpty()) {
            return List.of();
        }
        Set<Long> hotelIds = bookings.stream().map(b -> b.getRoom().getHotelId()).collect(Collectors.toSet());
        Map<Long, HotelEntity> hotelsById = hotels.findAllById(hotelIds).stream()
                .collect(Collectors.toMap(HotelEntity::getHotelId, Function.identity()));
        Set<Long> reviewed = new HashSet<>(stays.findReviewedBookingIds(guestId));
        OffsetDateTime now = now();
        return bookings.stream().map(b -> toMyBooking(b, hotelsById, reviewed, now)).toList();
    }

    private static MyBooking toMyBooking(BookingEntity booking, Map<Long, HotelEntity> hotelsById,
                                         Set<Long> reviewed, OffsetDateTime now) {
        RoomEntity room = booking.getRoom();
        HotelEntity hotel = hotelsById.get(room.getHotelId());
        MyBooking.Hotel hotelView = hotel == null
                ? new MyBooking.Hotel(room.getHotelId(), null, null, null)
                : new MyBooking.Hotel(hotel.getHotelId(), hotel.getName(), hotel.getCity(), hotel.getAddress());
        return new MyBooking(
                booking.getBookingId(),
                booking.getState(),
                StayRules.stage(booking),
                booking.getExpectedArrival(),
                booking.getExpectedDeparture(),
                BookingDto.nightsFor(booking),
                booking.getAgreedTotal(),
                hotelView,
                new MyBooking.Room(room.getRoomId(), room.getRoomNumber(), room.getRoomType(), booking.getAgreedNightlyRate()),
                booking.getCreatedAt(),
                booking.getCheckedOutAt(),
                booking.getCancelledAt(),
                StayRules.canCancel(booking, now),
                StayRules.canReview(booking, reviewed.contains(booking.getBookingId())),
                PricingStatus.fromTotal(booking.getAgreedTotal()));
    }
}
