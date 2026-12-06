package com.hotelbooking.booking.db;

import com.hotelbooking.booking.model.BookingState;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface BookingRepository extends JpaRepository<BookingEntity, Long> {
    /** Lock the current booking state before changing dates or status. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select b from BookingEntity b where b.bookingId = :id")
    Optional<BookingEntity> lockById(long id);

    // Serialize requests for one guest, while remaining compatible with the foreign key lock on reservations.
    @Query(value = "SELECT guest_id FROM guests WHERE guest_id = :id FOR NO KEY UPDATE", nativeQuery = true)
    Long lockGuestOperations(@Param("id") Long guestId);

    Optional<BookingEntity> findByGuest_GuestIdAndGuestOperationKey(Long guestId, UUID operationKey);

    /** Bookings of one room in the given states whose stay overlaps [from, to). */
    @Query("""
            select b from BookingEntity b
            where b.room.roomId = :roomId
              and b.state in :states
              and b.expectedArrival < :to
              and b.expectedDeparture > :from
            """)
    List<BookingEntity> findOverlapping(@Param("roomId") Long roomId,
                                        @Param("states") Collection<BookingState> states,
                                        @Param("from") OffsetDateTime from,
                                        @Param("to") OffsetDateTime to);

    /** All bookings in the given states whose stay overlaps [from, to). */
    @Query("""
            select b from BookingEntity b
            where b.state in :states
              and b.expectedArrival < :to
              and b.expectedDeparture > :from
            """)
    List<BookingEntity> findActiveInPeriod(@Param("states") Collection<BookingState> states,
                                           @Param("from") OffsetDateTime from,
                                           @Param("to") OffsetDateTime to);

    /**
     * Locks the room row until the end of the current transaction (SELECT ... FOR UPDATE).
     * Two requests that book or extend the same room are executed one after another, so the second one
     * sees the booking made by the first one in its overlap check. Returns null when the room does not exist.
     */
    @Query(value = "SELECT room_id FROM rooms WHERE room_id = :roomId FOR UPDATE", nativeQuery = true)
    Long lockRoom(@Param("roomId") Long roomId);

    @Query(value = "SELECT CAST(cleaning_state AS text) FROM rooms WHERE room_id = :roomId FOR UPDATE",
            nativeQuery = true)
    String lockRoomCleaningState(@Param("roomId") Long roomId);

    @Modifying
    @Query(value = "UPDATE rooms SET cleaning_state = 'DIRTY' WHERE room_id = :roomId", nativeQuery = true)
    void markRoomDirty(@Param("roomId") Long roomId);

    @Query(value = "SELECT price_per_night FROM rooms WHERE room_id = :roomId", nativeQuery = true)
    BigDecimal findRoomRate(@Param("roomId") Long roomId);

    /** Turns off every keycard issued for the booking. Returns how many cards were deactivated. */
    @Modifying
    @Query("update KeycardEntity k set k.isActive = false where k.booking.bookingId = :bookingId and k.isActive = true")
    int deactivateKeycards(@Param("bookingId") Long bookingId);
}
