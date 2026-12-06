package com.hotelbooking;

import com.hotelbooking.booking.db.BookingEntity;
import com.hotelbooking.booking.db.BookingRepository;
import com.hotelbooking.booking.model.BookingState;
import com.hotelbooking.booking.service.BookingService;
import com.hotelbooking.refund.db.RefundEntity;
import com.hotelbooking.refund.db.RefundRepository;
import com.hotelbooking.refund.service.RefundPolicyService;
import com.hotelbooking.refund.service.RefundService;
import com.hotelbooking.room.db.RoomEntity;
import com.hotelbooking.room.model.CleaningState;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

/**
 * Regression tests for defects documented in docs/week13-test-report.md.
 */
@ExtendWith(MockitoExtension.class)
class FoundBugsTest {

    @Mock
    private BookingRepository bookingRepository;
    @Mock
    private RefundRepository refundRepository;
    @Mock
    private RefundPolicyService refundPolicy;

    @Test
    @DisplayName("67. BUG-1: a guest must not be checked into a DIRTY room (expected 409)")
    void checkIn_dirtyRoom_shouldBeRejected() {
        RoomEntity room = new RoomEntity();
        room.setRoomId(10L);
        room.setCleaningState(CleaningState.DIRTY);
        BookingEntity booking = new BookingEntity();
        booking.setBookingId(3L);
        booking.setRoom(room);
        booking.setState(BookingState.CONFIRMED);
        when(bookingRepository.lockById(3L)).thenReturn(Optional.of(booking));
        when(bookingRepository.lockRoomCleaningState(10L)).thenReturn("DIRTY");

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> new BookingService(bookingRepository).checkIn(3L));

        assertEquals(409, ex.getStatusCode().value());
        assertEquals("ROOM_NOT_CLEANED", ex.getBody().getProperties().get("code"));
    }

    @Test
    @DisplayName("68. BUG-2: a refund with a negative amount must be rejected (expected 400)")
    void create_negativeRefund_shouldBeRejected() {
        BookingEntity booking = new BookingEntity();
        booking.setBookingId(5L);
        RefundEntity refund = new RefundEntity();
        refund.setBooking(booking);
        refund.setAmount(new BigDecimal("-50.00"));
        lenient().when(refundRepository.save(refund)).thenReturn(refund);

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> new RefundService(refundRepository, refundPolicy).create(refund));

        assertEquals(400, ex.getStatusCode().value());
    }
}
