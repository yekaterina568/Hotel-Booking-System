package com.hotelbooking.review.db;

import com.hotelbooking.hotel.db.HotelEntity;
import com.hotelbooking.review.model.ReviewStatus;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;

@Getter
@Setter
@Entity
@Table(name = "reviews")
public class ReviewEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "review_id")
    private Long reviewId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "hotel_id", nullable = false, updatable = false)
    private HotelEntity hotel;

    @Column(name = "author_name", nullable = false, length = 100)
    private String authorName;

    @Column(nullable = false)
    private short rating;

    @Column(nullable = false, length = 2000)
    private String comment;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private ReviewStatus status = ReviewStatus.PENDING;

    /** Guest who wrote the review in the personal account; null for reviews entered by the administrator. */
    @Column(name = "guest_id", updatable = false)
    private Long guestId;

    /** Stay the review is about; at most one review per booking. */
    @Column(name = "booking_id", updatable = false)
    private Long bookingId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now(ZoneOffset.UTC);
}
