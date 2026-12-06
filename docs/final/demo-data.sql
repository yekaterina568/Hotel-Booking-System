\set ON_ERROR_STOP on
BEGIN;
SET LOCAL TIME ZONE 'Asia/Almaty';
SELECT set_config('hotel.demo.booking_guest', :'guest_id', true);

DO $$
DECLARE
    fixture_guest bigint := current_setting('hotel.demo.booking_guest')::bigint;
    demo_hotel bigint;
    today date := CURRENT_DATE;
BEGIN
    IF current_database() <> 'hotel_final_demo' THEN
        RAISE EXCEPTION 'Demo data requires a dedicated database named hotel_final_demo';
    END IF;

    PERFORM pg_advisory_xact_lock(2601207);
    IF EXISTS (SELECT 1 FROM hotels WHERE name = 'River Park Hotel (BIS Demo)') THEN
        RAISE NOTICE 'The BIS demo is already seeded. Use a fresh demo database for new relative dates.';
        RETURN;
    END IF;

    INSERT INTO hotels (name, city, address)
    VALUES ('River Park Hotel (BIS Demo)', 'Almaty', 'Demo Avenue 10')
    RETURNING hotel_id INTO demo_hotel;

    INSERT INTO rooms (hotel_id, room_number, room_type, cleaning_state, price_per_night)
    VALUES
        (demo_hotel, 501, 'DOUBLE', 'CLEANED', 100),
        (demo_hotel, 502, 'TWIN', 'DIRTY', 135),
        (demo_hotel, 503, 'SUITE', 'CLEANING', 165),
        (demo_hotel, 504, 'FAMILY', 'CLEANED', 150),
        (demo_hotel, 505, 'SINGLE', 'CLEANED', 85),
        (demo_hotel, 506, 'DOUBLE', 'CLEANED', 110);

    INSERT INTO bookings (guest_id, room_id, expected_arrival, expected_departure, state,
                          created_at, checked_out_at, agreed_nightly_rate, priced_nights, agreed_total, pricing_source)
    SELECT fixture_guest, room_id, today - 4 + time '14:00', today - 2 + time '12:00',
           'CHECKEDOUT', today - 10 + time '10:00', today - 2 + time '12:00', 100, 2, 200, 'BIS_SYNTHETIC_DEMO'
    FROM rooms WHERE hotel_id = demo_hotel AND room_number = 501;

    INSERT INTO bookings (guest_id, room_id, expected_arrival, expected_departure, state,
                          created_at, agreed_nightly_rate, priced_nights, agreed_total, pricing_source)
    SELECT fixture_guest, room_id, today + time '14:00', today + 2 + time '12:00',
           'CONFIRMED', today - 3 + time '10:00', 135, 2, 270, 'BIS_SYNTHETIC_DEMO'
    FROM rooms WHERE hotel_id = demo_hotel AND room_number = 502;

    INSERT INTO reviews (hotel_id, author_name, rating, comment, status, created_at)
    VALUES
        (demo_hotel, 'Demo Reviewer', 4, 'A quiet room near the park.', 'PUBLISHED',
         today - 3 + time '11:00'),
        (demo_hotel, 'Demo Visitor', 5, 'Friendly staff and a good breakfast.', 'PUBLISHED',
         today - 2 + time '11:00');
END $$;

COMMIT;
