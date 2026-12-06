package com.hotelbooking.review.db;

import com.hotelbooking.review.model.ReviewStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ReviewRepository extends JpaRepository<ReviewEntity, Long> {
    List<ReviewEntity> findByHotel_HotelIdAndStatusOrderByCreatedAtDescReviewIdDesc(Long hotelId, ReviewStatus status);
}
