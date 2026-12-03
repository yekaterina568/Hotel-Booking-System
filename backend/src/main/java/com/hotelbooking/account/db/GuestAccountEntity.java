package com.hotelbooking.account.db;

import com.hotelbooking.guest.db.GuestEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.OffsetDateTime;

/** Login of a guest for the personal account. Staff accounts are not stored here. */
@Getter
@Setter
@Entity
@Table(name = "guest_accounts")
public class GuestAccountEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "account_id")
    private Long accountId;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "guest_id", nullable = false, updatable = false)
    private GuestEntity guest;

    /** Stored as typed at registration; lookups ignore case. */
    @Column(name = "username", nullable = false, length = 50, updatable = false)
    private String username;

    /** Password hash with the encoder prefix, e.g. {bcrypt}$2a$10$... */
    @Column(name = "password_hash", nullable = false)
    private String passwordHash;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    @Column(name = "password_changed_at", nullable = false)
    private OffsetDateTime passwordChangedAt;
}
