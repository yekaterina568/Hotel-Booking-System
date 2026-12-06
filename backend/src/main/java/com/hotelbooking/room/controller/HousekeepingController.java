package com.hotelbooking.room.controller;

import com.hotelbooking.room.model.CleaningState;
import com.hotelbooking.room.service.HousekeepingService;
import com.hotelbooking.room.service.HousekeepingService.Room;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/housekeeping/rooms")
public class HousekeepingController {
    private final HousekeepingService rooms;

    HousekeepingController(HousekeepingService rooms) {
        this.rooms = rooms;
    }

    @GetMapping
    List<Room> list(@RequestParam(required = false) @Positive Long hotelId,
                    @RequestParam(required = false) CleaningState state) {
        return rooms.list(hotelId, state);
    }

    @PatchMapping("/{id}")
    Room update(@PathVariable @Positive Long id, @Valid @RequestBody UpdateCleaningState request) {
        return rooms.update(id, request.cleaningState());
    }

    record UpdateCleaningState(@NotNull CleaningState cleaningState) {}
}
