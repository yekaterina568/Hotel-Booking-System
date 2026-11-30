package com.hotelbooking.reception;

import com.hotelbooking.booking.model.BookingState;
import com.hotelbooking.room.model.RoomType;
import jakarta.validation.constraints.Positive;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

import static com.hotelbooking.reception.ReceptionData.*;
import static org.springframework.format.annotation.DateTimeFormat.ISO.DATE;

@RestController
@RequestMapping("/api/reception")
public class ReceptionController {
    private final ReceptionService service;

    ReceptionController(ReceptionService service) {
        this.service = service;
    }

    @GetMapping("/metadata")
    Metadata metadata() {
        return service.metadata();
    }

    @GetMapping("/overview")
    Overview overview(@RequestParam(required = false) @Positive Long hotelId) {
        return service.overview(new RoomFilter(hotelId, null, null));
    }

    @GetMapping("/calendar")
    Calendar calendar(@RequestParam @DateTimeFormat(iso = DATE) LocalDate from,
                      @RequestParam @DateTimeFormat(iso = DATE) LocalDate to,
                      @RequestParam(required = false) @Positive Long hotelId,
                      @RequestParam(required = false) RoomType roomType,
                      @RequestParam(required = false) @Positive Integer roomNumber,
                      @RequestParam(required = false) BookingState state) {
        return service.calendar(from, to, new RoomFilter(hotelId, roomType, roomNumber), state);
    }

    @GetMapping("/rooms")
    List<Room> rooms(@RequestParam @DateTimeFormat(iso = DATE) LocalDate from,
                     @RequestParam @DateTimeFormat(iso = DATE) LocalDate to,
                     @RequestParam(required = false) @Positive Long hotelId,
                     @RequestParam(required = false) RoomType roomType,
                     @RequestParam(required = false) @Positive Integer roomNumber) {
        return service.rooms(from, to, new RoomFilter(hotelId, roomType, roomNumber));
    }

    @GetMapping("/reservations")
    Page<Reservation> reservations(@RequestParam(required = false) @Positive Long hotelId,
                                   @RequestParam(required = false) RoomType roomType,
                                   @RequestParam(required = false) @Positive Integer roomNumber,
                                   @RequestParam(required = false) BookingState state,
                                   @RequestParam(defaultValue = "") String search,
                                   @RequestParam(defaultValue = "1") int page) {
        return service.search(new RoomFilter(hotelId, roomType, roomNumber), state, search, page);
    }

    @GetMapping("/reservations/{id}")
    Reservation reservation(@PathVariable @Positive long id) {
        return service.detail(id);
    }

    @GetMapping("/arrivals")
    Page<Movement> arrivals(@RequestParam @DateTimeFormat(iso = DATE) LocalDate date,
                            @RequestParam(required = false) @Positive Long hotelId,
                            @RequestParam(defaultValue = "1") int page) {
        return service.movements(date, new RoomFilter(hotelId, null, null), true, page);
    }

    @GetMapping("/departures")
    Page<Movement> departures(@RequestParam @DateTimeFormat(iso = DATE) LocalDate date,
                               @RequestParam(required = false) @Positive Long hotelId,
                               @RequestParam(defaultValue = "1") int page) {
        return service.movements(date, new RoomFilter(hotelId, null, null), false, page);
    }

    @GetMapping("/guests")
    Page<Guest> guests(@RequestParam(defaultValue = "") String search, @RequestParam(defaultValue = "1") int page) {
        return service.guests(search, page);
    }
}
