package com.hotelbooking.account.model;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.time.LocalDate;
import java.time.OffsetDateTime;

public record GuestBookingRequest(@NotNull @Positive Long roomId,
                                  LocalDate arrivalDate, LocalDate departureDate,
                                  OffsetDateTime expectedArrival, OffsetDateTime expectedDeparture) {}
