package com.hotelbooking.payment.model;

import jakarta.validation.constraints.NotNull;

public record PaymentStatusRequest(@NotNull PaymentState state) {}
