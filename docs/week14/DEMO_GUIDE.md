# Week 14 demo guide

Use Java 26, Docker, and Python 3. Run commands from the repository root. The demo uses its own PostgreSQL 17 container and volume on port 55424. The backend and frontend use their regular development ports, 8080 and 3000.

## Launch the isolated demo

In terminal one, run this for a new demo database.

```sh
export POSTGRES_DB=week14_demo POSTGRES_USER=week14_demo
export POSTGRES_PASSWORD="$(openssl rand -hex 16)"
export HOTEL_AUTH_USERNAME=demo-admin HOTEL_AUTH_PASSWORD="$(openssl rand -hex 12)"
export HOTEL_RECEPTIONIST_USERNAME=demo-reception HOTEL_RECEPTIONIST_PASSWORD="$(openssl rand -hex 12)"
export HOTEL_GUEST_USERNAME=demo-guest HOTEL_GUEST_PASSWORD="$(openssl rand -hex 12)"
export HOTEL_POSTGRES_PORT=55424

docker run -d --name hotel-week14-demo-db \
  -p 127.0.0.1:55424:5432 -v hotel-week14-demo-data:/var/lib/postgresql/data \
  -e POSTGRES_DB -e POSTGRES_USER -e POSTGRES_PASSWORD postgres:17
until docker exec hotel-week14-demo-db pg_isready -U week14_demo -d week14_demo; do sleep 1; done

java -version
printf 'Admin       %s / %s\nReception   %s / %s\nGuest       %s / %s\n' \
  "$HOTEL_AUTH_USERNAME" "$HOTEL_AUTH_PASSWORD" \
  "$HOTEL_RECEPTIONIST_USERNAME" "$HOTEL_RECEPTIONIST_PASSWORD" \
  "$HOTEL_GUEST_USERNAME" "$HOTEL_GUEST_PASSWORD"
(cd backend && ./mvnw spring-boot:run)
```

Wait for Spring Boot to finish the Liquibase migration. In terminal two, seed the demo and serve the frontend.

```sh
docker exec -i hotel-week14-demo-db psql -X -U week14_demo -d week14_demo < docs/week14/demo-data.sql
python3 -m http.server 3000 --bind 127.0.0.1 --directory frontend
```

The script inserts synthetic bookings relative to the day it first runs. It accepts only a database named `week14_demo` and skips a previously seeded database. To restart the same demo, use `docker start hotel-week14-demo-db` with the original PostgreSQL password and rerun the backend and frontend commands in terminals with the demo settings.

Open the page and sign in as `demo-reception` using the password printed in terminal one. [Receptionist Panel](http://127.0.0.1:3000/reception.html)

## Demonstrate the calendar and daily operations

1. Switch between **Week**, **Two weeks**, and **Month**. Use **Today**, then scroll horizontally to show that room labels stay visible. Filter by Riverside Hotel and Double, or use **From** and **Through** to choose a custom range.
2. Open Alex Morgan's checked-in reservation. Show the room, expected dates, status, nights, and room total. Use the booking status filter to reveal Cancelled or Archived reservations. Harper Blake's cancelled reservation is eight days after the seed date.
3. Click an open cell in room 303. The hotel, room, and dates are prefilled. Select an existing synthetic guest or register a new guest. Submit, then show the new bar. Open it again and extend the stay by one night.
4. Open **Arrivals**, choose that reservation's arrival date, and check the guest in. Open **Departures**, choose the extended departure date, and check out. Show the new status in the calendar and the room's Dirty cleaning status in **Rooms**. In **Departures**, select today to see the seeded overdue departure for Noah Diaz.
5. In **Rooms**, choose different arrival and departure dates. Compare stay availability, current occupancy and cleaning status. Find the same reservation and guest using the searchable directories.
6. Sign in to Administration as `demo-admin`. Open Dashboard and generate a booking report. Use **Receptionist Panel** in the admin sidebar to open the calendar. Sign out and try `demo-guest` in the receptionist sign-in form. [Administration](http://127.0.0.1:3000/admin.html)

The timestamp, state, and database constraint can be verified in PostgreSQL.

```sh
docker exec -i hotel-week14-demo-db psql -X -U week14_demo -d week14_demo <<'SQL'
SELECT b.booking_id, h.name, r.room_number, b.state, b.expected_arrival, b.expected_departure
FROM bookings b JOIN rooms r USING (room_id) JOIN hotels h USING (hotel_id)
ORDER BY booking_id DESC LIMIT 5;

SELECT booking_id, previous_state, new_state, changed_at
FROM booking_status_history ORDER BY event_id DESC LIMIT 5;

SELECT conname FROM pg_constraint WHERE conname = 'excl_bookings_room_no_overlap';
SQL
```

## Короткое объяснение для защиты

> На четырнадцатой неделе я добавил панель администратора стойки регистрации и календарь бронирований. По вертикали показаны номера, по горизонтали — даты. Каждая бронь занимает дни от заезда до ночи перед выездом. Сотрудник может выбрать отель, тип и номер комнаты, открыть бронь или создать новую из свободной ячейки. PostgreSQL проверяет пересечение дат и запрещает двойное бронирование даже при одновременных запросах. Заселение, выселение, продление, отмена и возврат используют существующую логику системы. После выселения номер помечается для уборки, а ключ-карта деактивируется. Spring Security разрешает работу с календарём сотруднику стойки и администратору. Доступ к отчётам и изменению цен остаётся у администратора.
