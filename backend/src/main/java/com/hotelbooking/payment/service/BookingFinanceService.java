package com.hotelbooking.payment.service;

import com.hotelbooking.account.db.GuestStayRepository;
import com.hotelbooking.account.service.GuestAccountService;
import com.hotelbooking.booking.db.BookingEntity;
import com.hotelbooking.booking.db.BookingRepository;
import com.hotelbooking.booking.model.BookingState;
import com.hotelbooking.booking.model.PricingStatus;
import com.hotelbooking.config.ApiProblem;
import com.hotelbooking.payment.db.PaymentRepository;
import com.hotelbooking.payment.model.BookingFinance;
import com.hotelbooking.payment.model.PaymentDto;
import com.hotelbooking.payment.model.PaymentState;
import com.hotelbooking.refund.db.RefundRepository;
import com.hotelbooking.refund.model.RefundDto;
import com.hotelbooking.refund.model.RefundState;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

@Service
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class BookingFinanceService {
    private static final BigDecimal ZERO = new BigDecimal("0.00");
    private final GuestAccountService accounts;
    private final GuestStayRepository stays;
    private final BookingRepository bookings;
    private final PaymentRepository payments;
    private final RefundRepository refunds;

    public BookingFinanceService(GuestAccountService accounts, GuestStayRepository stays, BookingRepository bookings,
                                 PaymentRepository payments, RefundRepository refunds) {
        this.accounts = accounts;
        this.stays = stays;
        this.bookings = bookings;
        this.payments = payments;
        this.refunds = refunds;
    }

    public BookingFinance forStaff(Long id) {
        return finance(bookings.findById(id).orElseThrow(BookingFinanceService::notFound), true);
    }

    public BookingFinance forGuest(String username, Long id) {
        Long guestId = accounts.currentAccount(username).getGuest().getGuestId();
        return finance(stays.findOwned(id, guestId).orElseThrow(BookingFinanceService::notFound), false);
    }

    private BookingFinance finance(BookingEntity booking, boolean includeSourceReference) {
        Long bookingId = booking.getBookingId();
        var paymentRows = payments.findByBooking_BookingIdOrderByPaymentId(bookingId).stream()
                .map(PaymentDto::fromEntity).toList();
        var refundRows = refunds.findByBooking_BookingIdOrderByRefundId(bookingId).stream()
                .map(RefundDto::fromEntity).toList();
        var completed = paymentRows.stream().filter(p -> p.state() == PaymentState.COMPLETED)
                .map(PaymentDto::amount).reduce(ZERO, BigDecimal::add);
        var pending = paymentRows.stream().filter(p -> p.state() == PaymentState.PENDING)
                .map(PaymentDto::amount).reduce(ZERO, BigDecimal::add);
        var returned = refundRows.stream().filter(r -> r.state() == RefundState.COMPLETED)
                .map(RefundDto::amount).reduce(ZERO, BigDecimal::add);
        var reserved = refundRows.stream().filter(r -> r.state() == RefundState.PENDING)
                .map(RefundDto::amount).reduce(ZERO, BigDecimal::add);
        var total = booking.getAgreedTotal();
        boolean cancelled = booking.getState() == BookingState.CANCELLED || booking.getCancelledAt() != null;
        BigDecimal balance = total == null ? null : cancelled ? ZERO : total.subtract(completed).max(ZERO);
        boolean accepts = PaymentService.PAYABLE_STATES.contains(booking.getState())
                && balance != null && balance.signum() > 0;
        return new BookingFinance(bookingId, booking.getState(), PricingStatus.fromTotal(total),
                booking.getAgreedNightlyRate(), total, completed, pending, returned, reserved, balance,
                accepts, paymentRows, refundRows, pricingSource(booking, includeSourceReference),
                returned.add(reserved).compareTo(completed) > 0);
    }

    private static String pricingSource(BookingEntity booking, boolean includeSourceReference) {
        String source = PricingStatus.source(booking);
        return !includeSourceReference && source.startsWith("CONFIRMED: ") ? "STAFF_CONFIRMED" : source;
    }

    private static ApiProblem notFound() {
        return new ApiProblem(HttpStatus.NOT_FOUND, "BOOKING_NOT_FOUND", "Booking not found.");
    }
}
