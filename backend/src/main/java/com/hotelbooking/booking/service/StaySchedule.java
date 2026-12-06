package com.hotelbooking.booking.service;

import java.time.LocalTime;

public final class StaySchedule {
    public static final LocalTime CHECK_IN = LocalTime.of(14, 0);
    public static final LocalTime CHECK_OUT = LocalTime.NOON;

    private StaySchedule() {}
}
