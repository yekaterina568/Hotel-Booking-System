# Final verification report

The initial branch SHA was `6a0e7f9a76fd04b5d1da2c6cda33ecf341fd2a90`. The final application SHA is `5d2498b9df001c0e52f503d20ac203d704b70db4`. The backend and API checks use the backend sources from `22a0f96290c2438cbb2e3849f5f6d7eeb20a8683`. Git confirmed that the two SHA values contain identical backend sources. Verification runs use Temurin 26.0.2.1, Spring Boot 4.1.2, PostgreSQL 17.11 and Chromium 158.0.8127.18 on macOS. PostgreSQL is bound to loopback in a separate Docker container. The Week 13 and Week 14 JUnit suites use their configured JDBC URLs and isolated schemas.

## Baseline observations

- Fresh Liquibase startup on `main` applied 15 changesets.
- The baseline Maven suite reached 161 tests. Week 13 stopped at a stale changeset count, and Week 14's ten cases stopped at a fixture that omitted the referencing payments table. One dirty-room regression was disabled on the baseline.
- Week 14 browser automation passed. The Week 13 run completed the dashboard, CSV and print checks, room management and guest validation before encountering an ambiguous booking passport locator.

## Final checks

| Check | Observed result | Evidence |
|---|---|---|
| Backend compilation and PostgreSQL suite | 178 passed, zero failures, errors or skips. Includes 12 Week 13, 10 Week 14 and 3 financial PostgreSQL cases. | [Backend log](evidence/backend.txt) |
| Week 13 and Week 14 Chromium regressions | 11 and 8 groups passed, including keyboard calendar, data persistence, reports and 390 px layout. | [Week 13](evidence/week13-browser.txt) · [Week 14](evidence/week14-browser.txt) |
| Guest, housekeeping, pricing, finance, reviews and role API | Eight groups passed, including 300 total, concurrent completion, 100 paid refund, and unrelated guest access denied. | [Final API](evidence/final-api.txt) |
| Final role/browser and 390 px checks | EN/RU in the guest/account, reception, housekeeping, admin and finance flows. Guest validation and cancellation, hotel CRUD, payment and review publication passed. No uncaught JavaScript errors. | [Final browser](evidence/final-browser.txt) |
| Fresh startup and 008-era upgrade | Fresh schema applied all 18 changesets. All 15 previous checksums, the stored cancellation date and the original refund and payment amounts were preserved. | [Fresh and upgrade](evidence/postgresql-upgrade.txt) |
| Real backup demo | 2:08 silent H.264 screen recording with synthetic data, stored outside Git. | [Recording metadata](evidence/video.txt) |
| Short desktop viewport follow-up | At 1280 × 720, sidebar navigation remains usable and a matching guest selection survives a refreshed search result. | [Targeted browser evidence](evidence/ui-follow-up.txt) |

One parallel browser run against Python's basic static server encountered an unloaded admin script. The standalone Week 13 rerun passed on the repository's nginx frontend.

Selected screenshots show an open booking in Russian, the receptionist calendar, a saved payment, housekeeping on a 390 px viewport, and the public review in a separate browser session.

- [Guest booking](evidence/guest-booking-ru.png)
- [Reception calendar](evidence/reception-calendar-ru.png)
- [Payment records](evidence/payments-en.png)
- [Housekeeping at 390 px](evidence/housekeeping-mobile-ru.png)
- [Public review](evidence/public-review-en.png)

## Reproduce

Set up a dedicated stack as described in the [demo guide](DEMO_GUIDE.md). The browser tests use Playwright and its Chromium build.

```sh
npm --prefix frontend install --no-save --package-lock=false playwright
(cd frontend && npx playwright install chromium)

export WEEK13_TEST_JDBC_URL="jdbc:postgresql://127.0.0.1:$HOTEL_POSTGRES_PORT/$POSTGRES_DB"
export WEEK14_TEST_JDBC_URL="$WEEK13_TEST_JDBC_URL"
(cd backend && ./mvnw -B test)

export HOTEL_DEMO_EVIDENCE_DIR=frontend/test-results/final
node frontend/tests/final-api.cjs
node frontend/tests/final-browser.cjs
```

The Week 13 and Week 14 browser suites expect their respective isolated seeded databases. Use the test-specific instructions and set `WEEK13_EVIDENCE_DIR` and `WEEK14_EVIDENCE_DIR` outside the tracked Week 13/14 artifacts. To run both stacks alongside the final demo, set separate backend ports with `SERVER_PORT` and pass the corresponding endpoints with `WEEK13_API_URL` and `WEEK14_API_URL`, including the `/api` suffix. [Week 13](../week13/DEMO_GUIDE.md) · [Week 14](../week14/DEMO_GUIDE.md)
