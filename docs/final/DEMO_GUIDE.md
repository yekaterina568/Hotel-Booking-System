# BIS final demonstration

The V1 demo uses Java 26, Docker, PostgreSQL 17, Python 3, and a browser. Run the commands from the V1 worktree at `bis-final-v1`. Use fresh terminal sessions dedicated to V1 and source only the V1 demo environment below. If you previously sourced another version's preview file, start new terminal sessions so its port and database settings stay out of this launch. The database listens on port 55426, the API on 8080, and the web interface on 3000. Use a fresh demo database when you need dates relative to a new defense day.

## Start the application

In terminal one, create a local environment file with disposable passwords. Keep the generated file outside Git.

```sh
demo_env="$(mktemp /tmp/hotel-bis-demo.XXXXXX)"
chmod 600 "$demo_env"
cat > "$demo_env" <<ENV
export POSTGRES_DB=hotel_final_demo
export POSTGRES_USER=hotel_demo
export POSTGRES_PASSWORD=$(openssl rand -hex 16)
export HOTEL_POSTGRES_PORT=55426
export HOTEL_REPORTING_ZONE=Asia/Almaty
export HOTEL_AUTH_USERNAME=bis-demo-admin
export HOTEL_AUTH_PASSWORD=A$(openssl rand -hex 12)1
export HOTEL_RECEPTIONIST_USERNAME=bis-demo-reception
export HOTEL_RECEPTIONIST_PASSWORD=R$(openssl rand -hex 12)1
export HOTEL_HOUSEKEEPING_USERNAME=bis-demo-housekeeping
export HOTEL_HOUSEKEEPING_PASSWORD=H$(openssl rand -hex 12)1
export HOTEL_DEMO_GUEST_USERNAME=bis-demo-guest
export HOTEL_DEMO_GUEST_PASSWORD=G$(openssl rand -hex 12)1
export HOTEL_DEMO_DB_CONTAINER=hotel-bis-final-demo
ENV
printf 'Environment file %s\n' "$demo_env"
. "$demo_env"

docker run -d --name "$HOTEL_DEMO_DB_CONTAINER" \
  -p "127.0.0.1:$HOTEL_POSTGRES_PORT:5432" \
  -e POSTGRES_DB -e POSTGRES_USER -e POSTGRES_PASSWORD postgres:17
until docker exec "$HOTEL_DEMO_DB_CONTAINER" pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null; do sleep 1; done

java -version
(cd backend && ./mvnw spring-boot:run)
```

In terminal two, source the file path printed in terminal one. Run the seed after Spring Boot starts. The script creates a guest account through the registration API and seeds the dedicated database with synthetic rooms, one completed stay, one arrival and published reviews.

```sh
. /tmp/hotel-bis-demo.REPLACE_WITH_PRINTED_SUFFIX
python3 docs/final/seed-demo.py
python3 -m http.server 3000 --bind 127.0.0.1 --directory frontend
```

Open [Hotel Booking System](http://127.0.0.1:3000/). The four demo logins and their password variables are listed below. Use separate browser profiles or private windows for role changes. You can also sign out between roles.

| Role | Login | Password variable | Destination |
|---|---|---|---|
| Administrator | bis-demo-admin | `HOTEL_AUTH_PASSWORD` | Administration |
| Receptionist | bis-demo-reception | `HOTEL_RECEPTIONIST_PASSWORD` | Receptionist Panel |
| Housekeeping | bis-demo-housekeeping | `HOTEL_HOUSEKEEPING_PASSWORD` | Housekeeping |
| Guest | bis-demo-guest | `HOTEL_DEMO_GUEST_PASSWORD` | Guest Account |

To reuse the same demo database, keep the generated environment file and run `docker start hotel-bis-final-demo` before restarting the application. To start a second demo while retaining data, give the second container a different name and use a free PostgreSQL port. Seed against an otherwise empty `hotel_final_demo` database.

## Live defense walkthrough

| Show | Actions | B1–B2 English |
|---|---|---|
| 1. Account and language | Switch EN → RU on the sign-in page. Start guest sign-up, switch back, and show that typed fields persist. Sign in as the linked demo guest. | “The website supports English and Russian. The language stays selected while we move between pages.” |
| 2. Availability and booking | Open the guest booking form. Select River Park Hotel, then room 501 for three available nights starting at least ten days ahead. Save and open the new booking. | “The guest can search for free rooms by hotel and dates. The new reservation is also visible to reception.” |
| 3. Calendar, search and payment | Sign in as reception. Search for Casey Demo in Guests and Reservations. Open the new booking, then record 100 as a partial cash payment on the 300 booking and complete it. | “The calendar shows the same reservation. We record a partial payment. The remaining balance is now 200.” |
| 4. Check-in and housekeeping | Open today's room 502 arrival. Show why check-in is unavailable. Sign in as housekeeping, filter the hotel and mark 502 Cleaning, then Cleaned. Return to reception and check the guest in. Check out and show Dirty. | “The room must be clean before check-in. After checkout, the room is marked dirty for housekeeping.” |
| 5. Review and moderation | In Guest Account, open the completed stay in room 501 and submit a review. Sign in as admin, find the pending review and publish it. Show the public list and rating in another session, then hide the review. | “Only a guest with a completed stay can send this review. The administrator publishes it. The rating includes published reviews.” |
| 6. CRUD, search and reports | In Admin → Hotels, search for River Park using both the exact and partial name. Create a separate test hotel, read it in the list, edit its city, and delete it. Generate a bookings report and download CSV or open print view. Attempt direct admin access from a guest session. | “The administrator can create, find, edit, and delete a hotel that has no bookings. Staff can export reports. The guest cannot open the admin area.” |
| 7. Cancel and refund | In Guest Account, inspect the cancellation preview for the future booking and cancel. Show that a refund can cover the recorded 100 according to policy. In a staff workspace, issue the permitted refund. | “The cancellation preview uses the agreed price, the hotel policy, and the completed payments. Staff can refund up to the amount already paid.” |

### Пояснения для команды

- Для регистрации на защите используйте вымышленные имя, паспорт и телефон. У готового аккаунта есть завершённое проживание для показа отзыва.
- Поиск по отелям покажите через список **Hotels**, по гостям и бронированиям через **Guests** и **Reservations**. Очистка фильтра восстанавливает список. Для демонстрации отсутствия результатов введите вымышленную строку.
- Для изменения и удаления используйте отдельный отель, созданный в ходе показа. Связанные с номерами и бронями записи защищены.
- В платёжной форме показывайте сумму и способ учёта. Для проверки тарифа измените цену комнаты 501, затем заново откройте её прежнюю бронь и продлите её по согласованному тарифу.
- Для проверки RU переключитесь на странице гостя и в админке, откройте отчёт и вызовите ошибку валидации. Сохраните открытое состояние формы при переключении.

## Backup video script

The V1 backup video is `~/Documents/Hotel Booking System BIS Demo/Hotel Booking System - BIS Final Demo.mp4`. It shows the running V1 application with synthetic records in 2:08. The recording is silent, so use the narration below for the defense.

| Time | Screen | Narration |
|---|---|---|
| 0:00–0:20 | Sign-in, EN/RU toggle, enter Guest Account | “This is our bilingual hotel booking system. Each role has its own workspace.” |
| 0:20–0:45 | Hotel and room search, create booking, show guest list | “A guest can find a room for particular dates and make a reservation.” |
| 0:45–1:10 | Reception calendar, booking detail, record and complete payment | “Reception sees the same live reservation. A partial payment reduces the amount due.” |
| 1:10–1:35 | Housekeeping state change, receptionist check-in | “A room moves from dirty to cleaning and cleaned. Reception can now accept the guest.” |
| 1:35–2:00 | Guest submits review, admin publishes, public list refreshes | “The review is linked to a completed stay. After moderation it appears in the public rating.” |
| 2:00–2:30 | Hotel search and CRUD, booking report, guest admin denial | “Administrators manage hotel records and reports. The system checks access for all roles.” |
