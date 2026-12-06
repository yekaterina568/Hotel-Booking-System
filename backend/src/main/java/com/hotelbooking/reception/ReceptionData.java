package com.hotelbooking.reception;

import com.hotelbooking.booking.model.BookingState;
import com.hotelbooking.booking.model.PricingStatus;
import com.hotelbooking.room.model.CleaningState;
import com.hotelbooking.room.model.RoomType;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;
import java.util.function.Function;

final class ReceptionData {
    private ReceptionData() {}

    record Hotel(long hotelId, String name) {}
    record Guest(long guestId, String firstName, String lastName) {}
    record RoomFilter(Long hotelId, RoomType roomType, Integer roomNumber) {}
    record Room(long roomId, int roomNumber, RoomType roomType, CleaningState cleaningState,
                BigDecimal nightlyRate, long hotelId, String hotel, boolean occupied, Boolean availableForStay) {}
    record Reservation(long bookingId, long guestId, String guest, long roomId, int roomNumber,
                       RoomType roomType, long hotelId, String hotel, BookingState state,
                       OffsetDateTime expectedArrival, OffsetDateTime expectedDeparture,
                       OffsetDateTime checkedOutAt, OffsetDateTime cancelledAt, long nights,
                       BigDecimal totalPrice, PricingStatus priceStatus) {}
    record CalendarRoom(Room room, Set<LocalDate> unavailableDates) {}
    record CalendarStay(Reservation reservation, LocalDate startDate, LocalDate endDate) {}
    record Calendar(LocalDate from, LocalDate to, LocalDate today,
                    List<CalendarRoom> rooms, List<CalendarStay> stays) {}
    record Metadata(String zone, LocalDate today, LocalTime checkInTime, LocalTime checkOutTime,
                    int maxCalendarDays, long maxStayNights, List<Hotel> hotels,
                    RoomType[] roomTypes, BookingState[] states) {}
    record BookingCounts(long arrivals, long departures, long checkedInGuests) {}
    record Overview(LocalDate today, long arrivals, long departures, long checkedInGuests,
                    long availableRooms, long occupiedRooms, long dirtyRooms, List<Reservation> upcoming) {}
    record Movement(Reservation reservation, boolean overdue) {}
    record Page<T>(List<T> rows, int page, boolean hasNext) {
        static <T> Page<T> from(List<T> rows, int page, int size) {
            return new Page<>(rows.subList(0, Math.min(rows.size(), size)), page, rows.size() > size);
        }

        <R> Page<R> map(Function<T, R> mapper) {
            return new Page<>(rows.stream().map(mapper).toList(), page, hasNext);
        }
    }
}
