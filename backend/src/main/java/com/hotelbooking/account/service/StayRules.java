package com.hotelbooking.account.service;

import com.hotelbooking.account.model.CancellationPreview;
import com.hotelbooking.account.model.StayStage;
import com.hotelbooking.booking.db.BookingEntity;
import com.hotelbooking.booking.model.BookingState;
import com.hotelbooking.refund.service.RefundPolicy;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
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

    /** Refund for cancelling at {@code now}, by the hotel rules (100% / 50% / 0%). */
    public static CancellationPreview preview(BookingEntity booking, OffsetDateTime now) {
        OffsetDateTime arrival = booking.getExpectedArrival();
        int percent = RefundPolicy.percent(now, arrival);
        long daysBefore = arrival == null ? 0 : Duration.between(now, arrival).toDays();
        BigDecimal total = RefundPolicy.bookingTotal(booking);
        BigDecimal amount = total == null ? BigDecimal.ZERO.setScale(2)
                : total.multiply(BigDecimal.valueOf(percent)).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
        return new CancellationPreview(total, daysBefore, percent, amount, rule(percent));
    }

    static String rule(int percent) {
        return switch (percent) {
            case 100 -> "Отмена за " + RefundPolicy.FULL_REFUND_DAYS + "+ дней до заезда: возврат 100%";
            case 50 -> "Отмена за " + RefundPolicy.HALF_REFUND_DAYS + "–" + (RefundPolicy.FULL_REFUND_DAYS - 1)
                    + " дней до заезда: возврат 50%";
            default -> "Отмена менее чем за " + RefundPolicy.HALF_REFUND_DAYS + " дня до заезда: возврата нет";
        };
    }
}
