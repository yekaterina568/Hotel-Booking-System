package com.hotelbooking.payment.service;

import com.hotelbooking.booking.db.BookingEntity;
import com.hotelbooking.booking.db.BookingRepository;
import com.hotelbooking.booking.model.BookingState;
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
import java.util.UUID;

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

    private BookingEntity openBooking() {
        BookingEntity booking = new BookingEntity();
        booking.setBookingId(12L);
        booking.setState(BookingState.CONFIRMED);
        booking.setAgreedTotal(new BigDecimal("300.00"));
        return booking;
    }

    @BeforeEach
    void setUp() {
        paymentService = new PaymentService(paymentRepository, bookingRepository);
    }

    @Test
    void createStartsPaymentAsPending() {
        BookingEntity booking = openBooking();
        when(bookingRepository.lockById(12L)).thenReturn(Optional.of(booking));
        when(paymentRepository.save(any(PaymentEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var result = paymentService.create(new PaymentCreateRequest(12L, new BigDecimal("45.00"),
                PaymentMethod.CASH, UUID.randomUUID()));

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
        payment.setAmount(new BigDecimal("45.00"));
        when(paymentRepository.findBookingIdByPaymentId(3L)).thenReturn(Optional.of(12L));
        when(bookingRepository.lockById(12L)).thenReturn(Optional.of(openBooking()));
        when(paymentRepository.findById(3L)).thenReturn(Optional.of(payment));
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
        when(paymentRepository.findBookingIdByPaymentId(3L)).thenReturn(Optional.of(12L));
        when(bookingRepository.lockById(12L)).thenReturn(Optional.of(openBooking()));
        when(paymentRepository.findById(3L)).thenReturn(Optional.of(payment));

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> paymentService.changeState(3L, new PaymentStatusRequest(PaymentState.FAILED)));

        assertEquals(409, exception.getStatusCode().value());
        verify(paymentRepository, never()).save(any());
    }

    @Test
    void createUnknownBookingReturnsNotFound() {
        when(bookingRepository.lockById(12L)).thenReturn(Optional.empty());

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> paymentService.create(new PaymentCreateRequest(12L, new BigDecimal("45.00"),
                        PaymentMethod.CARD, UUID.randomUUID())));

        assertEquals(404, exception.getStatusCode().value());
        verify(paymentRepository, never()).save(any());
    }
}
