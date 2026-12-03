package com.hotelbooking.account.model;

import com.hotelbooking.review.db.ReviewEntity;
import com.hotelbooking.review.model.ReviewStatus;

import java.time.OffsetDateTime;

/** A review written by the guest; status shows whether the administrator has published it. */
public record MyReview(
        Long reviewId,
        Long bookingId,
        Long hotelId,
        String hotelName,
        String authorName,
        short rating,
        String comment,
        ReviewStatus status,
        OffsetDateTime createdAt
) {
    public static MyReview fromEntity(ReviewEntity review) {
        return new MyReview(review.getReviewId(), review.getBookingId(), review.getHotel().getHotelId(),
                review.getHotel().getName(), review.getAuthorName(), review.getRating(), review.getComment(),
                review.getStatus(), review.getCreatedAt());
    }
}
