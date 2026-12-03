package com.hotelbooking.account.model;

import java.util.List;

/**
 * Overview page of the personal account.
 *
 * @param currentStay    the stay the guest is in now, or null
 * @param nextStay       the nearest confirmed stay, or null
 * @param nightsStayed   nights of completed stays
 * @param hotelsVisited  different hotels of completed stays
 * @param awaitingReview completed stays without a review, newest first
 */
public record AccountSummary(
        String firstName,
        MyBooking currentStay,
        MyBooking nextStay,
        int upcomingStays,
        int completedStays,
        int cancelledStays,
        long nightsStayed,
        int hotelsVisited,
        List<MyBooking> awaitingReview
) {
}
