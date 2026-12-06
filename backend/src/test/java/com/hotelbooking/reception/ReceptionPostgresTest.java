package com.hotelbooking.reception;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.cache.CacheManager;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@EnabledIfEnvironmentVariable(named = "WEEK14_TEST_JDBC_URL", matches = "jdbc:postgresql:.*")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.security.user.name=reception-it-admin", "spring.security.user.password=test-only",
        "hotel.auth.receptionist.username=reception-it", "hotel.auth.receptionist.password=test-only",
        "hotel.auth.guest.username=reception-it-guest", "hotel.auth.guest.password=test-only",
        "hotel.auth.housekeeping.username=reception-it-housekeeping", "hotel.auth.housekeeping.password=test-only",
        "hotel.reporting-zone=Asia/Almaty"
})
class ReceptionPostgresTest {
    private static final String ADMIN = "reception-it-admin";
    private static final String RECEPTIONIST = "reception-it";
    private static final String GUEST = "reception-it-guest";
    private static final String HOUSEKEEPING = "reception-it-housekeeping";
    private static final ZoneId HOTEL_ZONE = ZoneId.of("Asia/Almaty");
    private static final HttpClient HTTP = HttpClient.newHttpClient();
    private static final JsonMapper JSON = JsonMapper.builder().build();

    @LocalServerPort int port;
    @Autowired JdbcTemplate db;
    @Autowired CacheManager caches;

    @DynamicPropertySource
    static void isolatedSchema(DynamicPropertyRegistry properties) {
        var schema = "week14_it_" + UUID.randomUUID().toString().replace("-", "");
        var url = System.getenv("WEEK14_TEST_JDBC_URL");
        var user = System.getenv().getOrDefault("POSTGRES_USER", "postgres");
        var password = System.getenv().getOrDefault("POSTGRES_PASSWORD", "");
        new JdbcTemplate(new DriverManagerDataSource(url, user, password)).execute("CREATE SCHEMA " + schema);
        properties.add("spring.datasource.url", () -> url + (url.contains("?") ? "&" : "?")
                + "currentSchema=" + schema + ",public");
        properties.add("spring.datasource.username", () -> user);
        properties.add("spring.datasource.password", () -> password);
        properties.add("spring.liquibase.default-schema", () -> schema);
    }

    @BeforeEach
    void inventory() {
        db.execute("""
                TRUNCATE bookings, guests, guest_accounts, rooms, hotels, booking_status_history,
                         bookings_archive, keycards, refunds, reviews, payments RESTART IDENTITY
                """);
        db.execute("""
                INSERT INTO hotels (name, city) VALUES ('River Hotel', 'Almaty'), ('Mountain Hotel', 'Almaty');
                INSERT INTO rooms (hotel_id, room_number, room_type, cleaning_state, price_per_night) VALUES
                    (1, 101, 'SINGLE', 'DIRTY', 100), (1, 102, 'SUITE', 'CLEANING', 200),
                    (2, 101, 'SINGLE', 'CLEANED', 120), (2, 102, 'TWIN', 'CLEANED', 140);
                INSERT INTO guests (passport_num, first_name, last_name, phone_num) VALUES
                    ('TEST001', 'Riley', 'Morgan', '7000000001'), ('TEST002', 'Alex', 'Chen', '7000000002');
                """);
        caches.getCacheNames().forEach(name -> caches.getCache(name).clear());
    }

    @Test
    void calendarClipsSpanningBookingsAndKeepsAdjacentStaysSeparate() throws Exception {
        var from = LocalDate.of(2031, 6, 9);
        var end = from.plusDays(5);
        long excludedBefore = stay(1, "CONFIRMED", at(from.minusDays(4), 0), at(from.minusDays(2), 0));
        long spanning = stay(1, "CONFIRMED", at(from.minusDays(2), 0), at(from.plusDays(2), 0));
        long adjacent = stay(1, "CONFIRMED", at(from.plusDays(2), 0), at(end, 0));
        long excludedAfter = stay(1, "CONFIRMED", at(end, 0), at(end.plusDays(2), 0));
        long entirelySpanning = stay(2, "CHECKEDIN", at(from.minusDays(3), 20), at(end.plusDays(1), 12));
        long sameDay = stay(3, "CHECKEDOUT", at(from.plusDays(1), 8), at(from.plusDays(1), 10));

        var view = get(calendar(from, end));
        assertThat(ids(view.get("stays"), "/reservation/bookingId"))
                .containsExactlyInAnyOrder(spanning, adjacent, entirelySpanning, sameDay)
                .doesNotContain(excludedBefore, excludedAfter);
        var startsBefore = find(view.get("stays"), "/reservation/bookingId", spanning);
        var startsAdjacent = find(view.get("stays"), "/reservation/bookingId", adjacent);
        assertThat(startsBefore.get("startDate").asString()).isEqualTo(from.minusDays(2).toString());
        assertThat(startsBefore.get("endDate").asString()).isEqualTo(startsAdjacent.get("startDate").asString());
        assertThat(find(view.get("stays"), "/reservation/bookingId", entirelySpanning).get("endDate").asString())
                .isEqualTo(end.plusDays(1).toString());
        assertThat(find(view.get("stays"), "/reservation/bookingId", sameDay).get("endDate").asString())
                .isEqualTo(from.plusDays(2).toString());
        assertThat(find(view.get("rooms"), "/room/roomId", 1).get("unavailableDates").size()).isEqualTo(5);
        assertThat(startsBefore.get("reservation").get("totalPrice").asInt()).isEqualTo(400);
    }

    @Test
    void calendarCombinesPropertyTypeNumberAndStatusWithoutMakingHiddenStaysAvailable() throws Exception {
        var from = LocalDate.of(2032, 4, 8);
        var departure = from.plusDays(2);
        long active = stay(3, "CONFIRMED", at(from, 14), at(departure, 12));
        long cancelled = stay(3, "CANCELLED", at(from, 14), at(departure, 12));
        long archived = stay(3, "ARCHIVED", at(from, 14), at(departure, 12));
        stay(1, "CONFIRMED", at(from, 14), at(departure, 12));
        var filter = calendar(from, departure) + "&hotelId=2&roomType=SINGLE&roomNumber=101";

        var normal = get(filter);
        assertThat(ids(normal.get("rooms"), "/room/roomId")).containsExactly(3L);
        assertThat(ids(normal.get("stays"), "/reservation/bookingId")).containsExactly(active);
        var cancelledFilter = get(filter + "&state=CANCELLED");
        assertThat(ids(cancelledFilter.get("stays"), "/reservation/bookingId")).containsExactly(cancelled);
        assertThat(cancelledFilter.at("/rooms/0/unavailableDates/0").asString()).isEqualTo(from.toString());
        assertThat(ids(get(filter + "&state=ARCHIVED").get("stays"), "/reservation/bookingId")).containsExactly(archived);
        assertThat(get(calendar(departure.plusDays(1), departure.plusDays(5))).get("stays").isEmpty()).isTrue();
        assertThat(get(filter.replace("roomNumber=101", "roomNumber=102")).get("rooms").isEmpty()).isTrue();
    }

    @Test
    void validatesRequiredDatesLimitsEnumsAndPagination() throws Exception {
        var from = LocalDate.of(2030, 1, 1);
        for (var route : List.of(calendar(from, from), calendar(from.plusDays(1), from),
                calendar(from, from.plusDays(63)), "/api/reception/calendar?from=tomorrow",
                "/api/reception/calendar?from=2030-01-01", calendar(from, from.plusDays(1)) + "&state=BOOKED",
                calendar(from, from.plusDays(1)) + "&hotelId=0", rooms(from, from.plusDays(31)),
                "/api/reception/guests?page=0", "/api/reception/reservations?search=" + "a".repeat(101))) {
            assertThat(call("GET", route, null, RECEPTIONIST).statusCode()).as(route).isEqualTo(400);
        }
        assertThat(call("GET", calendar(from, from.plusDays(62)), null, RECEPTIONIST).statusCode()).isEqualTo(200);
    }

    @Test
    void availabilityUsesStayOverlapAndKeepsOccupancyAndCleaningIndependent() throws Exception {
        var from = LocalDate.now(HOTEL_ZONE).plusDays(8);
        var to = from.plusDays(2);
        stay(1, "CONFIRMED", at(from.plusDays(1), 14), at(to.plusDays(1), 12));
        stay(2, "CHECKEDIN", at(from.minusDays(10), 14), at(from, 14));
        stay(3, "CANCELLED", at(from, 14), at(to, 12));
        stay(4, "CONFIRMED", at(to, 12), at(to.plusDays(1), 12));
        var data = get(rooms(from, to));
        var reservedButVacant = find(data, "/roomId", 1);
        assertThat(reservedButVacant.get("availableForStay").asBoolean()).isFalse();
        assertThat(reservedButVacant.get("occupied").asBoolean()).isFalse();
        assertThat(reservedButVacant.get("cleaningState").asString()).isEqualTo("DIRTY");
        var checkedInButAdjacent = find(data, "/roomId", 2);
        assertThat(checkedInButAdjacent.get("availableForStay").asBoolean()).isTrue();
        assertThat(checkedInButAdjacent.get("occupied").asBoolean()).isTrue();
        assertThat(checkedInButAdjacent.get("cleaningState").asString()).isEqualTo("CLEANING");
        assertThat(find(data, "/roomId", 3).get("availableForStay").asBoolean()).isTrue();
        assertThat(find(data, "/roomId", 4).get("availableForStay").asBoolean()).isTrue();

        stay(3, "CONFIRMED", at(to, 9), at(to, 11));
        var lastNight = get(calendar(to.minusDays(1), to) + "&hotelId=2&roomNumber=101");
        assertThat(lastNight.get("stays").isEmpty()).isTrue();
        assertThat(lastNight.at("/rooms/0/unavailableDates/0").asString()).isEqualTo(to.minusDays(1).toString());
    }

    @Test
    void overviewMovementsAndSearchReflectLiveRecords() throws Exception {
        var today = LocalDate.now(HOTEL_ZONE);
        long arrival = stay(1, "CONFIRMED", at(today, 14), at(today.plusDays(2), 12));
        long overdue = stay(2, "CHECKEDIN", at(today.minusDays(3), 14), at(today.minusDays(1), 12));
        long due = stay(3, "CHECKEDIN", at(today.minusDays(2), 14), at(today, 12));
        long upcoming = stay(4, "CONFIRMED", at(today.plusDays(3), 14), at(today.plusDays(4), 12));

        var overview = get("/api/reception/overview");
        assertThat(overview.get("arrivals").asInt()).isEqualTo(1);
        assertThat(overview.get("departures").asInt()).isEqualTo(1);
        assertThat(overview.get("checkedInGuests").asInt()).isEqualTo(1);
        assertThat(overview.get("occupiedRooms").asInt()).isEqualTo(2);
        assertThat(overview.get("dirtyRooms").asInt()).isEqualTo(1);
        assertThat(overview.get("availableRooms").asInt()).isEqualTo(1);
        assertThat(ids(overview.get("upcoming"), "/bookingId")).containsExactly(upcoming);
        assertThat(ids(get("/api/reception/arrivals?date=" + today).get("rows"), "/reservation/bookingId"))
                .containsExactly(arrival);
        var departures = get("/api/reception/departures?date=" + today).get("rows");
        assertThat(ids(departures, "/reservation/bookingId")).containsExactly(overdue, due);
        assertThat(find(departures, "/reservation/bookingId", overdue).get("overdue").asBoolean()).isTrue();
        var results = get("/api/reception/reservations?search=Riley%20Morgan&hotelId=2&state=CONFIRMED");
        assertThat(ids(results.get("rows"), "/bookingId")).containsExactly(upcoming);
        assertThat(ids(get("/api/reception/reservations?search=Riley%20Morgan&hotelId=2")
                .get("rows"), "/bookingId")).containsExactly(upcoming, due);
        assertThat(get("/api/reception/guests?search=Alex").at("/rows/0/lastName").asString()).isEqualTo("Chen");
        assertThat(get("/api/reception/guests?search=Alex").at("/rows/0/passportNum").isMissingNode()).isTrue();
    }

    @Test
    void reservationAndGuestResultsArePaginated() throws Exception {
        db.update("""
                INSERT INTO guests (passport_num, first_name, last_name, phone_num)
                SELECT 'PAGE' || n, 'Demo', 'Guest ' || n, '7000000000' FROM generate_series(101, 121) n
                """);
        db.update("""
                INSERT INTO bookings (guest_id, room_id, state, expected_arrival, expected_departure)
                SELECT guest_id, 1, 'CANCELLED', '2032-04-08T14:00+05:00', '2032-04-10T12:00+05:00'
                FROM guests WHERE passport_num LIKE 'PAGE%'
                """);
        for (var route : List.of("/api/reception/guests?search=Demo", "/api/reception/reservations?state=CANCELLED")) {
            var first = get(route);
            var last = get(route + "&page=2");
            assertThat(first.get("rows").size()).isEqualTo(20);
            assertThat(first.get("hasNext").asBoolean()).isTrue();
            assertThat(last.get("rows").size()).isEqualTo(1);
            assertThat(last.get("hasNext").asBoolean()).isFalse();
        }
    }

    @Test
    void receptionistCreatesChecksInExtendsAndChecksOutWithExistingSideEffects() throws Exception {
        var today = LocalDate.now(HOTEL_ZONE);
        var guest = call("POST", "/api/guests", """
                {"firstName":"Dana","lastName":"Kim","passportNum":"TEST883","phoneNum":"7000000883"}
                """, RECEPTIONIST);
        assertThat(guest.statusCode()).isEqualTo(201);
        long guestId = JSON.readTree(guest.body()).get("guestId").asLong();
        long id = create(1, guestId, at(today.plusDays(1), 14), at(today.plusDays(2), 12));
        assertThat(JSON.readTree(call("GET", "/api/reception/reservations/" + id, null, RECEPTIONIST).body())
                .get("guest").asString()).isEqualTo("Dana Kim");

        var action = "/api/bookings/" + id;
        assertThat(call("POST", action + "/check-out", null, RECEPTIONIST).statusCode()).isEqualTo(409);
        assertThat(call("POST", action + "/check-in", null, RECEPTIONIST).statusCode()).isEqualTo(409);
        assertThat(call("PATCH", "/api/housekeeping/rooms/1", """
                {"cleaningState":"CLEANING"}
                """, HOUSEKEEPING).statusCode()).isEqualTo(200);
        assertThat(call("POST", action + "/check-in", null, RECEPTIONIST).statusCode()).isEqualTo(409);
        assertThat(call("PATCH", "/api/housekeeping/rooms/1", """
                {"cleaningState":"CLEANED"}
                """, HOUSEKEEPING).statusCode()).isEqualTo(200);
        assertThat(call("POST", action + "/check-in", null, RECEPTIONIST).statusCode()).isEqualTo(200);
        var extended = call("POST", action + "/extend", """
                {"newDeparture":"%s"}
                """.formatted(at(today.plusDays(4), 12)), RECEPTIONIST);
        assertThat(extended.statusCode()).isEqualTo(200);
        assertThat(JSON.readTree(extended.body()).get("nights").asInt()).isEqualTo(3);
        db.update("INSERT INTO keycards (booking_id, card_uid) VALUES (?, 'WEEK14KEY')", id);
        assertThat(call("POST", action + "/check-out", null, RECEPTIONIST).statusCode()).isEqualTo(200);
        assertThat(get("/api/reception/reservations/" + id).get("state").asString()).isEqualTo("CHECKEDOUT");
        assertThat(db.queryForObject("SELECT cleaning_state FROM rooms WHERE room_id = 1", String.class)).isEqualTo("DIRTY");
        assertThat(db.queryForObject("SELECT is_active FROM keycards WHERE booking_id = ?", Boolean.class, id)).isFalse();
        assertThat(db.queryForList("SELECT new_state FROM booking_status_history WHERE booking_id = ? ORDER BY event_id",
                String.class, id)).containsExactly("CHECKEDIN", "CHECKEDOUT");
    }

    @Test
    void concurrentRequestsAndDirectSqlCannotDoubleBookOrExtendIntoAnotherStay() throws Exception {
        var today = LocalDate.now(HOTEL_ZONE);
        var arrival = at(today.plusDays(3), 14);
        var departure = at(today.plusDays(5), 12);
        var start = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var one = executor.submit(() -> {
                start.await();
                return call("POST", "/api/bookings", createBody(1, 1, arrival, departure), RECEPTIONIST).statusCode();
            });
            var two = executor.submit(() -> {
                start.await();
                return call("POST", "/api/bookings", createBody(1, 2, arrival, departure), RECEPTIONIST).statusCode();
            });
            start.countDown();
            assertThat(List.of(one.get(), two.get())).containsExactlyInAnyOrder(201, 409);
        }
        assertThatThrownBy(() -> stay(1, "CONFIRMED", arrival.plusHours(1), departure))
                .isInstanceOf(DataIntegrityViolationException.class).hasMessageContaining("excl_bookings_room_no_overlap");

        long current = db.queryForObject("SELECT booking_id FROM bookings", Long.class);
        create(1, 2, departure, departure.plusDays(2));
        var extension = call("POST", "/api/bookings/" + current + "/extend", """
                {"newDeparture":"%s"}
                """.formatted(departure.plusDays(1)), RECEPTIONIST);
        assertThat(extension.statusCode()).isEqualTo(409);
        assertThat(db.queryForObject("SELECT expected_departure FROM bookings WHERE booking_id = ?",
                OffsetDateTime.class, current).toInstant()).isEqualTo(departure.toInstant());
    }

    @Test
    void cancellationPreservesRefundRulesAndNeverOverwritesAnotherBookingOnCreate() throws Exception {
        var today = LocalDate.now(HOTEL_ZONE);
        long id = create(1, 1, at(today.plusDays(10), 14), at(today.plusDays(13), 12));
        var newStay = createBody(2, 2, at(today.plusDays(11), 14), at(today.plusDays(12), 12));
        var injectedId = call("POST", "/api/bookings", "{\"bookingId\":" + id + "," + newStay.substring(1), RECEPTIONIST);
        assertThat(injectedId.statusCode()).isEqualTo(201);
        assertThat(JSON.readTree(injectedId.body()).get("bookingId").asLong()).isNotEqualTo(id);
        assertThat(get("/api/reception/reservations/" + id).get("roomId").asLong()).isEqualTo(1L);

        var booking = "/api/bookings/" + id;
        db.update("""
                INSERT INTO payments (booking_id, amount, payment_method, state, processed_at)
                VALUES (?, 300, 'CASH', 'COMPLETED', now())
                """, id);
        assertThat(call("POST", booking + "/cancel", null, RECEPTIONIST).statusCode()).isEqualTo(200);
        assertThat(get("/api/reception/reservations/" + id).get("cancelledAt").isNull()).isFalse();
        var quote = get(booking + "/refund/quote");
        assertThat(quote.get("eligible").asBoolean()).isTrue();
        assertThat(quote.get("refundPercent").asInt()).isEqualTo(100);
        var refunded = call("POST", booking + "/refund", "{}", RECEPTIONIST);
        assertThat(refunded.statusCode()).isEqualTo(201);
        assertThat(JSON.readTree(refunded.body()).get("amount").asInt()).isEqualTo(300);
        assertThat(call("POST", booking + "/refund", "{}", RECEPTIONIST).statusCode()).isEqualTo(409);
        assertThat(call("GET", "/api/admin/reports?type=REFUNDS", null, ADMIN).statusCode()).isEqualTo(200);
    }

    @Test
    void securityAllowsStaffAndDeniesGuestsAnonymousAndAdministrativeWrites() throws Exception {
        var today = LocalDate.now(HOTEL_ZONE);
        for (var who : List.of(RECEPTIONIST, ADMIN)) {
            assertThat(call("GET", calendar(today, today.plusDays(7)), null, who).statusCode()).isEqualTo(200);
        }
        assertThat(get("/api/auth/me").at("/roles/0").asString()).isEqualTo("RECEPTIONIST");
        assertThat(call("GET", "/api/reception/metadata", null, null).statusCode()).isEqualTo(401);
        assertThat(call("POST", "/api/bookings/1/check-in", null, null).statusCode()).isEqualTo(401);
        assertThat(call("GET", "/api/auth/check", null, GUEST).statusCode()).isEqualTo(204);
        for (String route : List.of("/api/reception/overview", calendar(today, today.plusDays(7)),
                "/api/bookings/1", "/api/rooms/available", "/api/admin/dashboard")) {
            assertThat(call("GET", route, null, GUEST).statusCode()).as(route).isEqualTo(403);
        }
        for (String route : List.of("/api/bookings", "/api/guests", "/api/bookings/1/check-out")) {
            assertThat(call("POST", route, "{}", GUEST).statusCode()).as(route).isEqualTo(403);
        }
        for (var attempt : List.of(
                List.of("GET", "/api/admin/dashboard"), List.of("GET", "/api/admin/reports?type=BOOKINGS"),
                List.of("DELETE", "/api/admin/hotels/1"), List.of("PUT", "/api/admin/rooms/1"),
                List.of("DELETE", "/api/rooms/1"), List.of("DELETE", "/api/guests/1"),
                List.of("POST", "/api/admin/staff"), List.of("POST", "/api/archive/bookings/1"),
                List.of("POST", "/api/refunds"))) {
            assertThat(call(attempt.get(0), attempt.get(1), null, RECEPTIONIST).statusCode())
                    .as(attempt.toString()).isEqualTo(403);
        }
        assertThat(call("GET", "/api/admin/dashboard", null, ADMIN).statusCode()).isEqualTo(200);
    }

    private long stay(long room, String state, OffsetDateTime arrival, OffsetDateTime departure) {
        long nights = Math.max(1, ChronoUnit.DAYS.between(
                arrival.toLocalDate(), departure.toLocalDate()));
        return db.queryForObject("""
                INSERT INTO bookings (guest_id, room_id, state, expected_arrival, expected_departure,
                                      agreed_nightly_rate, priced_nights, agreed_total, pricing_source)
                SELECT 1, room_id, CAST(? AS booking_state_enum), ?, ?, price_per_night, ?,
                       price_per_night * ?, 'TEST_FIXTURE'
                FROM rooms WHERE room_id = ?
                RETURNING booking_id
                """, Long.class, state, arrival, departure, nights, nights, room);
    }

    private long create(long room, long guest, OffsetDateTime from, OffsetDateTime to) throws Exception {
        var result = call("POST", "/api/bookings", createBody(room, guest, from, to), RECEPTIONIST);
        assertThat(result.statusCode()).as(result.body()).isEqualTo(201);
        return JSON.readTree(result.body()).get("bookingId").asLong();
    }

    private JsonNode get(String route) throws Exception {
        var result = call("GET", route, null, RECEPTIONIST);
        assertThat(result.statusCode()).as(result.body()).isEqualTo(200);
        return JSON.readTree(result.body());
    }

    private HttpResponse<String> call(String method, String route, String body, String user) throws Exception {
        var request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + route))
                .method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body));
        if (body != null) request.header("Content-Type", "application/json");
        if (user != null) request.header("Authorization", "Basic " +
                Base64.getEncoder().encodeToString((user + ":test-only").getBytes(StandardCharsets.UTF_8)));
        return HTTP.send(request.build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
    }

    private static String createBody(long room, long guest, OffsetDateTime from, OffsetDateTime to) {
        return """
                {"guest":{"guestId":%d},"room":{"roomId":%d},"expectedArrival":"%s","expectedDeparture":"%s"}
                """.formatted(guest, room, from, to);
    }

    private static OffsetDateTime at(LocalDate date, int hour) {
        return date.atTime(hour, 0).atZone(HOTEL_ZONE).toOffsetDateTime();
    }

    private static String calendar(LocalDate from, LocalDate to) {
        return "/api/reception/calendar?from=" + from + "&to=" + to;
    }

    private static String rooms(LocalDate from, LocalDate to) {
        return "/api/reception/rooms?from=" + from + "&to=" + to;
    }

    private static List<Long> ids(JsonNode items, String pointer) {
        var ids = new ArrayList<Long>();
        items.forEach(item -> ids.add(item.at(pointer).asLong()));
        return ids;
    }

    private static JsonNode find(JsonNode items, String pointer, long id) {
        for (var item : items) if (item.at(pointer).asLong() == id) return item;
        throw new AssertionError("Missing fixture " + id + " at " + pointer);
    }
}
