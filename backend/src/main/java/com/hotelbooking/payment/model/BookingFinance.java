package com.hotelbooking.payment.model;

import com.hotelbooking.booking.model.BookingState;
import com.hotelbooking.booking.model.PricingStatus;
import com.hotelbooking.refund.model.RefundDto;

import java.math.BigDecimal;
import java.util.List;

public record BookingFinance(Long bookingId, BookingState bookingState, PricingStatus priceStatus,
                             BigDecimal agreedNightlyRate, BigDecimal bookingTotal, BigDecimal completedPayments,
                             BigDecimal pendingPayments, BigDecimal completedRefunds, BigDecimal pendingRefunds,
                             BigDecimal balanceDue, boolean acceptsPayments, List<PaymentDto> payments,
                             List<RefundDto> refunds, String pricingSource, boolean legacyRefundHistory) {}
