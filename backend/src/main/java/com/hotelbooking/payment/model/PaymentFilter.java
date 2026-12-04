package com.hotelbooking.payment.model;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Фильтры для GET /api/payments. Все поля необязательные; null = не фильтровать.
 * from/to — даты включительно; q — часть номера транзакции или номер брони.
 */
public record PaymentFilter(
        Long bookingId,
        String method,
        String status,
        LocalDate from,
        LocalDate to,
        BigDecimal minAmount,
        BigDecimal maxAmount,
        String q
) {
    public static PaymentFilter none() {
        return new PaymentFilter(null, null, null, null, null, null, null, null);
    }
}
