--liquibase formatted sql

--changeset developer:007-guest-accounts
-- Login of a guest for the personal account (/api/me/**).
-- Staff accounts (admin, receptionist) still come from the application configuration.
-- One guest profile has at most one login; deleting the guest removes the login too.
CREATE TABLE guest_accounts (
    account_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    guest_id BIGINT NOT NULL,
    username VARCHAR(50) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    password_changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_guest_accounts_guest UNIQUE (guest_id),
    CONSTRAINT fk_guest_accounts_guest
        FOREIGN KEY (guest_id) REFERENCES guests (guest_id) ON DELETE CASCADE,
    CONSTRAINT chk_guest_accounts_username
        CHECK (username ~ '^[A-Za-z0-9._-]{3,50}$')
);

-- Logins are case-insensitive: "Riley" and "riley" are the same account.
CREATE UNIQUE INDEX uq_guest_accounts_username ON guest_accounts (lower(username));

-- The personal account lists the bookings of one guest.
CREATE INDEX idx_bookings_guest ON bookings (guest_id, expected_arrival);

--changeset developer:007-review-authorship
-- A review written from the personal account is tied to the guest and to the stay it is about.
-- Reviews entered by the administrator keep both columns empty.
ALTER TABLE reviews ADD COLUMN guest_id BIGINT;
ALTER TABLE reviews ADD COLUMN booking_id BIGINT;

ALTER TABLE reviews ADD CONSTRAINT fk_reviews_guest
    FOREIGN KEY (guest_id) REFERENCES guests (guest_id) ON DELETE SET NULL;
ALTER TABLE reviews ADD CONSTRAINT fk_reviews_booking
    FOREIGN KEY (booking_id) REFERENCES bookings (booking_id) ON DELETE SET NULL;

-- One review per stay.
ALTER TABLE reviews ADD CONSTRAINT uq_reviews_booking UNIQUE (booking_id);

CREATE INDEX idx_reviews_guest ON reviews (guest_id);
