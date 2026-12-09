package com.hotelbooking.account.service;

import com.hotelbooking.account.model.GuestBookingRequest;
import com.hotelbooking.booking.db.BookingEntity;
import com.hotelbooking.booking.db.BookingRepository;
import com.hotelbooking.booking.model.BookingDto;
import com.hotelbooking.booking.service.AvailabilityService;
import com.hotelbooking.booking.service.BookingService;
import com.hotelbooking.config.ApiProblem;
import com.hotelbooking.hotel.model.HotelDto;
import com.hotelbooking.hotel.service.HotelService;
import com.hotelbooking.room.db.RoomEntity;
import com.hotelbooking.room.model.RoomDto;
import com.hotelbooking.room.model.RoomType;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Objects;

import static com.hotelbooking.booking.service.StaySchedule.CHECK_IN;
import static com.hotelbooking.booking.service.StaySchedule.CHECK_OUT;

@Service
@Transactional(readOnly = true)
public class GuestReservationService {
    private final GuestAccountService accounts;
    private final HotelService hotels;
    private final AvailabilityService availability;
    private final BookingService bookings;
    private final BookingRepository bookingRecords;
    private final ZoneId zone;

    public GuestReservationService(GuestAccountService accounts, HotelService hotels,
                                   AvailabilityService availability, BookingService bookings,
                                   BookingRepository bookingRecords,
                                   @Value("${hotel.reporting-zone}") String zone) {
        this.accounts = accounts;
        this.hotels = hotels;
        this.availability = availability;
        this.bookings = bookings;
        this.bookingRecords = bookingRecords;
        this.zone = ZoneId.of(zone);
    }

    public List<HotelDto> hotels(String username) {
        accounts.currentAccount(username);
        return hotels.findAll();
    }

    public Availability available(String username, Long hotelId, LocalDate from, LocalDate to, RoomType roomType) {
        accounts.currentAccount(username);
        return publicAvailability(hotelId, from, to, roomType);
    }

    public Availability publicAvailability(Long hotelId, LocalDate from, LocalDate to, RoomType roomType) {
        if (hotelId != null) hotels.findHotel(hotelId);
        if (from == null && to == null) return availability(List.of());
        validateDates(from, to);
        var rooms = availability.findAvailableRooms(from.atTime(CHECK_IN).atZone(zone).toOffsetDateTime(),
                to.atTime(CHECK_OUT).atZone(zone).toOffsetDateTime(), roomType).stream()
                .filter(room -> hotelId == null || Objects.equals(room.hotelId(), hotelId))
                .map(AvailableRoom::from)
                .toList();
        return availability(rooms);
    }

    private Availability availability(List<AvailableRoom> rooms) {
        return new Availability(zone.getId(), LocalDate.now(zone), CHECK_IN, CHECK_OUT,
                BookingService.MAX_STAY_NIGHTS, rooms);
    }

    @Transactional
    public BookingDto create(String username, GuestBookingRequest request) {
        var account = accounts.currentAccount(username);
        LocalDate from = request.arrivalDate();
        LocalDate to = request.departureDate();
        if (from == null && request.expectedArrival() != null) {
            from = request.expectedArrival().atZoneSameInstant(zone).toLocalDate();
        }
        if (to == null && request.expectedDeparture() != null) {
            to = request.expectedDeparture().atZoneSameInstant(zone).toLocalDate();
        }
        String stay = request.roomId() + ":" + from + ":" + to;
        if (request.operationKey() != null) {
            Long guestId = account.getGuest().getGuestId();
            bookingRecords.lockGuestOperations(guestId);
            var previous = bookingRecords.findByGuest_GuestIdAndGuestOperationKey(guestId, request.operationKey());
            if (previous.isPresent()) {
                if (!stay.equals(previous.get().getGuestOperationStay())) {
                    throw new ApiProblem(HttpStatus.CONFLICT, "BOOKING_OPERATION_MISMATCH",
                            "This booking request was already used with different stay details.");
                }
                return BookingDto.fromEntity(previous.get());
            }
        }
        validateDates(from, to);
        RoomEntity room = new RoomEntity();
        room.setRoomId(request.roomId());
        BookingEntity booking = new BookingEntity();
        booking.setGuest(account.getGuest());
        booking.setRoom(room);
        booking.setExpectedArrival(from.atTime(CHECK_IN).atZone(zone).toOffsetDateTime());
        booking.setExpectedDeparture(to.atTime(CHECK_OUT).atZone(zone).toOffsetDateTime());
        if (request.operationKey() != null) {
            booking.setGuestOperationKey(request.operationKey());
            booking.setGuestOperationStay(stay);
        }
        return bookings.create(booking);
    }

    private void validateDates(LocalDate from, LocalDate to) {
        if (from == null || to == null || from.isBefore(LocalDate.now(zone)) || to.getYear() > 9999
                || !to.isAfter(from) || ChronoUnit.DAYS.between(from, to) > BookingService.MAX_STAY_NIGHTS) {
            throw new ApiProblem(HttpStatus.BAD_REQUEST, "INVALID_STAY_DATES",
                    "Choose today or a later arrival and a departure 1 to 30 nights after arrival.");
        }
    }

    public record Availability(String zone, LocalDate today, LocalTime checkInTime, LocalTime checkOutTime,
                               long maxStayNights, List<AvailableRoom> rooms) {}

    public record AvailableRoom(Long roomId, Integer roomNumber, RoomType roomType, BigDecimal pricePerNight,
                                Long hotelId, boolean availableForStay) {
        static AvailableRoom from(RoomDto room) {
            return new AvailableRoom(room.roomId(), room.roomNumber(), room.roomType(), room.pricePerNight(),
                    room.hotelId(), true);
        }
    }
}
