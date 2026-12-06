--liquibase formatted sql

--changeset developer:009-booking-pricing
-- A missing snapshot means the terms predate this change and have not been confirmed.
ALTER TABLE bookings
    ADD COLUMN agreed_nightly_rate NUMERIC(10,2),
    ADD COLUMN priced_nights INTEGER,
    ADD COLUMN agreed_total NUMERIC(12,2),
    ADD COLUMN pricing_source VARCHAR(160),
    ADD CONSTRAINT chk_agreed_booking_price CHECK (
        (agreed_nightly_rate IS NULL AND priced_nights IS NULL AND agreed_total IS NULL AND pricing_source IS NULL)
        OR (agreed_nightly_rate IS NOT NULL AND priced_nights IS NOT NULL AND agreed_total IS NOT NULL
            AND pricing_source IS NOT NULL AND agreed_nightly_rate >= 0 AND priced_nights >= 1
            AND agreed_total = agreed_nightly_rate * priced_nights));

--changeset developer:009-payment-operation-key
-- Legacy payments keep their original values and have no historical operation key.
ALTER TABLE payments ADD COLUMN idempotency_key UUID;
CREATE UNIQUE INDEX idx_payment_booking_operation ON payments(booking_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

--changeset developer:009-refund-whole-stay-amount
ALTER TABLE refunds ALTER COLUMN amount TYPE NUMERIC(12,2);
