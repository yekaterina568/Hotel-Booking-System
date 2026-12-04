# Double Booking Prevention, Booking Extensions, and Refunds

## 1. Double booking prevention

A room cannot be booked by two guests for overlapping dates. This is enforced in two layers:

1. **Application-level room lock.** `BookingService.create` and `extend` first lock the room row
   (`SELECT … FOR UPDATE`, via `BookingRepository.lockRoom`) and then check for overlaps.
   Concurrent requests for the same room are serialized, so the second request sees the first booking and returns `409`.
2. **Database constraint** (migration `006`): `EXCLUDE USING gist` on `room_id` and the
   `[expected_arrival, expected_departure)` period for bookings in `CONFIRMED` and `CHECKEDIN` states.
   Even if the application check is bypassed, PostgreSQL will reject overlapping bookings.
   `DatabaseConflictErrors` maps this error to `409 "Room is already booked for these dates"` instead of `500`.

The periods are half-open: a checkout at 12:00 and another guest's check-in at 12:00 on the same day do not overlap.

Before creating the constraint, migration `006` cancels (`CANCELLED`) later bookings that overlap in existing data; otherwise, the constraint could not be created.

## 2. Booking extensions

`POST /api/bookings/{id}/extend`, body: `{"newDeparture": "2026-12-05T12:00:00+05:00"}`

| Condition | Response |
|---|---|
| No new date provided | 400 |
| Booking is not `CONFIRMED` or `CHECKEDIN` | 409 |
| New date is not later than the current date or is in the past | 400 |
| Stay exceeds 30 nights (`MAX_STAY_NIGHTS`) | 400 |
| Room is unavailable for the added nights | 409 + the unavailable date and the latest available extension date |
| Valid request | 200 + booking with updated `nights` and `totalPrice` |

The 30-night limit also applies when creating a booking.

In the frontend: **New Booking → Manage a Booking** (view, extend, or cancel a booking).

## 3. Refunds under the cancellation policy

Booking cost = nights × the room's `price_per_night`. The refund percentage depends on how long before check-in the booking is cancelled (the cancellation time is stored in the new `bookings.cancelled_at` column):

| Time before check-in | Refund |
|---|---|
| 7 days or more | 100% |
| 3 to 7 days | 50% |
| Less than 3 days or after check-in | 0% |

Policy (`RefundPolicy`):
- Refunds are available only for **cancelled** bookings.
- Only **one** refund is allowed per booking (a refund with `FAILED` status can be retried).
- The server calculates the amount.

API:
- `GET /api/bookings/{id}/refund/quote` — returns the estimated refund and reason (does not save anything; for an active booking, shows the refund amount if cancelled now).
- `POST /api/bookings/{id}/refund`, optional body: `{"reason": "…"}` — issues a refund (`COMPLETED`).
- `POST /api/refunds` (manual entry) also validates that the amount is greater than 0 (BUG-2 fix), the booking is cancelled, no refund exists, and the amount does not exceed the policy limit.

In the frontend: **Billing & Refunds** — **Calculate** shows the estimate, and **Issue Refund** processes the refund.

## 4. Tests

Tests 69–94 were added: `BookingExtendAndOverlapTest`, `RefundPolicyTest`, `RefundPolicyServiceTest`,
and `ExtendAndRefundEndpointsTest`. Test 68 (BUG-2) was re-enabled.

```
cd backend
./mvnw test -Djava.version=21
```
