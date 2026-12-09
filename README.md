# Hotel Booking System

**Lecture time:** Friday, 13:00–16:00  
**Group:** 6 — Hotel Booking System  
**Team:** 6  
**Project:** Hotel Booking System

| Student ID | GitHub username | Contribution                                                     |
|---|---|------------------------------------------------------------------|
| 24B031804 | [@zeinetula](https://github.com/zeinetula) | Housekeeping UI/API; payments, refunds, and receipts             |
| 24B032049 | [@aruzhann11](https://github.com/aruzhann11) | Front-desk dashboard, check-in, and passport validation          |
| 24B031814 | [@yekaterina568](https://github.com/yekaterina568) | Security(dto, rbac, authentication); account APIs and pagination |
| 24B031718 | [@bdaniyar](https://github.com/bdaniyar) | Reception panel, admin dashboard/reports, and hotel management   |
| 24B031882 | [@izqosha](https://github.com/izqosha) | Guest accounts, booking changes/cancellations, and refunds       |
| 24B031880 | [@IskendirMkh](https://github.com/IskendirMkh) | Week 13 test report and project documentation                    |

## What the system does

The Hotel Booking System combines a bilingual guest account with reception, housekeeping and administration workspaces. Guests can register, search availability, book a room, see their balance and stay history, cancel according to policy, and review a completed stay. Reception staff manage arrivals, departures, the reservation calendar, and internal payments. Housekeeping tracks room readiness. Administrators manage hotels, rooms and records, moderate reviews, and download reports.

Reservations store the agreed rate. Staff can record partial payments and apply refunds within the cancellation rules and completed payments. PostgreSQL enforces booking overlap constraints and preserves financial and review history.

## Run locally

Install JDK 26, Docker Compose, and a browser. The backend uses Spring Boot 4.1.2. Compose uses PostgreSQL 17. Start in a fresh terminal with ports 3000 and 8080 available. Use this worktree's own `.env`. If you sourced the V2 preview file earlier, start a new terminal session to leave behind its port, credentials, database, and CORS settings. Copy `.env.example` to `.env` if you need a local file and set your credentials before starting.

```sh
(
  set -e
  set -a
  . ./.env
  set +a
  docker compose up -d
  cd backend
  ./mvnw spring-boot:run
)
```

Liquibase creates the schema, the Grand Almaty hotel and four sample rooms. Open the [hotel website](http://localhost:3000/) to browse the catalogue or sign in. The API listens on port 8080 and the website on port 3000.

The [BIS demonstration guide](docs/final/DEMO_GUIDE.md) documents the walkthrough and backup video for V1 at `bis-final-v1`.

Use the [V1 and V2 preview guide](docs/frontend-v2/PREVIEW_GUIDE.md) to compare the tagged BIS version and V2 side by side.

## Verification

Run `./mvnw test` in `backend`. Set `WEEK13_TEST_JDBC_URL` and `WEEK14_TEST_JDBC_URL` before the command to include PostgreSQL integration tests. Point both at an isolated PostgreSQL database and set the same `POSTGRES_USER` and `POSTGRES_PASSWORD` the backend uses. The checks create their own schemas.

- [Implementation report](docs/final/IMPLEMENTATION_REPORT.md)
- [Test report](docs/final/TEST_REPORT.md)
- [Requirements checklist](docs/final/REQUIREMENTS_CHECKLIST.md)
