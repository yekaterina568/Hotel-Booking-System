package com.hotelbooking.account.db;

import com.hotelbooking.account.model.StatusChange;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

/** Status changes of a booking, written by the booking_status_history trigger (migration week13-admin). */
@Repository
public class BookingHistoryRepository {
    private final NamedParameterJdbcTemplate jdbc;

    public BookingHistoryRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** The caller must have checked that the booking belongs to the guest. */
    public List<StatusChange> findByBooking(Long bookingId) {
        return jdbc.query("""
                        SELECT previous_state::text AS previous_state, new_state::text AS new_state, changed_at
                        FROM booking_status_history
                        WHERE booking_id = :bookingId
                        ORDER BY changed_at, event_id
                        """,
                Map.of("bookingId", bookingId),
                (rs, row) -> new StatusChange(
                        rs.getString("previous_state"),
                        rs.getString("new_state"),
                        rs.getObject("changed_at", OffsetDateTime.class)));
    }
}
