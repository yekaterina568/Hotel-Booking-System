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

A hotel management system for guest records, room availability and bookings, check-in/check-out, payments and refunds, housekeeping, keycards, and reviews. Role-protected reception and admin pages provide dashboards and reports.

## Run locally

Requirements: JDK 26 and Docker Compose. From the project root, copy `.env.example` to `.env`, set local passwords, and run:

```sh
cp .env.example .env
docker compose up -d
set -a
. ./.env
set +a
(cd backend && ./mvnw spring-boot:run)
```

On first startup, Liquibase creates the schema, the Grand Almaty hotel, and four demo rooms. Open the front desk at <http://localhost:3000/>, the receptionist panel at <http://localhost:3000/reception.html>, or the admin panel at <http://localhost:3000/admin.html>. Use the credentials configured in `.env` to sign in. Backend health: <http://localhost:8080/actuator/health>. `seed/rooms.csv` lists the demo rooms; the Liquibase changeset is the database seed source.

Run backend tests:

```sh
cd backend
./mvnw test
```

## Demo component status

| Component | Status |
|---|---|
| 5+ functions | Implemented: guest and booking management, availability checks, check-in/out, booking extension/cancellation, payments/refunds, housekeeping, and reviews |
| Multiple languages | Not implemented; the current interface is in English |
| Search | Implemented in front-desk queues, receptionist records, and admin records |
| Admin panel | Implemented: hotel, room, booking, and review management, dashboard, and reports |

