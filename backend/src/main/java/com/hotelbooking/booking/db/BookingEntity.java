package com.hotelbooking.booking.db;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import com.hotelbooking.booking.model.BookingState;
import com.hotelbooking.guest.db.GuestEntity;
import com.hotelbooking.room.db.RoomEntity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;
@Getter
@Setter
@Entity
@Table(name = "bookings")
public class BookingEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "booking_id")
    Long bookingId;

    @ManyToOne
    @JoinColumn(name = "guest_id")
    GuestEntity guest;

    @ManyToOne
    @JoinColumn(name = "room_id")
    RoomEntity room;

    @Column(name = "expected_arrival")
    OffsetDateTime expectedArrival;

    @Column(name = "expected_departure")
    OffsetDateTime expectedDeparture;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "state")
    BookingState state;

    @Column(name = "created_at")
    OffsetDateTime createdAt;

    @Column(name = "checked_out_at")
    OffsetDateTime checkedOutAt;

    /** When the booking was cancelled; the refund percentage depends on it. */
    @Column(name = "cancelled_at")
    OffsetDateTime cancelledAt;

    @Column(name = "agreed_nightly_rate", precision = 10, scale = 2)
    BigDecimal agreedNightlyRate;

    @Column(name = "priced_nights")
    Integer pricedNights;

    @Column(name = "agreed_total", precision = 12, scale = 2)
    BigDecimal agreedTotal;

    @Column(name = "pricing_source", length = 160)
    String pricingSource;

    @Column(name = "guest_operation_key", updatable = false)
    UUID guestOperationKey;

    @Column(name = "guest_operation_stay", length = 80, updatable = false)
    String guestOperationStay;
}
