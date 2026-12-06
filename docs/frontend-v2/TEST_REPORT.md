# Frontend V2 test report

Verification ran on 7 December 2026 with JDK 26, Spring Boot 4.1.2, PostgreSQL 17 and Chromium 158.0.8127.18. Chromium used the isolated V2 Nginx origin on port 3001 and a real PostgreSQL backend. Week 13 and Week 14 browser regressions used separate seeded databases on ports 8083 and 8084. The V1 screenshots came from the pinned V1 application build with read-only access to the equivalent synthetic fixture.

Verified V2 application commit **3310991a72f6af2b811db116e08f52fe7e53429d**. The browser and API assertions were rerun for the V2 worktree, and the V1 screenshots serve as the visual baseline.

| Check | Observed result | Evidence |
| --- | --- | --- |
| Maven verify against PostgreSQL | 178 passed, zero failures, errors or skips. Includes PostgreSQL admin, receptionist, and finance tests. Existing test fixtures retain their default V1 CORS origins. | [Backend](evidence/backend.txt) |
| V2 public availability and checkout API | Anonymous hotel and room data, exact V2 CORS, safe response fields, room and date validation, authentication, concurrent submissions returning one booking, and operation-key mismatch rejection. | [V2 API](evidence/v2-api.txt) |
| Final API | Eight groups passed for guest ownership, the four roles, agreed rates, partial payments, concurrency, cancellation and refunds, housekeeping, and review moderation. | [Final API](evidence/final-api.txt) |
| Week 13 Chromium | 11 groups passed for sign-in, charts, filtering, CSV and printable PDF, rooms, staff guest registration, reservations, check-out, cancellation, refund, archive, moderation and the 390 px view. | [Week 13](evidence/week13-browser.txt) |
| Week 14 Chromium | Eight groups passed for calendar filters and paging, booking creation and extension, booking collisions, check-in and check-out, guest and room searches, roles, and a 390 px calendar. | [Week 14](evidence/week14-browser.txt) |
| Final Chromium | Eight groups passed for EN/RU registration, public search and browser history, guest sign-in and sign-up returning to their chosen stay, safe return URLs, single-submit checkout, account details and settings, payments, housekeeping, cancellation and moderation. Zero uncaught JavaScript errors. | [Final browser](evidence/final-browser.txt) |
| Visual comparison | Desktop before/after captures use 1440×900. Mobile checks use 390×844 and short-desktop checks use 1280×720. | [Comparison assertions](evidence/v2-comparison.txt) · [Screenshots](evidence/) |

The browser regression tests use page and section links where the V1 workflows opened an inline form or modal. Staff confirmations use application dialogs and still check the resulting API-backed changes. The payment workflow records payments through staff.

Preliminary runs against a mutable build artifact and a Docker Desktop bind mount produced incomplete asset responses. The V2 launcher now copies the packaged API JAR before running it and publishes complete frontend snapshots to Nginx. The recorded browser results use those stable copies.

## Reproduce

Use the [dedicated preview](PREVIEW_GUIDE.md) and its synthetic credentials. Install Playwright and Chromium in the worktree.

~~~sh
npm --prefix frontend install --no-save --package-lock=false playwright
(cd frontend && npx playwright install chromium)
export HOTEL_V2_STATE_DIR=/tmp/hotel-booking-frontend-v2
. "$(./docs/frontend-v2/preview.sh env)"
node frontend/tests/v2-api.cjs
node frontend/tests/final-api.cjs
node frontend/tests/final-browser.cjs
node frontend/tests/v2-comparison.cjs
~~~

Use dedicated week13_demo and week14_demo databases on the isolated PostgreSQL instance for the legacy browser regressions. Start separate copies of the packaged API on ports 8083 and 8084 with the V2 frontend origins and load the respective fixtures. Set WEEK13_FRONTEND_URL or WEEK14_FRONTEND_URL to http://127.0.0.1:3001, and WEEK13_API_URL or WEEK14_API_URL to the matching API URL including /api. Set each evidence directory to an ignored test output folder. [Week 13](../week13/DEMO_GUIDE.md) · [Week 14](../week14/DEMO_GUIDE.md)

~~~sh
(
  unset HOTEL_FRONTEND_ORIGINS
  export WEEK13_TEST_JDBC_URL="jdbc:postgresql://127.0.0.1:55427/hotel_v2_test"
  export WEEK14_TEST_JDBC_URL="$WEEK13_TEST_JDBC_URL"
  (cd backend && ./mvnw -B verify)
)
~~~
