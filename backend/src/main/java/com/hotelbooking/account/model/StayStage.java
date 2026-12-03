package com.hotelbooking.account.model;

/** Where a booking is from the guest's point of view. */
public enum StayStage {
    /** Confirmed, the guest has not checked in yet. */
    UPCOMING,
    /** The guest is in the hotel now. */
    CURRENT,
    /** The guest has checked out (also after the booking was archived). */
    COMPLETED,
    /** Cancelled (also after the booking was archived). */
    CANCELLED
}
