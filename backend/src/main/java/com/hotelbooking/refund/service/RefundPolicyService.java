package com.hotelbooking.refund.service;

import com.hotelbooking.booking.db.BookingEntity;
import com.hotelbooking.booking.db.BookingRepository;
import com.hotelbooking.booking.model.BookingState;
import com.hotelbooking.config.ApiProblem;
import com.hotelbooking.payment.db.PaymentRepository;
import com.hotelbooking.payment.model.PaymentState;
import com.hotelbooking.refund.db.RefundEntity;
import com.hotelbooking.refund.db.RefundRepository;
import com.hotelbooking.refund.model.RefundDto;
import com.hotelbooking.refund.model.RefundQuote;
import com.hotelbooking.refund.model.RefundState;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.Objects;
import java.util.Set;

@Service
public class RefundPolicyService {
    private static final Set<RefundState> ACTIVE_STATES = Set.of(RefundState.PENDING, RefundState.COMPLETED);
    private static final BigDecimal ZERO = new BigDecimal("0.00");
    private final BookingRepository bookings;
    private final RefundRepository refunds;
    private final PaymentRepository payments;
    private final Clock clock;

    @Autowired
    public RefundPolicyService(BookingRepository bookings, RefundRepository refunds, PaymentRepository payments) {
        this(bookings, refunds, payments, Clock.systemUTC());
    }

    RefundPolicyService(BookingRepository bookings, RefundRepository refunds, PaymentRepository payments, Clock clock) {
        this.bookings = bookings;
        this.refunds = refunds;
        this.payments = payments;
        this.clock = clock;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public RefundQuote quote(Long bookingId) {
        var booking = bookings.findById(bookingId).orElseThrow(RefundPolicyService::bookingNotFound);
        return quote(booking, OffsetDateTime.now(clock));
    }

    public RefundQuote quote(BookingEntity booking, OffsetDateTime now) {
        return quoteLessReserved(booking, now, ZERO);
    }

    private RefundQuote quoteLessReserved(BookingEntity booking, OffsetDateTime now, BigDecimal ownReservation) {
        Long id = booking.getBookingId();
        BigDecimal paid = Objects.requireNonNullElse(payments.totalByState(id, PaymentState.COMPLETED), ZERO);
        BigDecimal reserved = Objects.requireNonNullElse(refunds.totalByStates(id, ACTIVE_STATES), ZERO);
        return RefundPolicy.quote(booking, now, paid, reserved.subtract(ownReservation).max(ZERO));
    }

    /** Records a refund handled by staff outside the system. */
    @Transactional
    @CacheEvict(value = "refunds", allEntries = true)
    public RefundDto requestRefund(Long bookingId, String reason) {
        BookingEntity booking = lockBooking(bookingId);
        OffsetDateTime now = OffsetDateTime.now(clock);
        RefundQuote quote = requireRefund(booking, now, ZERO);

        RefundEntity refund = new RefundEntity();
        refund.setBooking(booking);
        refund.setAmount(quote.refundAmount());
        refund.setRefundReason(reason == null || reason.isBlank() ? quote.message() : reason.strip());
        refund.setState(RefundState.COMPLETED);
        refund.setProcessedAt(now);
        return RefundDto.fromEntity(refunds.save(refund));
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void validateManualRefund(RefundEntity refund) {
        BookingEntity booking = lockBooking(refund.getBooking().getBookingId());
        var quote = requireRefund(booking, OffsetDateTime.now(clock), ZERO);
        if (refund.getAmount().compareTo(quote.refundAmount()) > 0) {
            throw new ApiProblem(HttpStatus.BAD_REQUEST, "REFUND_EXCEEDS_AVAILABLE_AMOUNT",
                    "The refund amount exceeds the available amount of " + quote.refundAmount() + ".");
        }
        refund.setBooking(booking);
    }

    @Transactional
    @CacheEvict(value = "refunds", allEntries = true)
    public RefundDto changeState(Long id, RefundState state) {
        Long bookingId = refunds.findBookingIdByRefundId(id).orElseThrow(RefundPolicyService::refundNotFound);
        BookingEntity booking = lockBooking(bookingId);
        RefundEntity refund = refunds.findById(id).orElseThrow(RefundPolicyService::refundNotFound);
        if (state == RefundState.PENDING || (refund.getState() != RefundState.PENDING && refund.getState() != state)) {
            throw new ApiProblem(HttpStatus.CONFLICT, "REFUND_INVALID_TRANSITION",
                    "Only a pending refund can be marked completed or failed.");
        }
        if (refund.getState() == state) return RefundDto.fromEntity(refund);
        OffsetDateTime now = OffsetDateTime.now(clock);
        if (state == RefundState.COMPLETED
                && refund.getAmount().compareTo(requireRefund(booking, now, refund.getAmount()).refundAmount()) > 0) {
            throw new ApiProblem(HttpStatus.CONFLICT, "REFUND_EXCEEDS_AVAILABLE_AMOUNT",
                    "The refund exceeds the currently available amount.");
        }
        refund.setState(state);
        refund.setProcessedAt(now);
        return RefundDto.fromEntity(refunds.save(refund));
    }

    private RefundQuote requireRefund(BookingEntity booking, OffsetDateTime now, BigDecimal ownReservation) {
        if (booking.getState() != BookingState.CANCELLED) {
            throw refundUnavailable("REFUND_NOT_CANCELLED");
        }
        var quote = quoteLessReserved(booking, now, ownReservation);
        if (!quote.eligible()) throw refundUnavailable(quote.message());
        return quote;
    }

    private BookingEntity lockBooking(Long id) {
        return bookings.lockById(id).orElseThrow(RefundPolicyService::bookingNotFound);
    }

    private static ApiProblem bookingNotFound() {
        return new ApiProblem(HttpStatus.NOT_FOUND, "BOOKING_NOT_FOUND", "Booking not found.");
    }

    private static ApiProblem refundNotFound() {
        return new ApiProblem(HttpStatus.NOT_FOUND, "REFUND_NOT_FOUND", "Refund not found.");
    }

    private static ApiProblem refundUnavailable(String code) {
        String detail = switch (code) {
            case "BOOKING_RATE_UNCONFIRMED" -> "An administrator must confirm the original nightly rate before recording a refund.";
            case "REFUND_NOT_CANCELLED" -> "Refunds are available only for cancelled bookings.";
            case "REFUND_ALREADY_RECORDED" -> "A pending or completed refund already exists for this booking.";
            case "REFUND_CANCELLATION_TIME_UNKNOWN" -> "The original cancellation time is unknown.";
            case "REFUND_POLICY_EXPIRED" -> "The cancellation was less than three days before arrival.";
            case "REFUND_NO_COMPLETED_PAYMENT" -> "This booking has no completed payments to refund.";
            default -> "There is no amount available to refund for this booking.";
        };
        return new ApiProblem(HttpStatus.CONFLICT, code, detail);
    }
}
