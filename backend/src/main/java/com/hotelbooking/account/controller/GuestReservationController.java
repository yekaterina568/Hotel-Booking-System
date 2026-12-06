package com.hotelbooking.account.controller;

import com.hotelbooking.account.model.GuestBookingRequest;
import com.hotelbooking.account.service.GuestReservationService;
import com.hotelbooking.booking.model.BookingDto;
import com.hotelbooking.hotel.model.HotelDto;
import com.hotelbooking.room.model.RoomType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

import static org.springframework.format.annotation.DateTimeFormat.ISO.DATE;

@RestController
@RequestMapping("/api/me")
public class GuestReservationController {
    private final GuestReservationService reservations;

    GuestReservationController(GuestReservationService reservations) {
        this.reservations = reservations;
    }

    @GetMapping("/hotels")
    List<HotelDto> hotels(Authentication auth) {
        return reservations.hotels(auth.getName());
    }

    @GetMapping("/availability")
    GuestReservationService.Availability availability(Authentication auth,
            @RequestParam(required = false) @DateTimeFormat(iso = DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DATE) LocalDate to,
            @RequestParam(required = false) @Positive Long hotelId,
            @RequestParam(required = false) RoomType roomType) {
        return reservations.available(auth.getName(), hotelId, from, to, roomType);
    }

    @PostMapping("/bookings")
    @ResponseStatus(HttpStatus.CREATED)
    BookingDto create(Authentication auth, @Valid @RequestBody GuestBookingRequest request) {
        return reservations.create(auth.getName(), request);
    }
}
