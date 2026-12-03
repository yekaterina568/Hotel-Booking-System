package com.hotelbooking.account.model;

import com.hotelbooking.refund.model.RefundDto;

import java.util.List;

/**
 * Page of one booking.
 *
 * @param keycardActive  a working room key has been issued (only during the stay)
 * @param cancellation   what the guest gets back by cancelling now; null when the booking can't be cancelled
 */
public record MyBookingDetails(
        MyBooking booking,
        List<StatusChange> history,
        List<RefundDto> refunds,
        boolean keycardActive,
        CancellationPreview cancellation
) {
}
