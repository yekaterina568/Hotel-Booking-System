--liquibase formatted sql

--changeset developer:008-payments
CREATE TYPE payment_method_enum AS ENUM ('CARD', 'CASH', 'TRANSFER');
CREATE TYPE payment_state_enum AS ENUM ('PENDING', 'COMPLETED', 'FAILED');

CREATE TABLE payments (
    payment_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    booking_id BIGINT NOT NULL REFERENCES bookings(booking_id) ON DELETE RESTRICT,
    amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
    payment_method payment_method_enum NOT NULL,
    state payment_state_enum NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMPTZ
);

CREATE INDEX idx_payments_booking_state ON payments(booking_id, state);
