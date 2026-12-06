package com.hotelbooking.booking.model;

import com.hotelbooking.booking.db.BookingEntity;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;

public record BookingDto(
        Long bookingId,
        Long guestId,
        Long roomId,
        OffsetDateTime expectedArrival,
        OffsetDateTime expectedDeparture,
        Long nights,
        BigDecimal totalPrice,
        BookingState state,
        OffsetDateTime createdAt,
        OffsetDateTime checkedOutAt,
        PricingStatus priceStatus,
        BigDecimal agreedNightlyRate
) {
    public BookingDto(Long bookingId, Long guestId, Long roomId, OffsetDateTime expectedArrival,
                      OffsetDateTime expectedDeparture, Long nights, BigDecimal totalPrice,
                      BookingState state, OffsetDateTime createdAt, OffsetDateTime checkedOutAt) {
        this(bookingId, guestId, roomId, expectedArrival, expectedDeparture, nights, totalPrice, state,
                createdAt, checkedOutAt, PricingStatus.fromTotal(totalPrice), null);
    }

    public static BookingDto fromEntity(BookingEntity booking) {
        return new BookingDto(
                booking.getBookingId(),
                booking.getGuest() == null ? null : booking.getGuest().getGuestId(),
                booking.getRoom() == null ? null : booking.getRoom().getRoomId(),
                booking.getExpectedArrival(),
                booking.getExpectedDeparture(),
                nightsFor(booking),
                booking.getAgreedTotal(),
                booking.getState(),
                booking.getCreatedAt(),
                booking.getCheckedOutAt(),
                PricingStatus.fromTotal(booking.getAgreedTotal()),
                booking.getAgreedNightlyRate()
        );
    }

    public static Long nightsFor(BookingEntity booking) {
        if (booking.getPricedNights() != null) return booking.getPricedNights().longValue();
        return countNights(booking.getExpectedArrival(), booking.getExpectedDeparture());
    }

    /** Number of nights between arrival and departure dates; a stay shorter than a day counts as one night. */
    public static Long countNights(OffsetDateTime arrival, OffsetDateTime departure) {
        if (arrival == null || departure == null) {
            return null;
        }
        long days = ChronoUnit.DAYS.between(arrival.toLocalDate(), departure.toLocalDate());
        return Math.max(days, 1);
    }
}
