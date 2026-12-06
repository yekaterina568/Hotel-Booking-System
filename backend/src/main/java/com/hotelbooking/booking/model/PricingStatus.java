package com.hotelbooking.booking.model;

import com.hotelbooking.booking.db.BookingEntity;

import java.math.BigDecimal;

public enum PricingStatus {
    AGREED, LEGACY_UNKNOWN;

    public static PricingStatus fromTotal(BigDecimal total) {
        return total == null ? LEGACY_UNKNOWN : AGREED;
    }

    public static String source(BookingEntity booking) {
        return booking.getPricingSource() == null ? "PRE_SNAPSHOT_BOOKING" : booking.getPricingSource();
    }
}
