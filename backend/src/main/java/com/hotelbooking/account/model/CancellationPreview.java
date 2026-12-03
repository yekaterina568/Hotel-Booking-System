package com.hotelbooking.account.model;

import java.math.BigDecimal;

/**
 * What the guest gets back by cancelling now, by the same rules the front desk uses (RefundPolicy).
 *
 * @param daysBeforeArrival whole days left until arrival
 * @param refundPercent     100, 50 or 0
 * @param rule              the rule that applies, in words
 */
public record CancellationPreview(
        BigDecimal bookingTotal,
        long daysBeforeArrival,
        int refundPercent,
        BigDecimal refundAmount,
        String rule
) {
}
