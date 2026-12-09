--liquibase formatted sql

--changeset developer:010-guest-booking-operations
ALTER TABLE bookings
    ADD COLUMN guest_operation_key UUID,
    ADD COLUMN guest_operation_stay VARCHAR(80);

CREATE UNIQUE INDEX idx_guest_booking_operation ON bookings (guest_id, guest_operation_key)
    WHERE guest_operation_key IS NOT NULL;
