package com.hotelbooking.account.model;

import java.time.OffsetDateTime;

/**
 * Profile of the signed-in guest.
 *
 * @param passportMasked only the last characters of the passport number, e.g. "•••••001"
 * @param guestSince     when the guest profile was created (at the front desk or at registration)
 * @param accountCreatedAt when the login for the personal account was created
 */
public record GuestProfile(
        String username,
        Long guestId,
        String firstName,
        String lastName,
        String phoneNum,
        String passportMasked,
        OffsetDateTime guestSince,
        OffsetDateTime accountCreatedAt,
        OffsetDateTime passwordChangedAt
) {
}
