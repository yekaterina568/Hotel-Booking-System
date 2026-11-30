\set ON_ERROR_STOP on
BEGIN;
SET LOCAL TIME ZONE 'Asia/Almaty';

DO $$
DECLARE
    riverside BIGINT;
    today DATE := CURRENT_DATE;
BEGIN
    IF current_database() <> 'week14_demo' THEN
        RAISE EXCEPTION 'Run the Week 14 seed only in the dedicated week14_demo database';
    END IF;
    IF EXISTS (SELECT 1 FROM hotels WHERE name = 'Riverside Hotel (Week 14 Demo)') THEN
        RETURN;
    END IF;

    INSERT INTO hotels (name, city) VALUES ('Riverside Hotel (Week 14 Demo)', 'Almaty') RETURNING hotel_id INTO riverside;
    INSERT INTO rooms (hotel_id, room_number, room_type, cleaning_state, price_per_night) VALUES
        (riverside, 301, 'SINGLE', 'CLEANED', 115),
        (riverside, 302, 'DOUBLE', 'CLEANED', 160),
        (riverside, 303, 'TWIN', 'CLEANING', 145),
        (riverside, 304, 'SUITE', 'CLEANED', 240),
        (riverside, 305, 'DOUBLE', 'DIRTY', 155);
    INSERT INTO guests (passport_num, first_name, last_name, phone_num) VALUES
        ('W14TEST01', 'Alex', 'Morgan', '7000000001'),
        ('W14TEST02', 'Casey', 'Brown', '7000000002'),
        ('W14TEST03', 'Noah', 'Diaz', '7000000003'),
        ('W14TEST04', 'Sofia', 'Stewart', '7000000004'),
        ('W14TEST05', 'Mira', 'Chen', '7000000005'),
        ('W14TEST06', 'Jordan', 'Park', '7000000006'),
        ('W14TEST07', 'Harper', 'Blake', '7000000007'),
        ('W14TEST08', 'Avery', 'Reed', '7000000008'),
        ('W14TEST09', 'Evelyn', 'Stone', '7000000009');

    INSERT INTO bookings (room_id, guest_id, state, expected_arrival, expected_departure, cancelled_at, checked_out_at)
    SELECT r.room_id, g.guest_id, s.state::booking_state_enum,
           (today + s.arrival) + TIME '14:00', (today + s.departure) + TIME '12:00',
           CASE WHEN s.state = 'CANCELLED' THEN NOW() END,
           CASE WHEN s.state IN ('CHECKEDOUT', 'ARCHIVED') THEN NOW() - INTERVAL '1 day' END
    FROM (VALUES
        (1,         101, 'W14TEST01', 'CHECKEDIN',  -2,  2),
        (1,         102, 'W14TEST02', 'CONFIRMED',   0,  3),
        (1,         103, 'W14TEST03', 'CHECKEDIN',  -4, -1),
        (1,         201, 'W14TEST04', 'CHECKEDOUT', -2,  1),
        (riverside, 301, 'W14TEST05', 'CONFIRMED',   3,  6),
        (riverside, 302, 'W14TEST06', 'CONFIRMED',   1,  4),
        (riverside, 304, 'W14TEST07', 'CANCELLED',   8, 10),
        (riverside, 305, 'W14TEST08', 'ARCHIVED',    1,  3),
        (riverside, 305, 'W14TEST09', 'CONFIRMED',   4,  7)
    ) s(hotel_id, room_number, passport, state, arrival, departure)
    JOIN rooms r ON r.hotel_id = s.hotel_id AND r.room_number = s.room_number
    JOIN guests g ON g.passport_num = s.passport;
END $$;

COMMIT;
