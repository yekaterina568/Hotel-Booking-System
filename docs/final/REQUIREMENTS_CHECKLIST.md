# BIS final requirements

The implementation is based on `6a0e7f9a76fd04b5d1da2c6cda33ecf341fd2a90`. The [test report](TEST_REPORT.md) records what ran against the completed changes.

| Requirement | Starting state | Final implementation and verification |
|---|---|---|
| At least six working functions | Staff bookings, availability, room and hotel controls, calendar, reviews and reporting already existed | Guest account and booking, availability, reception operations, housekeeping, payments/refunds, reviews and moderation, CRUD and reports. Follow the [demo guide](DEMO_GUIDE.md). |
| English and Russian | English frontend with some Russian API error messages | Shared browser language control and locale formats. Exercise each workspace, validation, errors and form preservation. |
| Search by 2–3 categories | Staff booking and guest lookup, room availability filters | Hotel directory, guest search, and reservation search with filters and paging. Exercise exact, partial, absent and cleared searches. |
| Admin CRUD and role-based access | Admin CRUD and permission rules; no housekeeping or guest workspace | Exercise hotel and room CRUD, dependency rules, review moderation and role separation through UI and HTTP. |
| Live demo and backup | Week 13/14 examples and older screenshots | Use isolated demo accounts and fresh dates. The backup timing and actual evidence are listed in the [demo guide](DEMO_GUIDE.md) and [test report](TEST_REPORT.md). |

## Acceptance scenarios

| Scenario | Verification |
|---|---|
| A. Guest | `final-api.cjs`, `final-browser.cjs` |
| B. Staff booking and calendar | Week 14 PostgreSQL and browser suites |
| C. Housekeeping and room clean check-in | Week 14 PostgreSQL, final API and final browser |
| D. Payments, idempotency and refunds | Final API, finance PostgreSQL integration and payment screen |
| E. Price agreement and extension | Final API and finance PostgreSQL integration |
| F. Reviews | Final API and separate browser sessions |
| G. Server role boundaries | Final API, Week 13/14 PostgreSQL and staff/guest browser scenarios |
| H. EN/RU and mobile | Final browser, desktop and 390 px |
| Fresh install and additive upgrade | PostgreSQL startup and old checksums, `upgrade-fixture.sql` |

Reproduce the demonstration from the [launch commands](DEMO_GUIDE.md#start-the-application).
