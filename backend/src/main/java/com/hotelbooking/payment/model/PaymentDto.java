package com.hotelbooking.payment.model;

import com.hotelbooking.payment.db.PaymentEntity;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

public record PaymentDto(
        Long paymentId,
        Long bookingId,
        BigDecimal amount,
        PaymentMethod method,
        PaymentState state,
        OffsetDateTime createdAt,
        OffsetDateTime processedAt
) {
    public static PaymentDto fromEntity(PaymentEntity payment) {
        return new PaymentDto(
                payment.getPaymentId(),
                payment.getBooking() == null ? null : payment.getBooking().getBookingId(),
                payment.getAmount(),
                payment.getMethod(),
                payment.getState(),
                payment.getCreatedAt(),
                payment.getProcessedAt()
        );
    }
}
