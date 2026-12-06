package com.hotelbooking.reception;

import com.hotelbooking.booking.model.BookingDto;
import com.hotelbooking.booking.model.BookingState;
import com.hotelbooking.booking.model.PricingStatus;
import com.hotelbooking.room.model.CleaningState;
import com.hotelbooking.room.model.RoomType;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;

import static com.hotelbooking.reception.ReceptionData.*;

@Repository
class ReceptionRepository {
    private static final int PAGE_SIZE = 20;
    private static final String INVENTORY = " FROM rooms r JOIN hotels h USING (hotel_id) ";
    private static final String BOOKINGS = """
             FROM bookings b JOIN rooms r USING (room_id) JOIN hotels h USING (hotel_id)
             JOIN guests g USING (guest_id)
            """;
    private static final String RESERVATION_FIELDS = """
            SELECT b.booking_id, b.guest_id, concat_ws(' ', g.first_name, g.last_name) AS guest,
                   r.room_id, r.room_number, r.room_type, b.priced_nights, b.agreed_total, h.hotel_id, h.name AS hotel,
                   b.state, b.expected_arrival, b.expected_departure, b.checked_out_at, b.cancelled_at
            """;
    private static final String ACTIVE_BOOKINGS = "b.state IN ('CONFIRMED', 'CHECKEDIN')";
    private static final String SCHEDULED_BOOKINGS = "b.state IN ('CONFIRMED', 'CHECKEDIN', 'CHECKEDOUT')";

    private final NamedParameterJdbcTemplate jdbc;

    ReceptionRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    List<Hotel> hotels() {
        return jdbc.query("SELECT hotel_id, name FROM hotels ORDER BY name, hotel_id",
                (rs, row) -> new Hotel(rs.getLong(1), rs.getString(2)));
    }

    List<Room> rooms(RoomFilter filter, OffsetDateTime arrival, OffsetDateTime departure) {
        var params = roomParams(filter).addValue("arrival", arrival).addValue("departure", departure);
        String availability = arrival == null ? "NULL::boolean" : """
                NOT EXISTS (SELECT 1 FROM bookings b WHERE b.room_id = r.room_id AND
                """ + ACTIVE_BOOKINGS + """
                AND tstzrange(b.expected_arrival, b.expected_departure, '[)') && tstzrange(:arrival, :departure, '[)'))
                """;
        return jdbc.query("""
                SELECT r.room_id, r.room_number, r.room_type, r.cleaning_state, r.price_per_night,
                       h.hotel_id, h.name AS hotel,
                       EXISTS (SELECT 1 FROM bookings b WHERE b.room_id = r.room_id AND b.state = 'CHECKEDIN') AS occupied,
                """ + availability + " AS available_for_stay " + INVENTORY + " WHERE TRUE " + roomWhere(filter)
                + " ORDER BY h.name, h.hotel_id, r.room_number, r.room_id", params, (rs, row) ->
                new Room(rs.getLong("room_id"), rs.getInt("room_number"),
                        RoomType.valueOf(rs.getString("room_type")), CleaningState.valueOf(rs.getString("cleaning_state")),
                        rs.getBigDecimal("price_per_night"), rs.getLong("hotel_id"), rs.getString("hotel"),
                        rs.getBoolean("occupied"), rs.getObject("available_for_stay", Boolean.class)));
    }

    List<Reservation> calendar(RoomFilter filter, OffsetDateTime from, OffsetDateTime to, BookingState state) {
        var params = roomParams(filter).addValue("from", from).addValue("to", to)
                .addValue("state", state == null ? null : state.name());
        String visibleStates = state == null ? "b.state = 'CHECKEDOUT'" : "b.state = CAST(:state AS booking_state_enum)";
        return jdbc.query(RESERVATION_FIELDS + BOOKINGS + """
                WHERE b.expected_arrival < :to AND b.expected_departure > :from
                AND (
                """ + ACTIVE_BOOKINGS + " OR " + visibleStates + ")" + roomWhere(filter)
                + " ORDER BY b.expected_arrival, b.expected_departure, b.booking_id", params, (rs, row) -> reservation(rs));
    }

    BookingCounts counts(RoomFilter filter, OffsetDateTime from, OffsetDateTime to) {
        var params = roomParams(filter).addValue("from", from).addValue("to", to);
        return jdbc.queryForObject("""
                SELECT count(*) FILTER (WHERE b.state = 'CONFIRMED' AND b.expected_arrival >= :from
                                             AND b.expected_arrival < :to) AS arrivals,
                       count(*) FILTER (WHERE b.expected_departure >= :from AND b.expected_departure < :to) AS departures,
                       count(DISTINCT b.guest_id) FILTER (WHERE b.state = 'CHECKEDIN') AS guests
                FROM bookings b JOIN rooms r USING (room_id) JOIN hotels h USING (hotel_id)
                WHERE
                """ + ACTIVE_BOOKINGS + roomWhere(filter), params,
                (rs, row) -> new BookingCounts(rs.getLong("arrivals"), rs.getLong("departures"), rs.getLong("guests")));
    }

    List<Reservation> upcoming(RoomFilter filter, OffsetDateTime from) {
        return jdbc.query(RESERVATION_FIELDS + BOOKINGS + """
                WHERE b.state = 'CONFIRMED' AND b.expected_arrival >= :from
                """ + roomWhere(filter) + " ORDER BY b.expected_arrival, b.booking_id LIMIT 10",
                roomParams(filter).addValue("from", from), (rs, row) -> reservation(rs));
    }

    Page<Reservation> movements(RoomFilter filter, OffsetDateTime from, OffsetDateTime to, boolean arrivals,
                                boolean includeOverdue, int page) {
        var params = pageParams(roomParams(filter).addValue("from", from).addValue("to", to), page);
        String date = arrivals ? "b.expected_arrival" : "b.expected_departure";
        String scheduled = "(" + date + " >= :from AND " + date + " < :to)";
        String overdue = includeOverdue ? " OR (b.state = 'CHECKEDIN' AND b.expected_departure < :from)" : "";
        return reservationPage(params, " WHERE " + SCHEDULED_BOOKINGS + " AND (" + scheduled + overdue + ")"
                + roomWhere(filter) + " ORDER BY " + date + ", b.booking_id", page);
    }

    Page<Reservation> search(RoomFilter filter, BookingState state, String search, int page) {
        var params = pageParams(roomParams(filter).addValue("search", search)
                .addValue("state", state == null ? null : state.name()), page);
        String conditions = roomWhere(filter)
                + (state == null ? "" : " AND b.state = CAST(:state AS booking_state_enum)")
                + (search.isEmpty() ? "" : " " + """
                   AND strpos(lower(concat_ws(' ', b.booking_id, g.first_name, g.last_name, r.room_number, h.name)),
                              lower(:search)) > 0
                   """);
        return reservationPage(params, " WHERE TRUE " + conditions + " ORDER BY b.expected_arrival DESC, b.booking_id DESC", page);
    }

    Reservation detail(long id) {
        return jdbc.query(RESERVATION_FIELDS + BOOKINGS + " WHERE b.booking_id = :id",
                new MapSqlParameterSource("id", id), rs -> rs.next() ? reservation(rs) : null);
    }

    Page<Guest> guests(String search, int page) {
        var params = pageParams(new MapSqlParameterSource("search", search), page);
        String where = search.isEmpty() ? "" : """
                 WHERE strpos(lower(concat_ws(' ', guest_id, first_name, last_name)), lower(:search)) > 0
                """;
        List<Guest> rows = jdbc.query("SELECT guest_id, first_name, last_name FROM guests " + where
                + " ORDER BY last_name, first_name, guest_id LIMIT :limit OFFSET :offset", params,
                (rs, row) -> new Guest(rs.getLong("guest_id"), rs.getString("first_name"), rs.getString("last_name")));
        return Page.from(rows, page, PAGE_SIZE);
    }

    private Page<Reservation> reservationPage(MapSqlParameterSource params, String conditions, int page) {
        var rows = jdbc.query(RESERVATION_FIELDS + BOOKINGS + conditions + " LIMIT :limit OFFSET :offset", params,
                (rs, row) -> reservation(rs));
        return Page.from(rows, page, PAGE_SIZE);
    }

    private static String roomWhere(RoomFilter filter) {
        return (filter.hotelId() == null ? "" : " AND h.hotel_id = :hotelId")
                + (filter.roomType() == null ? "" : " AND r.room_type = CAST(:roomType AS room_type_enum)")
                + (filter.roomNumber() == null ? "" : " AND r.room_number = :roomNumber");
    }

    private static MapSqlParameterSource roomParams(RoomFilter filter) {
        return new MapSqlParameterSource("hotelId", filter.hotelId()).addValue("roomNumber", filter.roomNumber())
                .addValue("roomType", filter.roomType() == null ? null : filter.roomType().name());
    }

    private static MapSqlParameterSource pageParams(MapSqlParameterSource params, int page) {
        return params.addValue("limit", PAGE_SIZE + 1).addValue("offset", (page - 1L) * PAGE_SIZE);
    }

    private static Reservation reservation(ResultSet rs) throws SQLException {
        var arrival = rs.getObject("expected_arrival", OffsetDateTime.class);
        var departure = rs.getObject("expected_departure", OffsetDateTime.class);
        Integer pricedNights = rs.getObject("priced_nights", Integer.class);
        long nights = pricedNights == null ? BookingDto.countNights(arrival, departure) : pricedNights;
        var total = rs.getBigDecimal("agreed_total");
        return new Reservation(rs.getLong("booking_id"), rs.getLong("guest_id"), rs.getString("guest"),
                rs.getLong("room_id"), rs.getInt("room_number"), RoomType.valueOf(rs.getString("room_type")),
                rs.getLong("hotel_id"), rs.getString("hotel"), BookingState.valueOf(rs.getString("state")),
                arrival, departure, rs.getObject("checked_out_at", OffsetDateTime.class),
                rs.getObject("cancelled_at", OffsetDateTime.class), nights, total, PricingStatus.fromTotal(total));
    }
}
