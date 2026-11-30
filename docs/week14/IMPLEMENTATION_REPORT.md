# Week 14 implementation report

## GitHub audit and starting point

The workspace started on a clean `main` tracking `origin/main`. After fetching, both pointed to `ed9c56c64a994d0a106e326764e1655e6edb7632`, the Week 13 PR #5 merge. The Week 14 branch starts at that commit. No main commits followed PR #5 at the time of the audit. GitHub listed PRs #2 through #6 as merged, PR #1 as closed without merge, and zero open pull requests. [Merged Week 13 work](https://github.com/yekaterina568/Hotel-Booking-System/pull/5) · [Repository pull requests](https://github.com/yekaterina568/Hotel-Booking-System/pulls)

PR #5 incorporated guest registration and validation, frontend exception handling, booking extensions, checkout, cancellation timestamps, refund policy, and PR #6's tests. Main contains a static Front Desk and an Admin Panel. The Front Desk's operator profile is local browser metadata over a shared HTTP Basic admin account. Guest records are hotel registration records. There is no server-side self-service guest account flow, reservation calendar, or housekeeping role on main. Checkout already deactivates keycards and marks rooms dirty.

The unmerged `feature/payments` branch has payments and cleaning UI. `feature/payments-v2` and `feature/payments-v3` have payment balance, ledger, receipt, and reporting work. They overlap with the legacy frontend and refund integration. The older `booking-tests` branch adds an All Bookings UI and alternate validation. Week 14 uses the merged booking, guest, refund, and room APIs and gives the calendar its own staff page to minimize conflict with those branches.

## Implementation plan from the audit

1. Establish the unmodified test baseline in PostgreSQL 17.
2. Preserve HTTP Basic and the existing admin settings, then add optional role-based accounts and restrict the receptionist to operational APIs.
3. Use bounded PostgreSQL queries for the calendar and arrivals, departures, rooms, overview, and searchable reservations and guests. Keep pricing and state changes in the existing booking and refund services.
4. Add a receptionist workspace alongside the two existing interfaces. Verify PostgreSQL date boundaries and constraints, roles, operations, and browser workflows in an isolated environment.

## Receptionist workspace

The receptionist page opens on a room-by-date timeline with hotel groups, sticky room labels and dates, and week, two-week, month, and custom views. Hotel, room type, room number, booking status, and date filters can be combined. The default status selection displays Confirmed, Checked in, and Checked out. Cancelled and Archived appear when explicitly selected. A reservation button opens the details dialog. The room and arrival date from an open cell are prefilled in the creation form, where the departure date can be extended across multiple nights. The Rooms view can pass a complete date range to the same form.

Overview shows today's outstanding confirmed arrivals, scheduled active departures, unique checked-in guests, currently occupied rooms, available rooms for tonight, rooms marked Dirty, and up to ten confirmed reservations from tomorrow onward. Tonight's availability accounts for both scheduled reservations and rooms still occupied. Arrivals and Departures include booked stays for the selected date. For today's departures, the page also includes overdue checked-in stays from earlier dates. Room results show scheduled availability, current occupancy, and cleaning as separate columns.

Reservations, Guests, and the movement lists are paginated. Reservation search accepts a guest name, booking ID, hotel name, or room number. The calendar and the registration form render database content as text. The workspace uses native dialogs and form controls, keyboard-operable booking bars and cells, and responsive page and scroll containers.

## API and database

All receptionist read APIs are under `/api/reception`. Room filters use `hotelId`, `roomType`, and `roomNumber` where applicable. `state` accepts the existing `BookingState` values.

| GET path | Result |
| --- | --- |
| `/metadata` | Reporting zone, business date, check-in and checkout times, properties, supported room types and states |
| `/calendar?from=&to=` | Inventory, blocked booking cells, and overlapping stays in a one-to-62-day window |
| `/overview` | Today's operating metrics and next reservations, optionally scoped by hotel |
| `/rooms?from=&to=` | Availability for a one-to-30-night stay, room type, occupancy and cleaning |
| `/arrivals?date=` and `/departures?date=` | Scheduled movement rows with date and optional hotel filters |
| `/reservations` and `/reservations/{id}` | Searchable filtered list and a joined booking detail |
| `/guests` | Searchable guest names and IDs |

Calendar and availability use the reporting zone, `Asia/Almaty` by default. The calendar API uses an inclusive `from` and exclusive `to`. The custom calendar form lets receptionists enter the last date they want to see. A stay covers its arrival date through the night before departure. A same-day legacy stay occupies one display cell. Creation from the calendar uses 14:00 arrival and 12:00 departure in the reporting zone. Availability uses those exact timestamps and the existing half-open overlap rule, including early arrivals on the following day. Status filters affect visible bars while active bookings still block conflicting cells.

The calendar uses one filtered room query and one bounded reservation query inside a read-only repeatable-read transaction. Reservation and guest lists query 21 records to display 20 and determine whether a next page exists. Bound JDBC parameters carry search values, dates, and identifiers. The calendar joins the current bookings table to rooms, hotels, and guests, including bookings whose state is Archived. Calendar and directory results omit guest passport and phone fields.

There are no new Liquibase changesets, columns, or indexes. The availability query uses the same range and active-state predicate as the existing PostgreSQL exclusion constraint. Booking creation and extension retain their room lock and conflict handling, and status changes retain their booking-row lock and database history trigger.

## Accounts and booking operations

Spring Security keeps HTTP Basic and the existing admin username and password configuration. Optional credentials for Receptionist and Guest are read from the environment. Roles come from the authenticated backend account via `/api/auth/me`. The existing `/api/auth/check` contract remains 204. The Front Desk redirects authenticated receptionists to their workspace, and administrators can open the workspace from Administration.

Receptionist accounts can read the operational APIs, register guests, create reservations, and use the existing check-in, checkout, extension, cancellation, and policy-controlled refund endpoints. Administrative routes, pricing writes, legacy manual refunds, destructive guest and room operations, and archiving are restricted to Admin. A Guest account can verify its identity and receives 403 on staff and administrative APIs. Requests without valid credentials receive 401.

`GuestService`, `BookingService`, and the refund policy continue to perform every write. Booking creation clears any client-supplied booking ID so it always inserts a reservation. Refund amounts still depend on the original cancellation timestamp and the existing policy. Checkout still deactivates keycards, marks the room Dirty, and records the state transition. A successful operation refreshes the active view without reloading the page.

## Limitations

- The base project uses deployment-configured HTTP Basic accounts. This change adds one optional receptionist and one optional guest credential pair per deployment. Main has no standalone guest portal, staff account administration, or housekeeping subsystem.
- The calendar displays scheduled nights. A guest who leaves early remains represented by the original scheduled dates with a Checked out status. An overdue guest remains visibly occupied in Rooms. Scheduled availability follows existing booking rules, which do not extend a stay automatically.
- The existing check-in service accepts a confirmed reservation even when the room is marked Dirty. The Rooms view displays that cleaning state, and the existing test that calls for blocking dirty-room check-in remains disabled.
- Stay totals use the existing current nightly rate calculation. Payment-ledger branches remain unmerged, so the details show a room total and the existing cancellation refund, with no payment history.
- The frontend uses the existing static frontend and shared API configuration for localhost. There is no drag-to-resize or cross-room drag-and-drop. Date changes use the reservation form and the existing extension operation.
