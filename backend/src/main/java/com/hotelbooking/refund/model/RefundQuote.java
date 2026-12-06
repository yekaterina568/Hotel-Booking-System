package com.hotelbooking.refund.model;

import com.hotelbooking.booking.model.BookingState;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

/**
 * How much money the guest gets back for a booking, by the cancellation rules.
 *
 * @param bookingTotal      confirmed total for the stay, or null for an unconfirmed legacy booking
 * @param cancelledAt       recorded cancellation time, null when unknown, or now for a confirmed booking preview
 * @param daysBeforeArrival whole days between cancellation and arrival (negative after arrival)
 * @param refundPercent     100, 50 or 0
 * @param refundAmount      unused policy amount capped by completed payments
 * @param eligible          true when a refund can be issued right now
 * @param message           rule or refusal code for display in the workspace language
 */
public record RefundQuote(
        Long bookingId,
        BookingState bookingState,
        BigDecimal bookingTotal,
        OffsetDateTime cancelledAt,
        long daysBeforeArrival,
        int refundPercent,
        BigDecimal refundAmount,
        boolean eligible,
        String message
) {}
