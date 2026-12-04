package com.hotelbooking.payment.service;

import com.hotelbooking.booking.db.BookingEntity;
import com.hotelbooking.booking.db.BookingRepository;
import com.hotelbooking.payment.db.PaymentEntity;
import com.hotelbooking.payment.db.PaymentRepository;
import com.hotelbooking.payment.model.PaymentCreateRequest;
import com.hotelbooking.payment.model.PaymentMethod;
import com.hotelbooking.payment.model.PaymentState;
import com.hotelbooking.payment.model.PaymentStatusRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PaymentServiceTest {
    @Mock
    private PaymentRepository paymentRepository;
    @Mock
    private BookingRepository bookingRepository;

    private PaymentService paymentService;

    @BeforeEach
    void setUp() {
        paymentService = new PaymentService(paymentRepository, bookingRepository);
    }

    @Test
    void createStartsPaymentAsPending() {
        BookingEntity booking = new BookingEntity();
        booking.setBookingId(12L);
        when(bookingRepository.findById(12L)).thenReturn(Optional.of(booking));
        when(paymentRepository.save(any(PaymentEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var result = paymentService.create(new PaymentCreateRequest(12L, new BigDecimal("45.00"), PaymentMethod.CASH));

        assertEquals(PaymentState.PENDING, result.state());
        assertEquals(12L, result.bookingId().longValue());
        assertEquals(new BigDecimal("45.00"), result.amount());
        assertNotNull(result.createdAt());
    }

    @Test
    void changeStateCompletesPendingPayment() {
        PaymentEntity payment = new PaymentEntity();
        payment.setPaymentId(3L);
        payment.setState(PaymentState.PENDING);
        when(paymentRepository.lockById(3L)).thenReturn(Optional.of(payment));
        when(paymentRepository.save(payment)).thenReturn(payment);

        var result = paymentService.changeState(3L, new PaymentStatusRequest(PaymentState.COMPLETED));

        assertEquals(PaymentState.COMPLETED, result.state());
        assertNotNull(result.processedAt());
    }

    @Test
    void changeStateRejectsFinalPayment() {
        PaymentEntity payment = new PaymentEntity();
        payment.setPaymentId(3L);
        payment.setState(PaymentState.COMPLETED);
        when(paymentRepository.lockById(3L)).thenReturn(Optional.of(payment));

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> paymentService.changeState(3L, new PaymentStatusRequest(PaymentState.FAILED)));

        assertEquals(409, exception.getStatusCode().value());
        verify(paymentRepository, never()).save(any());
    }

    @Test
    void createUnknownBookingReturnsNotFound() {
        when(bookingRepository.findById(12L)).thenReturn(Optional.empty());

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> paymentService.create(new PaymentCreateRequest(12L, new BigDecimal("45.00"), PaymentMethod.CARD)));

        assertEquals(404, exception.getStatusCode().value());
        verify(paymentRepository, never()).save(any());
    }
}
