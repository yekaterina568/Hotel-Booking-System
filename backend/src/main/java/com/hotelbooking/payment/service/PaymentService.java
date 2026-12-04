package com.hotelbooking.payment.service;

import com.hotelbooking.booking.db.BookingEntity;
import com.hotelbooking.booking.db.BookingRepository;
import com.hotelbooking.payment.db.PaymentEntity;
import com.hotelbooking.payment.db.PaymentRepository;
import com.hotelbooking.payment.model.PaymentCreateRequest;
import com.hotelbooking.payment.model.PaymentDto;
import com.hotelbooking.payment.model.PaymentState;
import com.hotelbooking.payment.model.PaymentStatusRequest;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;

@Service
@Slf4j
public class PaymentService {
    private final PaymentRepository paymentRepository;
    private final BookingRepository bookingRepository;

    public PaymentService(PaymentRepository paymentRepository, BookingRepository bookingRepository) {
        this.paymentRepository = paymentRepository;
        this.bookingRepository = bookingRepository;
    }

    public Page<PaymentDto> findPage(PaymentState state, Long bookingId, Pageable pageable) {
        return paymentRepository.search(state, bookingId, pageable).map(PaymentDto::fromEntity);
    }

    public PaymentDto findById(Long id) {
        return PaymentDto.fromEntity(findPayment(id));
    }

    @Transactional
    public PaymentDto create(PaymentCreateRequest request) {
        BookingEntity booking = bookingRepository.findById(request.bookingId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Booking not found: " + request.bookingId()));
        PaymentEntity payment = new PaymentEntity();
        payment.setBooking(booking);
        payment.setAmount(request.amount());
        payment.setMethod(request.method());
        payment.setState(PaymentState.PENDING);
        payment.setCreatedAt(OffsetDateTime.now());
        PaymentDto created = PaymentDto.fromEntity(paymentRepository.save(payment));
        log.info("Created payment id={} for booking id={}", created.paymentId(), created.bookingId());
        return created;
    }

    @Transactional
    public PaymentDto changeState(Long id, PaymentStatusRequest request) {
        PaymentEntity payment = paymentRepository.lockById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment not found: " + id));
        if (payment.getState() != PaymentState.PENDING
                || request.state() == PaymentState.PENDING) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Only a pending payment can be marked completed or failed.");
        }
        payment.setState(request.state());
        payment.setProcessedAt(OffsetDateTime.now());
        PaymentDto updated = PaymentDto.fromEntity(paymentRepository.save(payment));
        log.info("Changed payment id={} state to {}", id, updated.state());
        return updated;
    }

    private PaymentEntity findPayment(Long id) {
        return paymentRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment not found: " + id));
    }
}
