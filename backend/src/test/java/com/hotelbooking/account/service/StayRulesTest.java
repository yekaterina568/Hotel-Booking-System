package com.hotelbooking.account.service;

import com.hotelbooking.account.model.CancellationPreview;
import com.hotelbooking.account.model.StayStage;
import com.hotelbooking.booking.db.BookingEntity;
import com.hotelbooking.booking.model.BookingState;
import com.hotelbooking.refund.service.RefundPolicy;
import com.hotelbooking.room.db.RoomEntity;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Personal-account rules: pure calculation, no mocks and no database. */
class StayRulesTest {

    private static final OffsetDateTime ARRIVAL = OffsetDateTime.parse("2027-01-20T14:00:00+05:00");

    static BookingEntity booking(BookingState state) {
        RoomEntity room = new RoomEntity();
        room.setRoomId(10L);
        room.setHotelId(1L);
        room.setRoomNumber(101);
        room.setPricePerNight(new BigDecimal("50.00"));
        BookingEntity b = new BookingEntity();
        b.setBookingId(5L);
        b.setRoom(room);
        b.setExpectedArrival(ARRIVAL);
        b.setExpectedDeparture(ARRIVAL.plusDays(3));
        b.setAgreedTotal(new BigDecimal("150.00"));
        b.setState(state);
        return b;
    }

    @Test
    @DisplayName("99. Stage: CONFIRMED = upcoming, CHECKEDIN = current, CHECKEDOUT = completed, CANCELLED = cancelled")
    void stage_followsTheState() {
        assertEquals(StayStage.UPCOMING, StayRules.stage(booking(BookingState.CONFIRMED)));
        assertEquals(StayStage.CURRENT, StayRules.stage(booking(BookingState.CHECKEDIN)));
        assertEquals(StayStage.COMPLETED, StayRules.stage(booking(BookingState.CHECKEDOUT)));
        assertEquals(StayStage.CANCELLED, StayRules.stage(booking(BookingState.CANCELLED)));
    }

    @Test
    @DisplayName("100. An archived booking keeps its meaning: cancelled if it has a cancellation time, else completed")
    void stage_archivedBooking() {
        BookingEntity archivedStay = booking(BookingState.ARCHIVED);
        archivedStay.setCheckedOutAt(ARRIVAL.plusDays(3));
        BookingEntity archivedCancellation = booking(BookingState.ARCHIVED);
        archivedCancellation.setCancelledAt(ARRIVAL.minusDays(10));

        assertEquals(StayStage.COMPLETED, StayRules.stage(archivedStay));
        assertEquals(StayStage.CANCELLED, StayRules.stage(archivedCancellation));
    }

    @Test
    @DisplayName("101. A guest can cancel only a confirmed booking and only before the arrival time")
    void canCancel_onlyConfirmedBeforeArrival() {
        assertTrue(StayRules.canCancel(booking(BookingState.CONFIRMED), ARRIVAL.minusMinutes(1)));
        assertFalse(StayRules.canCancel(booking(BookingState.CONFIRMED), ARRIVAL));
        assertFalse(StayRules.canCancel(booking(BookingState.CONFIRMED), ARRIVAL.plusHours(3)));
        assertFalse(StayRules.canCancel(booking(BookingState.CHECKEDIN), ARRIVAL.minusDays(1)));
        assertFalse(StayRules.canCancel(booking(BookingState.CANCELLED), ARRIVAL.minusDays(10)));
    }

    @Test
    @DisplayName("102. Cancellation preview uses the hotel rules: 3 nights x 50 = 150 -> 100% / 50% / 0%")
    void preview_followsRefundPolicy() {
        BookingEntity b = booking(BookingState.CONFIRMED);

        var paid = new BigDecimal("150.00");
        CancellationPreview early = StayRules.preview(RefundPolicy.quote(b, ARRIVAL.minusDays(10), paid, BigDecimal.ZERO));
        CancellationPreview middle = StayRules.preview(RefundPolicy.quote(b, ARRIVAL.minusDays(4), paid, BigDecimal.ZERO));
        CancellationPreview late = StayRules.preview(RefundPolicy.quote(b, ARRIVAL.minusDays(1), paid, BigDecimal.ZERO));

        assertEquals(new BigDecimal("150.00"), early.bookingTotal());
        assertEquals(100, early.refundPercent());
        assertEquals(new BigDecimal("150.00"), early.refundAmount());
        assertEquals(10, early.daysBeforeArrival());
        assertEquals(50, middle.refundPercent());
        assertEquals(new BigDecimal("75.00"), middle.refundAmount());
        assertEquals(0, late.refundPercent());
        assertEquals(new BigDecimal("0.00"), late.refundAmount());
        assertEquals("REFUND_POLICY_EXPIRED", late.rule());
    }

    @Test
    @DisplayName("103. A review is possible once, and only for a finished stay")
    void canReview_onlyCompletedAndOnce() {
        assertTrue(StayRules.canReview(booking(BookingState.CHECKEDOUT), false));
        assertFalse(StayRules.canReview(booking(BookingState.CHECKEDOUT), true));
        assertFalse(StayRules.canReview(booking(BookingState.CHECKEDIN), false));
        assertFalse(StayRules.canReview(booking(BookingState.CANCELLED), false));
    }
}
