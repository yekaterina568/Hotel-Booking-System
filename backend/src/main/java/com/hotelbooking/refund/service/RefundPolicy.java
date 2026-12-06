package com.hotelbooking.refund.service;

import com.hotelbooking.booking.db.BookingEntity;
import com.hotelbooking.booking.model.BookingState;
import com.hotelbooking.refund.model.RefundQuote;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.OffsetDateTime;

/**
 * Cancellation rules. Pure calculation without a database, so it is easy to test.
 * <ul>
 *     <li>cancelled 7 or more days before arrival: 100% of the booking price</li>
 *     <li>cancelled 3 to 6 days before arrival: 50%</li>
 *     <li>cancelled less than 3 days before arrival or after it: no refund</li>
 * </ul>
 * Only a cancelled booking gets money back.
 */
public final class RefundPolicy {

    public static final int FULL_REFUND_DAYS = 7;
    public static final int HALF_REFUND_DAYS = 3;
    private static final BigDecimal ZERO = new BigDecimal("0.00");

    private RefundPolicy() {
    }

    /** Refund percentage for a cancellation at {@code cancelledAt} of a stay that starts at {@code arrival}. */
    public static int percent(OffsetDateTime cancelledAt, OffsetDateTime arrival) {
        if (cancelledAt == null || arrival == null) {
            return 0;
        }
        long hoursBefore = Duration.between(cancelledAt, arrival).toHours();
        if (hoursBefore >= FULL_REFUND_DAYS * 24L) {
            return 100;
        }
        if (hoursBefore >= HALF_REFUND_DAYS * 24L) {
            return 50;
        }
        return 0;
    }

    public static RefundQuote quote(BookingEntity booking, OffsetDateTime now,
                                    BigDecimal completedPayments, BigDecimal activeRefunds) {
        BookingState state = booking.getState();
        OffsetDateTime cancelledAt = booking.getCancelledAt();
        if (cancelledAt == null && state == BookingState.CONFIRMED) cancelledAt = now;
        OffsetDateTime arrival = booking.getExpectedArrival();
        long daysBefore = arrival == null || cancelledAt == null ? 0 : Duration.between(cancelledAt, arrival).toDays();
        int percent = percent(cancelledAt, arrival);
        BigDecimal total = booking.getAgreedTotal();
        BigDecimal policyLimit = total == null ? ZERO
                : total.multiply(BigDecimal.valueOf(percent)).movePointLeft(2).setScale(2, RoundingMode.HALF_UP);
        BigDecimal available = policyLimit.min(completedPayments).subtract(activeRefunds).max(ZERO)
                .setScale(2, RoundingMode.HALF_UP);

        String rule = reason(state, cancelledAt, total, percent, completedPayments, activeRefunds, available);
        boolean eligible = state == BookingState.CANCELLED && available.signum() > 0 && activeRefunds.signum() == 0;
        return new RefundQuote(booking.getBookingId(), state, total, cancelledAt, daysBefore,
                percent, available, eligible, rule);
    }

    private static String reason(BookingState state, OffsetDateTime cancelledAt, BigDecimal total, int percent,
                                 BigDecimal paid, BigDecimal reserved, BigDecimal available) {
        if (total == null) return "BOOKING_RATE_UNCONFIRMED";
        if (reserved.signum() > 0) return "REFUND_ALREADY_RECORDED";
        if (state != BookingState.CANCELLED && state != BookingState.CONFIRMED) return "REFUND_NOT_CANCELLED";
        if (cancelledAt == null) return "REFUND_CANCELLATION_TIME_UNKNOWN";
        if (percent == 0) return "REFUND_POLICY_EXPIRED";
        if (paid.signum() <= 0) return "REFUND_NO_COMPLETED_PAYMENT";
        if (available.signum() <= 0) return "REFUND_NO_AVAILABLE_AMOUNT";
        return percent == 100 ? "REFUND_POLICY_FULL" : "REFUND_POLICY_HALF";
    }
}
