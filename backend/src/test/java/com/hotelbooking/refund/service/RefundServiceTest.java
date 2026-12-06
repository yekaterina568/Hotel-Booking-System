package com.hotelbooking.refund.service;

import com.hotelbooking.booking.db.BookingEntity;
import com.hotelbooking.refund.db.RefundEntity;
import com.hotelbooking.refund.db.RefundRepository;
import com.hotelbooking.refund.model.RefundDto;
import com.hotelbooking.refund.model.RefundState;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.*;

/** Unit tests for refunds. The repository is mocked, so no database is needed. */
@ExtendWith(MockitoExtension.class)
class RefundServiceTest {

    @Mock
    private RefundRepository refundRepository;
    @Mock
    private RefundPolicyService refundPolicyService;

    private RefundService refundService;

    @BeforeEach
    void setUp() {
        refundService = new RefundService(refundRepository, refundPolicyService);
    }

    private RefundEntity refund(long bookingId, String amount, RefundState state) {
        BookingEntity booking = new BookingEntity();
        booking.setBookingId(bookingId);
        RefundEntity r = new RefundEntity();
        r.setBooking(booking);
        r.setAmount(new BigDecimal(amount));
        r.setRefundReason("Guest cancelled");
        r.setState(state);
        return r;
    }

    @Test
    @DisplayName("37. Creating a refund saves it and the DTO shows booking, amount, reason and state")
    void create_savesRefundAndReturnsDto() {
        RefundEntity r = refund(5L, "15000.00", RefundState.PENDING);
        when(refundRepository.save(any(RefundEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        RefundDto result = refundService.create(r);

        assertEquals(5L, (long) result.bookingId());
        assertEquals(new BigDecimal("15000.00"), result.amount());
        assertEquals("Guest cancelled", result.refundReason());
        assertEquals(RefundState.PENDING, result.state());
        verify(refundPolicyService).validateManualRefund(r);
        verify(refundRepository).save(r);
    }

    @Test
    @DisplayName("38. findAll turns every refund into a DTO")
    void findAll_mapsEntitiesToDtos() {
        when(refundRepository.findAll()).thenReturn(List.of(
                refund(1L, "100.00", RefundState.COMPLETED), refund(2L, "50.00", RefundState.FAILED)));

        List<RefundDto> result = refundService.findAll();

        assertEquals(2, result.size());
        assertEquals(RefundState.COMPLETED, result.get(0).state());
        assertEquals(2L, (long) result.get(1).bookingId());
    }

    @Test
    @DisplayName("Refund page maps the filtered repository page to DTOs")
    void findPage_mapsRepositoryPage() {
        RefundEntity refund = refund(5L, "50.00", RefundState.COMPLETED);
        var pageable = PageRequest.of(0, 20, Sort.by(Sort.Direction.DESC, "refundId"));
        when(refundRepository.search(RefundState.COMPLETED, 5L, pageable))
                .thenReturn(new PageImpl<>(List.of(refund), pageable, 1));

        var result = refundService.findPage(RefundState.COMPLETED, 5L, pageable);

        assertEquals(1, result.getTotalElements());
        assertEquals(5L, result.getContent().getFirst().bookingId());
        assertEquals(RefundState.COMPLETED, result.getContent().getFirst().state());
    }

    @Test
    @DisplayName("39. Deleting an unknown refund gives 404 and deletes nothing")
    void delete_unknownRefund_returns404() {
        when(refundPolicyService.changeState(9L, RefundState.FAILED))
                .thenThrow(new ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> refundService.delete(9L));

        assertEquals(404, ex.getStatusCode().value());
        verify(refundRepository, never()).deleteById(anyLong());
    }
}
