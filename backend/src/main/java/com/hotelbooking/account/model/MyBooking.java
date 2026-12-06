package com.hotelbooking.account.model;

import com.hotelbooking.booking.model.BookingState;
import com.hotelbooking.booking.model.PricingStatus;
import com.hotelbooking.room.model.RoomType;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

/**
 * A booking as the guest sees it: with the hotel and room, without internal ids of other guests.
 *
 * @param canCancel the guest can cancel it in the personal account now
 * @param canReview the stay is over and has no review yet
 */
public record MyBooking(
        Long bookingId,
        BookingState state,
        StayStage stage,
        OffsetDateTime expectedArrival,
        OffsetDateTime expectedDeparture,
        Long nights,
        BigDecimal totalPrice,
        Hotel hotel,
        Room room,
        OffsetDateTime createdAt,
        OffsetDateTime checkedOutAt,
        OffsetDateTime cancelledAt,
        boolean canCancel,
        boolean canReview,
        PricingStatus priceStatus
) {
    public record Hotel(Long hotelId, String name, String city, String address) {
    }

    public record Room(Long roomId, Integer roomNumber, RoomType roomType, BigDecimal pricePerNight) {
    }
}
