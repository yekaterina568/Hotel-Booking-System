package com.hotelbooking.payment.controller;

import com.hotelbooking.payment.model.BookingFinance;
import com.hotelbooking.payment.service.BookingFinanceService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class BookingFinanceController {
    private final BookingFinanceService finance;

    public BookingFinanceController(BookingFinanceService finance) {
        this.finance = finance;
    }

    @GetMapping("/api/bookings/{id}/finance")
    public BookingFinance forStaff(@PathVariable Long id) {
        return finance.forStaff(id);
    }

    @GetMapping("/api/me/bookings/{id}/finance")
    public BookingFinance forGuest(@PathVariable Long id, Authentication authentication) {
        return finance.forGuest(authentication.getName(), id);
    }
}
