package com.hotelbooking.account.model;

import java.time.OffsetDateTime;

/** One status change of a booking, e.g. CONFIRMED → CHECKEDIN. */
public record StatusChange(String from, String to, OffsetDateTime changedAt) {
}
