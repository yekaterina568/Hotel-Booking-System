\set ON_ERROR_STOP on
BEGIN;

DO $$
DECLARE
    legacy_guest bigint;
    refund_stay bigint;
    paid_stay bigint;
BEGIN
    IF current_database() <> 'hotel_final_upgrade' THEN
        RAISE EXCEPTION 'Run this fixture only in the dedicated hotel_final_upgrade database';
    END IF;

    INSERT INTO guests (passport_num, first_name, last_name, phone_num)
    VALUES ('BISLEGACY01', 'Legacy', 'Fixture', '7000000502')
    RETURNING guest_id INTO legacy_guest;

    INSERT INTO bookings (guest_id, room_id, state, expected_arrival, expected_departure, cancelled_at)
    SELECT legacy_guest, room_id, 'CANCELLED', '2026-01-10 14:00+05', '2026-01-12 12:00+05',
           '2026-01-01 10:00+05'
    FROM rooms WHERE hotel_id = 1 AND room_number = 101
    RETURNING booking_id INTO refund_stay;

    INSERT INTO bookings (guest_id, room_id, state, expected_arrival, expected_departure, checked_out_at)
    SELECT legacy_guest, room_id, 'CHECKEDOUT', '2026-01-15 14:00+05', '2026-01-17 12:00+05',
           '2026-01-17 12:00+05'
    FROM rooms WHERE hotel_id = 1 AND room_number = 102
    RETURNING booking_id INTO paid_stay;

    INSERT INTO refunds (booking_id, amount, refund_reason, processed_at, state)
    VALUES (refund_stay, 17.25, 'Synthetic legacy refund without payment history', '2026-01-03 10:00+05',
            'COMPLETED');

    INSERT INTO payments (booking_id, amount, payment_method, state, processed_at)
    VALUES (paid_stay, 71.35, 'TRANSFER', 'COMPLETED', '2026-01-16 10:00+05');
END $$;

COMMIT;
