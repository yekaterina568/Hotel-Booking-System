package com.hotelbooking.reception;

import com.hotelbooking.booking.model.BookingState;
import com.hotelbooking.booking.service.BookingService;
import com.hotelbooking.room.model.CleaningState;
import com.hotelbooking.room.model.RoomType;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

import static com.hotelbooking.reception.ReceptionData.*;
import static com.hotelbooking.booking.service.StaySchedule.CHECK_IN;
import static com.hotelbooking.booking.service.StaySchedule.CHECK_OUT;

@Service
class ReceptionService {
    private static final int MAX_CALENDAR_DAYS = 62;
    private static final Set<BookingState> DEFAULT_CALENDAR_STATES =
            Set.of(BookingState.CONFIRMED, BookingState.CHECKEDIN, BookingState.CHECKEDOUT);

    private final ReceptionRepository repository;
    private final ZoneId zone;

    ReceptionService(ReceptionRepository repository, @Value("${hotel.reporting-zone}") String zone) {
        this.repository = repository;
        this.zone = ZoneId.of(zone);
    }

    Metadata metadata() {
        return new Metadata(zone.getId(), LocalDate.now(zone), CHECK_IN, CHECK_OUT,
                MAX_CALENDAR_DAYS, BookingService.MAX_STAY_NIGHTS, repository.hotels(),
                RoomType.values(), BookingState.values());
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Calendar calendar(LocalDate from, LocalDate to, RoomFilter filter, BookingState state) {
        validateRange(from, to, MAX_CALENDAR_DAYS);
        var rooms = repository.rooms(filter, null, null);
        if (rooms.isEmpty()) return new Calendar(from, to, LocalDate.now(zone), List.of(), List.of());

        var visibleStates = state == null ? DEFAULT_CALENDAR_STATES : Set.of(state);
        var unavailableDates = new HashMap<Long, Set<LocalDate>>();
        var stays = new ArrayList<CalendarStay>();
        // The last displayed night's availability runs until standard check-out on the following day.
        var reservations = repository.calendar(filter, at(from, LocalTime.MIDNIGHT), at(to, CHECK_OUT), state);
        var slots = from.datesUntil(to).map(date ->
                new Night(date, at(date, CHECK_IN), at(date.plusDays(1), CHECK_OUT))).toList();

        for (var reservation : reservations) {
            if (BookingService.ACTIVE_STATES.contains(reservation.state())) {
                Set<LocalDate> busy = unavailableDates.computeIfAbsent(reservation.roomId(), id -> new LinkedHashSet<>());
                for (var slot : slots) {
                    if (reservation.expectedArrival().isBefore(slot.departure())
                            && reservation.expectedDeparture().isAfter(slot.arrival())) {
                        busy.add(slot.date());
                    }
                }
            }
            if (visibleStates.contains(reservation.state())) {
                LocalDate arrival = day(reservation.expectedArrival());
                LocalDate departure = day(reservation.expectedDeparture());
                LocalDate end = departure.equals(arrival) ? arrival.plusDays(1) : departure;
                if (arrival.isBefore(to) && end.isAfter(from)) {
                    stays.add(new CalendarStay(reservation, arrival, end));
                }
            }
        }
        var calendarRooms = rooms.stream().map(room ->
                new CalendarRoom(room, unavailableDates.getOrDefault(room.roomId(), Set.of()))).toList();
        return new Calendar(from, to, LocalDate.now(zone), calendarRooms, stays);
    }

    List<Room> rooms(LocalDate from, LocalDate to, RoomFilter filter) {
        validateRange(from, to, BookingService.MAX_STAY_NIGHTS);
        return repository.rooms(filter, at(from, CHECK_IN), at(to, CHECK_OUT));
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Overview overview(RoomFilter filter) {
        var today = LocalDate.now(zone);
        var tomorrow = today.plusDays(1);
        var endOfDay = at(tomorrow, LocalTime.MIDNIGHT);
        var counts = repository.counts(filter, at(today, LocalTime.MIDNIGHT), endOfDay);
        var rooms = rooms(today, tomorrow, filter);
        return new Overview(today, counts.arrivals(), counts.departures(), counts.checkedInGuests(),
                rooms.stream().filter(room -> room.availableForStay() && !room.occupied()).count(),
                rooms.stream().filter(Room::occupied).count(),
                rooms.stream().filter(room -> room.cleaningState() == CleaningState.DIRTY).count(),
                repository.upcoming(filter, endOfDay));
    }

    Page<Movement> movements(LocalDate date, RoomFilter filter, boolean arrivals, int page) {
        validateDate(date);
        if (date.equals(LocalDate.of(9999, 12, 31))) throw badRequest("Select an earlier date.");
        validatePage(page);
        boolean today = date.equals(LocalDate.now(zone));
        var now = OffsetDateTime.now(zone);
        return repository.movements(filter, at(date, LocalTime.MIDNIGHT), at(date.plusDays(1), LocalTime.MIDNIGHT),
                arrivals, !arrivals && today, page).map(reservation ->
                new Movement(reservation, !arrivals && reservation.state() == BookingState.CHECKEDIN
                        && reservation.expectedDeparture().isBefore(now)));
    }

    Page<Reservation> search(RoomFilter filter, BookingState state, String search, int page) {
        validatePage(page);
        return repository.search(filter, state, searchTerm(search), page);
    }

    Reservation detail(long id) {
        Reservation booking = repository.detail(id);
        if (booking == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found: " + id);
        return booking;
    }

    Page<Guest> guests(String search, int page) {
        validatePage(page);
        return repository.guests(searchTerm(search), page);
    }

    private OffsetDateTime at(LocalDate day, LocalTime time) {
        return day.atTime(time).atZone(zone).toOffsetDateTime();
    }

    private LocalDate day(OffsetDateTime timestamp) {
        return timestamp.atZoneSameInstant(zone).toLocalDate();
    }

    private static void validateRange(LocalDate from, LocalDate to, long maxDays) {
        validateDate(from);
        validateDate(to);
        long days = ChronoUnit.DAYS.between(from, to);
        if (days < 1 || days > maxDays) {
            throw badRequest("Choose a date range of 1 to " + maxDays + " days with an end after the start.");
        }
    }

    private static void validateDate(LocalDate date) {
        if (date.getYear() < 1 || date.getYear() > 9999) throw badRequest("Select a year between 1 and 9999.");
    }

    private static void validatePage(int page) {
        if (page < 1 || page > 10_000) throw badRequest("Page must be between 1 and 10000.");
    }

    private static String searchTerm(String search) {
        var term = search.strip();
        if (term.length() > 100) throw badRequest("Use 100 characters or fewer for search.");
        return term;
    }

    private static ResponseStatusException badRequest(String detail) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, detail);
    }

    private record Night(LocalDate date, OffsetDateTime arrival, OffsetDateTime departure) {}
}
