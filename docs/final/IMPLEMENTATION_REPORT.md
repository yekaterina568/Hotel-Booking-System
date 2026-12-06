# Final product implementation report

The final branch started from `6a0e7f9a76fd04b5d1da2c6cda33ecf341fd2a90`. It keeps the Java 26 and Spring Boot 4.1.2 API, PostgreSQL 17 and Liquibase, and the static HTML/CSS/JavaScript frontend. The existing account, availability, booking and review services remain the basis of the guest workflow.

## Product behavior

- **Guest account.** A new guest can register, sign in, find available rooms, reserve, update profile data, change password, inspect their own booking history and financial information, cancel, and submit a review after checkout. The server resolves guest ownership from the authenticated account. An existing guest profile is linked to a login by staff.
- **Roles and housekeeping.** Sign-in reads the role from the API and opens the corresponding workspace. Housekeeping reads room inventory and updates cleaning status. The check-in transaction requires a clean room. Checkout marks the room dirty and deactivates keycards.
- **Agreed price.** New bookings store the nightly rate, number of priced nights and total. Extensions use that same nightly rate. Older bookings with no documented agreement retain an unknown price. An administrator can confirm a rate and record the reference used. Existing payment and refund records retain their amounts.
- **Payments.** Staff can record partial operations by card, cash or transfer. The booking balance uses completed payments. Each submission uses an operation UUID, and completion checks the remaining balance while holding the booking row lock. The remaining debt may be recorded after checkout. Cancelled and archived stays reject new payment operations.
- **Refunds.** Refund policy uses the original cancellation time. The unused amount is capped at both the policy limit from the agreed total and completed payments. Pending and completed refunds consume capacity. The same booking lock orders cancellation, payment completion and refund processing.
- **Reviews.** New guest reviews are linked to a completed stay and wait for moderation. The public view and rating use published PostgreSQL records. Public reviews expose the displayed name, rating, text and date. The review list renders guest text as text nodes.
- **Admin and reception.** Existing hotel and room CRUD, calendar, booking search, archive, report preview, CSV and printing remain available. Chart.js is served locally so the dashboard works without CDN access. Booking reports present pricing status and agreed totals.
- **Language.** The interface stores English or Russian as a browser preference and shows the same booking IDs, amounts and hotel-local stay dates in both languages. Changing languages preserves form input.

## Defects found during verification

| Symptom | Cause | Change | Evidence |
|---|---|---|---|
| Reception reservation search returned HTTP 500 with hotel and search filters and no selected status | The SQL concatenation joined a named parameter and the next predicate as `:hotelIdAND` | Put a delimiter before the search predicate | PostgreSQL and final API regression include that filter combination |
| The Week 13 migration check stopped before any scenario | A fixed change count covered a previous changelog and predated the payments migration | Assert the required changesets and existing history and database constraints | Week 13 migration tests with PostgreSQL |
| Week 14 PostgreSQL tests stopped during schema setup | The cleanup fixture omitted the payment table referencing bookings | Include all booking-dependent tables in the isolated schema cleanup | Week 14 PostgreSQL tests |
| The Week 13 browser run could not start booking after guest registration | The booking and account-linking forms both label their inputs as Guest Passport | Scope the locator to the booking form | Week 13 browser regression |
| The payment list returned HTTP 500 even after a pending payment was recorded | PostgreSQL could not infer the nullable enum parameter type in the optional JPQL filter | Compare against typed enum and booking-ID column values | Final API payment filters, paging and browser completion |
| The front desk could render guest names and refund reasons as markup | It assembled some results into HTML strings | Render guest-provided values as text nodes | Check-in and refund views plus the review text regression |
| Checkout displayed the agreed total as the amount due | The form displayed booking price without paid balance | Show the agreed total and use the financial view for the remaining balance | Finance regression verifies the balance after partial payment |
| Check-in feedback claimed RFID issuance | The alert described a side effect the action did not perform | Report the completed check-in and room only | Front-desk flag and receptionist check-in flows |
| Booking conflicts included another guest's booking ID | The overlap response disclosed the conflicting record | Return the room availability conflict with its stable code | The old browser test now checks the code and excludes the other booking ID |
| Short desktop viewports could hide lower navigation links | The front-desk sidebar could overflow its visible viewport | Let the sidebar scroll within the workspace | Browser smoke at 1280 × 720 |
| Selecting a guest while the delayed search refreshes could clear the selection | The refreshed option list reset the selected value | Preserve the selected guest when that guest still appears in results | Browser smoke with a debounced guest search and the Week 14 browser regression |

See the [test report](TEST_REPORT.md) for the observed results and the [demo guide](DEMO_GUIDE.md) for reproducible synthetic data.
