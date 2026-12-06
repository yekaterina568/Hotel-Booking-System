package com.hotelbooking.admin.controller;

import com.hotelbooking.booking.model.BookingDto;
import com.hotelbooking.booking.service.BookingService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;

@RestController
public class BookingPricingController {
    private final BookingService bookings;

    public BookingPricingController(BookingService bookings) {
        this.bookings = bookings;
    }

    @PatchMapping("/api/admin/bookings/{id}/rate")
    public BookingDto confirmRate(@PathVariable Long id, @Valid @RequestBody Rate request) {
        return bookings.confirmLegacyRate(id, request.nightlyRate(), request.source());
    }

    public record Rate(@NotNull @DecimalMin("0.00") @Digits(integer = 8, fraction = 2) BigDecimal nightlyRate,
                       @NotBlank @Size(max = 140) String source) {}
}
