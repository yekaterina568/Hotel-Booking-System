package com.hotelbooking.account.model;

import com.hotelbooking.refund.model.RefundQuote;

/**
 * Result of a cancellation from the personal account.
 *
 * @param refund the amount by the cancellation rules; the refund itself is issued by the hotel staff
 */
public record CancellationResult(MyBooking booking, RefundQuote refund) {
}
