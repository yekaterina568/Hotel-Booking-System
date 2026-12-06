package com.hotelbooking.account.service;

import com.hotelbooking.account.db.BookingHistoryRepository;
import com.hotelbooking.account.db.GuestAccountEntity;
import com.hotelbooking.account.db.GuestStayRepository;
import com.hotelbooking.account.model.AccountSummary;
import com.hotelbooking.account.model.CancellationResult;
import com.hotelbooking.account.model.MyBooking;
import com.hotelbooking.account.model.MyBookingDetails;
import com.hotelbooking.account.model.MyReview;
import com.hotelbooking.account.model.MyReviewRequest;
import com.hotelbooking.account.model.StayStage;
import com.hotelbooking.booking.db.BookingEntity;
import com.hotelbooking.booking.model.BookingState;
import com.hotelbooking.booking.service.BookingService;
import com.hotelbooking.guest.db.GuestEntity;
import com.hotelbooking.hotel.db.HotelEntity;
import com.hotelbooking.hotel.db.HotelRepository;
import com.hotelbooking.refund.service.RefundPolicy;
import com.hotelbooking.refund.service.RefundPolicyService;
import com.hotelbooking.review.db.ReviewEntity;
import com.hotelbooking.review.db.ReviewRepository;
import com.hotelbooking.review.model.ReviewStatus;
import com.hotelbooking.room.db.RoomEntity;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Bookings, cancellation and reviews of the signed-in guest. Repositories are mocked, time is fixed. */
class GuestStayServiceTest {

    private static final OffsetDateTime NOW = OffsetDateTime.parse("2027-01-10T12:00:00+05:00");
    private static final Long GUEST_ID = 3L;

    private GuestAccountService accounts;
    private GuestStayRepository stays;
    private BookingHistoryRepository history;
    private HotelRepository hotels;
    private ReviewRepository reviews;
    private BookingService bookingService;
    private RefundPolicyService refundPolicy;
    private GuestStayService service;
    private GuestEntity guest;

    @BeforeEach
    void setUp() {
        accounts = mock(GuestAccountService.class);
        stays = mock(GuestStayRepository.class);
        history = mock(BookingHistoryRepository.class);
        hotels = mock(HotelRepository.class);
        reviews = mock(ReviewRepository.class);
        bookingService = mock(BookingService.class);
        refundPolicy = mock(RefundPolicyService.class);
        service = new GuestStayService(accounts, stays, history, hotels, reviews, bookingService, refundPolicy);
        service.setClock(Clock.fixed(NOW.toInstant(), NOW.getOffset()));

        guest = new GuestEntity();
        guest.setGuestId(GUEST_ID);
        guest.setFirstName("Riley");
        guest.setLastName("Morgan");
        GuestAccountEntity account = new GuestAccountEntity();
        account.setUsername("riley");
        account.setGuest(guest);
        when(accounts.currentAccount("riley")).thenReturn(account);

        HotelEntity hotel = new HotelEntity();
        hotel.setHotelId(1L);
        hotel.setName("Grand Almaty");
        hotel.setCity("Almaty");
        when(hotels.findAllById(any())).thenReturn(List.of(hotel));
        when(hotels.findById(1L)).thenReturn(Optional.of(hotel));
        when(stays.findReviewedBookingIds(GUEST_ID)).thenReturn(List.of());
        when(history.findByBooking(anyLong())).thenReturn(List.of());
    }

    private BookingEntity booking(long id, BookingState state, OffsetDateTime arrival, int nights) {
        RoomEntity room = new RoomEntity();
        room.setRoomId(10L);
        room.setHotelId(1L);
        room.setRoomNumber(101);
        room.setPricePerNight(new BigDecimal("50.00"));
        BookingEntity b = new BookingEntity();
        b.setBookingId(id);
        b.setGuest(guest);
        b.setRoom(room);
        b.setState(state);
        b.setExpectedArrival(arrival);
        b.setExpectedDeparture(arrival.plusDays(nights));
        b.setPricedNights(nights);
        b.setAgreedNightlyRate(new BigDecimal("50.00"));
        b.setAgreedTotal(b.getAgreedNightlyRate().multiply(BigDecimal.valueOf(nights)));
        if (state == BookingState.CHECKEDOUT) b.setCheckedOutAt(arrival.plusDays(nights));
        if (state == BookingState.CANCELLED) b.setCancelledAt(arrival.minusDays(20));
        return b;
    }

    @Test
    @DisplayName("112. Someone else's booking answers 404 and can't be cancelled")
    void foreignBooking_isNotFound() {
        when(stays.findOwned(9L, GUEST_ID)).thenReturn(Optional.empty());

        assertEquals(HttpStatus.NOT_FOUND,
                assertThrows(ResponseStatusException.class, () -> service.booking("riley", 9L)).getStatusCode());
        assertEquals(HttpStatus.NOT_FOUND,
                assertThrows(ResponseStatusException.class, () -> service.cancel("riley", 9L)).getStatusCode());
        verify(bookingService, never()).cancel(anyLong());
    }

    @Test
    @DisplayName("113. Cancelling 10 days before arrival: the page shows 100%, the cancellation returns the refund quote")
    void cancel_beforeArrival() {
        BookingEntity b = booking(5L, BookingState.CONFIRMED, NOW.plusDays(10), 3);
        when(stays.findOwned(5L, GUEST_ID)).thenReturn(Optional.of(b));
        when(stays.lockOwned(5L, GUEST_ID)).thenReturn(Optional.of(b));
        when(stays.findRefunds(5L, GUEST_ID)).thenReturn(List.of());
        when(refundPolicy.quote(b, NOW)).thenAnswer(invocation ->
                RefundPolicy.quote(b, NOW, new BigDecimal("100.00"), BigDecimal.ZERO));
        when(bookingService.cancel(5L)).thenAnswer(inv -> {
            b.setState(BookingState.CANCELLED);
            b.setCancelledAt(NOW);
            return null;
        });

        MyBookingDetails details = service.booking("riley", 5L);
        assertTrue(details.booking().canCancel());
        assertEquals(100, details.cancellation().refundPercent());
        assertEquals(new BigDecimal("100.00"), details.cancellation().refundAmount());

        CancellationResult result = service.cancel("riley", 5L);
        verify(bookingService).cancel(5L);
        assertEquals(StayStage.CANCELLED, result.booking().stage());
        assertFalse(result.booking().canCancel());
        assertTrue(result.refund().eligible());
        assertEquals(new BigDecimal("100.00"), result.refund().refundAmount());
    }

    @Test
    @DisplayName("114. After the arrival time the guest can't cancel online: 409 and the booking is untouched")
    void cancel_afterArrival() {
        BookingEntity b = booking(5L, BookingState.CONFIRMED, NOW.minusHours(2), 3);
        when(stays.findOwned(5L, GUEST_ID)).thenReturn(Optional.of(b));
        when(stays.lockOwned(5L, GUEST_ID)).thenReturn(Optional.of(b));
        when(stays.findRefunds(5L, GUEST_ID)).thenReturn(List.of());

        assertNull(service.booking("riley", 5L).cancellation());
        ResponseStatusException e = assertThrows(ResponseStatusException.class, () -> service.cancel("riley", 5L));
        assertEquals(HttpStatus.CONFLICT, e.getStatusCode());
        verify(bookingService, never()).cancel(anyLong());
        assertEquals(BookingState.CONFIRMED, b.getState());
    }

    @Test
    @DisplayName("115. Lists: upcoming shows the current stay first, then by arrival; past and cancelled are separate")
    void bookings_byScope() {
        BookingEntity later = booking(1L, BookingState.CONFIRMED, NOW.plusDays(30), 2);
        BookingEntity sooner = booking(2L, BookingState.CONFIRMED, NOW.plusDays(5), 2);
        BookingEntity current = booking(3L, BookingState.CHECKEDIN, NOW.minusDays(1), 3);
        BookingEntity past = booking(4L, BookingState.CHECKEDOUT, NOW.minusDays(40), 2);
        BookingEntity cancelled = booking(6L, BookingState.CANCELLED, NOW.plusDays(50), 1);
        when(stays.findAllOfGuest(GUEST_ID)).thenReturn(List.of(cancelled, later, sooner, current, past));

        assertEquals(List.of(3L, 2L, 1L), ids(service.bookings("riley", GuestStayService.Scope.UPCOMING)));
        assertEquals(List.of(4L), ids(service.bookings("riley", GuestStayService.Scope.PAST)));
        assertEquals(List.of(6L), ids(service.bookings("riley", GuestStayService.Scope.CANCELLED)));
        assertEquals(5, service.bookings("riley", GuestStayService.parseScope(null)).size());
        assertEquals(GuestStayService.Scope.PAST, GuestStayService.parseScope(" Past "));
        assertEquals(HttpStatus.BAD_REQUEST, assertThrows(ResponseStatusException.class,
                () -> GuestStayService.parseScope("tomorrow")).getStatusCode());
    }

    @Test
    @DisplayName("116. Review: only after check-out, once per stay; author shown as 'Riley M.' and sent to moderation")
    void createReview() {
        BookingEntity upcoming = booking(2L, BookingState.CONFIRMED, NOW.plusDays(5), 2);
        BookingEntity reviewed = booking(4L, BookingState.CHECKEDOUT, NOW.minusDays(40), 2);
        BookingEntity finished = booking(7L, BookingState.CHECKEDOUT, NOW.minusDays(10), 2);
        when(stays.findOwned(2L, GUEST_ID)).thenReturn(Optional.of(upcoming));
        when(stays.findOwned(4L, GUEST_ID)).thenReturn(Optional.of(reviewed));
        when(stays.findOwned(7L, GUEST_ID)).thenReturn(Optional.of(finished));
        when(stays.reviewExistsForBooking(4L)).thenReturn(true);
        when(reviews.saveAndFlush(any(ReviewEntity.class))).thenAnswer(inv -> {
            ReviewEntity r = inv.getArgument(0);
            r.setReviewId(30L);
            return r;
        });

        assertEquals(HttpStatus.CONFLICT, assertThrows(ResponseStatusException.class,
                () -> service.createReview("riley", new MyReviewRequest(2L, 5, "Great"))).getStatusCode());
        assertEquals(HttpStatus.CONFLICT, assertThrows(ResponseStatusException.class,
                () -> service.createReview("riley", new MyReviewRequest(4L, 5, "Again"))).getStatusCode());

        MyReview review = service.createReview("riley", new MyReviewRequest(7L, 4, "  Quiet room, kind staff  "));

        ArgumentCaptor<ReviewEntity> saved = ArgumentCaptor.forClass(ReviewEntity.class);
        verify(reviews).saveAndFlush(saved.capture());
        assertEquals(GUEST_ID, saved.getValue().getGuestId());
        assertEquals(7L, saved.getValue().getBookingId());
        assertEquals("Riley M.", saved.getValue().getAuthorName());
        assertEquals(ReviewStatus.PENDING, saved.getValue().getStatus());
        assertEquals("Quiet room, kind staff", review.comment());
        assertEquals("Grand Almaty", review.hotelName());
        assertEquals(4, review.rating());
    }

    @Test
    @DisplayName("117. Overview: current and next stay, counters and stays waiting for a review")
    void summary() {
        when(stays.findAllOfGuest(GUEST_ID)).thenReturn(List.of(
                booking(1L, BookingState.CONFIRMED, NOW.plusDays(30), 2),
                booking(2L, BookingState.CONFIRMED, NOW.plusDays(5), 2),
                booking(3L, BookingState.CHECKEDIN, NOW.minusDays(1), 3),
                booking(4L, BookingState.CHECKEDOUT, NOW.minusDays(40), 2),
                booking(5L, BookingState.CHECKEDOUT, NOW.minusDays(90), 4),
                booking(6L, BookingState.CANCELLED, NOW.plusDays(50), 1)));
        when(stays.findReviewedBookingIds(GUEST_ID)).thenReturn(List.of(5L));

        AccountSummary summary = service.summary("riley");

        assertEquals("Riley", summary.firstName());
        assertNotNull(summary.currentStay());
        assertEquals(3L, summary.currentStay().bookingId());
        assertEquals(2L, summary.nextStay().bookingId());
        assertEquals(2, summary.upcomingStays());
        assertEquals(2, summary.completedStays());
        assertEquals(1, summary.cancelledStays());
        assertEquals(6, summary.nightsStayed());
        assertEquals(1, summary.hotelsVisited());
        assertEquals(List.of(4L), ids(summary.awaitingReview()));
    }

    private static List<Long> ids(List<MyBooking> bookings) {
        return bookings.stream().map(MyBooking::bookingId).toList();
    }
}
