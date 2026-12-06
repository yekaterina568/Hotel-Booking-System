package com.hotelbooking.refund.model;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record RefundCreateRequest(
        @NotNull @Valid BookingReference booking,
        @NotNull @DecimalMin("0.01") @Digits(integer = 10, fraction = 2) BigDecimal amount,
        @Size(max = 1000) String refundReason
) {
    public record BookingReference(@NotNull @Positive Long bookingId) {}
}
