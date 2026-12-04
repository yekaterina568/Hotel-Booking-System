# Hotel Booking System — Frontend Prototype

This module is a mock UI prototype for the **Hotel Booking System** project.

## Implemented features
1. **Front-Desk Dashboard (Aruzhan Tanatar):**
   - Priority guest check-in queue (rooms with `Cleaned` status).
   - Automatic check-in.
   - Passport validation module (regex check).
2. **Housekeeping Dashboard (Zeinetula Ayan):**
   - Housekeeping staff interface.
   - Switch between three room statuses: `Cleaned`, `Cleaning`, and `Dirty`.

## Run
Open `index.html` in any modern browser.

## Admin panel

Open **Administration** from the front desk or visit `http://localhost:3000/admin.html`. The panel shows statistics by hotel and date. Administrators can generate reports, edit rooms, manage hotels and reviews, and cancel or archive bookings. Instructions for starting a separate demo database are in the [Week 13 guide](../docs/week13/DEMO_GUIDE.md).

Run the application from the project root after setting the sign-in credentials and PostgreSQL parameters in `.env`.

JDK 26 is required. If multiple Java versions are installed on macOS, run `export JAVA_HOME="$(/usr/libexec/java_home -v 26 -F)"` before running Maven.

If a local PostgreSQL instance is already using port 5432, add `HOTEL_POSTGRES_PORT=55413` to `.env`. Docker and Spring Boot use this setting to connect through the same port.

```sh
set -a
. ./.env
set +a
export HOTEL_AUTH_USERNAME
export HOTEL_AUTH_PASSWORD
docker compose up -d
(cd backend && bash ./mvnw spring-boot:run)
```

The configured credentials are used to sign in to the front desk and admin panel. All API routes are protected with HTTP Basic Authentication. Admin routes require the `ADMIN` role. Liquibase applies new migrations when the backend starts.
