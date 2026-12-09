package com.hotelbooking.account.controller;

import com.hotelbooking.account.service.GuestReservationService;
import com.hotelbooking.room.model.RoomType;
import jakarta.validation.constraints.Positive;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

import static org.springframework.format.annotation.DateTimeFormat.ISO.DATE;

@RestController
@RequestMapping("/api/public")
public class PublicStayController {
    private final GuestReservationService reservations;

    PublicStayController(GuestReservationService reservations) {
        this.reservations = reservations;
    }

    @GetMapping("/stay-settings")
    GuestReservationService.Availability settings() {
        return reservations.publicAvailability(null, null, null, null);
    }

    @GetMapping("/hotels/{hotelId}/availability")
    GuestReservationService.Availability availability(@PathVariable @Positive Long hotelId,
            @RequestParam(required = false) @DateTimeFormat(iso = DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DATE) LocalDate to,
            @RequestParam(required = false) RoomType roomType) {
        return reservations.publicAvailability(hotelId, from, to, roomType);
    }
}
