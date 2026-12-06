package com.hotelbooking.room.service;

import com.hotelbooking.hotel.db.HotelEntity;
import com.hotelbooking.hotel.db.HotelRepository;
import com.hotelbooking.room.db.RoomEntity;
import com.hotelbooking.room.db.RoomRepository;
import com.hotelbooking.room.model.CleaningState;
import com.hotelbooking.room.model.RoomType;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Objects;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class HousekeepingService {
    private final RoomRepository rooms;
    private final HotelRepository hotels;

    public HousekeepingService(RoomRepository rooms, HotelRepository hotels) {
        this.rooms = rooms;
        this.hotels = hotels;
    }

    public List<Room> list(Long hotelId, CleaningState state) {
        var hotelNames = hotels.findAll().stream()
                .collect(Collectors.toMap(HotelEntity::getHotelId, HotelEntity::getName));
        return rooms.findAll(Sort.by("hotelId", "roomNumber")).stream()
                .filter(room -> hotelId == null || Objects.equals(room.getHotelId(), hotelId))
                .filter(room -> state == null || room.getCleaningState() == state)
                .map(room -> Room.from(room, hotelNames.get(room.getHotelId())))
                .toList();
    }

    @Transactional
    @CacheEvict(value = "rooms", allEntries = true)
    public Room update(Long id, CleaningState cleaningState) {
        RoomEntity room = rooms.lockById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Room not found."));
        room.setCleaningState(cleaningState);
        return Room.from(room, hotels.getReferenceById(room.getHotelId()).getName());
    }

    public record Room(Long roomId, Integer roomNumber, RoomType roomType, CleaningState cleaningState,
                       Long hotelId, String hotelName) {
        static Room from(RoomEntity room, String hotelName) {
            return new Room(room.getRoomId(), room.getRoomNumber(), room.getRoomType(), room.getCleaningState(),
                    room.getHotelId(), hotelName);
        }
    }
}
