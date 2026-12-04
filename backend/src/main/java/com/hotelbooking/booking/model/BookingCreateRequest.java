package com.hotelbooking.booking.model;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.time.OffsetDateTime;

public record BookingCreateRequest(
        @NotNull @Valid GuestReference guest,
        @NotNull @Valid RoomReference room,
        @NotNull OffsetDateTime expectedArrival,
        OffsetDateTime expectedDeparture
) {
    public record GuestReference(@NotNull @Positive Long guestId) {}

    public record RoomReference(@NotNull @Positive Long roomId) {}
}
