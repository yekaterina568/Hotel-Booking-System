# Week 14 test report

Verification ran on 30 November 2026 in Asia/Almaty with Temurin Java 26.0.2.1, PostgreSQL 17.12, Node.js 22, and Playwright in Chromium 158.0.8127.88. PostgreSQL ran in a new local cluster on port 55424. The test suite and two seeded browser demos used separate databases inside that cluster. The project's working database and Docker volumes were untouched.

| Run | Passed | Skipped | Failures or errors |
| --- | ---: | ---: | ---: |
| Unmodified `origin/main` at `ed9c56c` | 120 | 1 | 0 |
| Week 14 complete backend suite | 130 | 1 | 0 |
| Week 14 Chromium checks | 8 groups | 0 | 0 |
| Week 13 Chromium regression checks | 11 groups | 0 | 0 |

The existing dirty-room check-in test in `FoundBugsTest` remains disabled. All 12 Week 13 and all 10 Week 14 PostgreSQL integration tests passed.

## PostgreSQL and HTTP

| Area | Verified result |
| --- | --- |
| Calendar dates and boundaries | Stays spanning either boundary appear. Adjacent stays share the departure and arrival boundary without overlapping. A same-day legacy stay has a visible cell. The final night's availability accounts for arrivals before checkout on the next day. |
| Calendar filters and empty results | Hotel, type, number and status combine correctly, including rooms with the same number in different hotels. Cancelled and Archived are accessible explicitly. Active stays still block conflicting cells when their bars are hidden. Empty periods return no stays and retain the filtered inventory. |
| Validation and paging | Missing, malformed, inverted and over-limit dates, unsupported states, invalid hotel IDs, invalid page numbers and long search strings return 400. Page two returns the remaining reservation and guest records. |
| Overview, movements and availability | Metrics match fixtures. Arrivals are scoped to the selected date. Overdue checked-in stays also appear in today's Departures. Occupancy, scheduled overlap and cleaning remain independent. |
| Booking operations | Guest registration, reservation creation, state-gated check-in and checkout, and extension used the shared endpoints. PostgreSQL recorded the status transitions, set the room Dirty, and deactivated its keycard. |
| Concurrency and integrity | Simultaneous HTTP create requests returned one 201 and one 409. A direct overlapping insert failed on `excl_bookings_room_no_overlap`. The adjacent insert succeeded, and an extension into that stay returned 409. A client-supplied booking ID in a create request did not overwrite the existing reservation. |
| Cancellation and refunds | Cancellation set `cancelled_at` and preserved the refund policy. A cancellation more than seven days before arrival gave a 100% quote and one refund. A second refund returned 409. |
| Role enforcement and regression | Admin and Receptionist opened the calendar. Anonymous requests received 401, and Guest staff requests received 403. A receptionist could not access Dashboard, Reports, hotel deletion, pricing updates, manual refund creation, archiving or staff administration. Existing admin Dashboard and Reports passed. |

## Browser verification

The Week 14 script verified role-aware sign-in from the existing Front Desk, all period modes, combined filters, sticky room labels, the empty state and network retry, booking details, keyboard selection, registration, creation, a competing reservation rejected in the form, and extension with a live calendar update. It also verified overview data, arrival check-in, overdue departures, checkout, room status and search. The browser ran in Europe/London while the hotel used Asia/Almaty, and the persisted reservation times matched the hotel's local check-in and checkout. The admin and guest flows, desktop layout and 390 px mobile layout passed with zero uncaught JavaScript errors.

The existing Week 13 script ran against a separate Week 13 seed with the Week 14 backend and frontend. It passed Dashboard, filters, report preview and exports, room management, guest and operator profiles, booking extensions and conflicts, refunds, checkout, cancellation and archive history, review moderation, and mobile.

## Reproduce

Create a fresh PostgreSQL 17 test environment and export its variables. The example uses port 55425 to keep the test service separate from the demo.

```sh
export POSTGRES_DB=week14_test POSTGRES_USER=week14_test
export POSTGRES_PASSWORD="$(openssl rand -hex 16)"
export HOTEL_AUTH_USERNAME=test-admin HOTEL_AUTH_PASSWORD="$(openssl rand -hex 12)"
export SPRING_DATASOURCE_URL=jdbc:postgresql://127.0.0.1:55425/week14_test
export WEEK13_TEST_JDBC_URL="$SPRING_DATASOURCE_URL"
export WEEK14_TEST_JDBC_URL="$SPRING_DATASOURCE_URL"

docker run -d --name hotel-week14-test-db -p 127.0.0.1:55425:5432 \
  -e POSTGRES_DB -e POSTGRES_USER -e POSTGRES_PASSWORD postgres:17
until docker exec hotel-week14-test-db pg_isready -U week14_test -d week14_test; do sleep 1; done
(cd backend && ./mvnw -B clean test)
```

For Chromium, launch and seed a fresh Week 14 demo from the demo guide. Export the three demo account pairs in the terminal running Playwright. Use a new evidence directory to keep the recorded evidence in the repository intact. [Demo guide](DEMO_GUIDE.md)

```sh
npm install --prefix frontend --no-save --package-lock=false playwright@1.65.0
frontend/node_modules/.bin/playwright install chromium
for script in frontend/*.js frontend/tests/*.cjs; do node --check "$script" || exit; done
WEEK14_EVIDENCE_DIR="$(mktemp -d)" node frontend/tests/week14-browser.cjs
```

Use `WEEK14_CHROME_CHANNEL=chrome` to select an installed Chrome browser. To repeat the Week 13 regression, use its separate seed and set `WEEK13_EVIDENCE_DIR` before running its existing browser script. [Week 13 demo guide](../week13/DEMO_GUIDE.md)

## Evidence

- [Backend summaries](evidence/backend-tests.txt) and [PostgreSQL constraint and checkout output](evidence/postgresql.txt)
- [Week 14 Chromium run](evidence/browser-tests.txt) and [Week 13 Chromium regression](evidence/week13-regression.txt)
- [Desktop calendar](evidence/calendar-desktop.png), [Mobile calendar](evidence/calendar-mobile.png), [Reservation details](evidence/reservation-details.png), and [Overview](evidence/overview.png)
