package com.hotelbooking.payment.service;

import com.hotelbooking.booking.db.BookingEntity;
import com.hotelbooking.booking.db.BookingRepository;
import com.hotelbooking.booking.model.BookingState;
import com.hotelbooking.config.ApiProblem;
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

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Objects;
import java.util.Set;

@Service
@Slf4j
public class PaymentService {
    static final Set<BookingState> PAYABLE_STATES = Set.of(BookingState.CONFIRMED,
            BookingState.CHECKEDIN, BookingState.CHECKEDOUT);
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
        BookingEntity booking = lockBooking(request.bookingId());
        var previous = paymentRepository.findByBooking_BookingIdAndIdempotencyKey(request.bookingId(),
                request.idempotencyKey());
        if (previous.isPresent()) {
            var payment = previous.get();
            if (payment.getAmount().compareTo(request.amount()) != 0 || payment.getMethod() != request.method()) {
                throw new ApiProblem(HttpStatus.CONFLICT, "PAYMENT_OPERATION_MISMATCH",
                        "This payment operation was already used with a different amount or method.");
            }
            return PaymentDto.fromEntity(payment);
        }
        ensurePayable(booking, request.amount());
        PaymentEntity payment = new PaymentEntity();
        payment.setBooking(booking);
        payment.setAmount(request.amount());
        payment.setMethod(request.method());
        payment.setState(PaymentState.PENDING);
        payment.setCreatedAt(OffsetDateTime.now());
        payment.setIdempotencyKey(request.idempotencyKey());
        PaymentDto created = PaymentDto.fromEntity(paymentRepository.save(payment));
        log.info("Created payment id={} for booking id={}", created.paymentId(), created.bookingId());
        return created;
    }

    @Transactional
    public PaymentDto changeState(Long id, PaymentStatusRequest request) {
        Long bookingId = paymentRepository.findBookingIdByPaymentId(id)
                .orElseThrow(PaymentService::paymentNotFound);
        BookingEntity booking = lockBooking(bookingId);
        PaymentEntity payment = findPayment(id);
        if (request.state() == PaymentState.PENDING) {
            throw invalidTransition();
        }
        if (payment.getState() == request.state()) return PaymentDto.fromEntity(payment);
        if (payment.getState() != PaymentState.PENDING) {
            throw invalidTransition();
        }
        if (request.state() == PaymentState.COMPLETED) ensurePayable(booking, payment.getAmount());
        payment.setState(request.state());
        payment.setProcessedAt(OffsetDateTime.now());
        PaymentDto updated = PaymentDto.fromEntity(paymentRepository.save(payment));
        log.info("Changed payment id={} state to {}", id, updated.state());
        return updated;
    }

    private BookingEntity lockBooking(Long id) {
        return bookingRepository.lockById(id)
                .orElseThrow(() -> new ApiProblem(HttpStatus.NOT_FOUND, "BOOKING_NOT_FOUND", "Booking not found."));
    }

    private void ensurePayable(BookingEntity booking, BigDecimal amount) {
        if (!PAYABLE_STATES.contains(booking.getState())) {
            throw new ApiProblem(HttpStatus.CONFLICT, "BOOKING_CANNOT_ACCEPT_PAYMENTS",
                    "Payments cannot be recorded for a cancelled or archived booking.");
        }
        if (booking.getAgreedTotal() == null) {
            throw new ApiProblem(HttpStatus.CONFLICT, "BOOKING_RATE_UNCONFIRMED",
                    "An administrator must confirm the original nightly rate before recording payment.");
        }
        BigDecimal paid = Objects.requireNonNullElse(
                paymentRepository.totalByState(booking.getBookingId(), PaymentState.COMPLETED), BigDecimal.ZERO);
        if (amount.compareTo(booking.getAgreedTotal().subtract(paid)) > 0) {
            throw new ApiProblem(HttpStatus.CONFLICT, "PAYMENT_EXCEEDS_BALANCE",
                    "The payment amount exceeds the outstanding balance.");
        }
    }

    private PaymentEntity findPayment(Long id) {
        return paymentRepository.findById(id).orElseThrow(PaymentService::paymentNotFound);
    }

    private static ApiProblem paymentNotFound() {
        return new ApiProblem(HttpStatus.NOT_FOUND, "PAYMENT_NOT_FOUND", "Payment not found.");
    }

    private static ApiProblem invalidTransition() {
        return new ApiProblem(HttpStatus.CONFLICT, "PAYMENT_INVALID_TRANSITION",
                "Only a pending payment can be marked completed or failed.");
    }
}
