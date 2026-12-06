package com.hotelbooking.account.service;

import com.hotelbooking.account.model.CancellationPreview;
import com.hotelbooking.account.model.StayStage;
import com.hotelbooking.booking.db.BookingEntity;
import com.hotelbooking.booking.model.BookingState;
import com.hotelbooking.refund.model.RefundQuote;

import java.time.OffsetDateTime;

/** Rules of the personal account. Pure calculation without a database, like RefundPolicy. */
public final class StayRules {

    private StayRules() {
    }

    /**
     * Stage of a booking for the guest. An archived booking keeps its meaning: it was cancelled when it has a
     * cancellation time, otherwise it is a finished stay.
     */
    public static StayStage stage(BookingEntity booking) {
        return switch (booking.getState()) {
            case CONFIRMED -> StayStage.UPCOMING;
            case CHECKEDIN -> StayStage.CURRENT;
            case CHECKEDOUT -> StayStage.COMPLETED;
            case CANCELLED -> StayStage.CANCELLED;
            case ARCHIVED -> booking.getCancelledAt() != null ? StayStage.CANCELLED : StayStage.COMPLETED;
        };
    }

    /**
     * A guest cancels a confirmed booking before the arrival time. After it (a no-show) only the front desk
     * decides what to do with the booking.
     */
    public static boolean canCancel(BookingEntity booking, OffsetDateTime now) {
        return booking.getState() == BookingState.CONFIRMED
                && booking.getExpectedArrival() != null
                && booking.getExpectedArrival().isAfter(now);
    }

    /** Why {@link #canCancel} is false, for the 409 answer. */
    public static String whyNotCancellable(BookingEntity booking) {
        if (booking.getState() != BookingState.CONFIRMED) {
            return "Отменить можно только подтверждённую бронь, которая ещё не началась";
        }
        return "Время заезда уже наступило — по этой брони обратитесь на стойку регистрации";
    }

    /** A review is written once per finished stay. */
    public static boolean canReview(BookingEntity booking, boolean alreadyReviewed) {
        return stage(booking) == StayStage.COMPLETED && !alreadyReviewed;
    }

    public static CancellationPreview preview(RefundQuote quote) {
        return new CancellationPreview(quote.bookingTotal(), quote.daysBeforeArrival(), quote.refundPercent(),
                quote.refundAmount(), quote.message());
    }
}
