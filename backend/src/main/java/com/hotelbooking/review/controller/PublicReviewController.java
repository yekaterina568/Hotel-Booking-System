package com.hotelbooking.review.controller;

import com.hotelbooking.hotel.model.HotelDto;
import com.hotelbooking.hotel.service.HotelService;
import com.hotelbooking.review.db.ReviewRepository;
import com.hotelbooking.review.model.ReviewStatus;
import jakarta.validation.constraints.Positive;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.OffsetDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/public/hotels")
public class PublicReviewController {
    private final HotelService hotels;
    private final ReviewRepository reviews;

    PublicReviewController(HotelService hotels, ReviewRepository reviews) {
        this.hotels = hotels;
        this.reviews = reviews;
    }

    @GetMapping
    List<HotelDto> hotels() {
        return hotels.findAll();
    }

    @GetMapping("/{id}/reviews")
    PublishedReviews reviews(@PathVariable @Positive Long id) {
        hotels.findHotel(id);
        List<PublicReview> published = reviews
                .findByHotel_HotelIdAndStatusOrderByCreatedAtDescReviewIdDesc(id, ReviewStatus.PUBLISHED).stream()
                .map(review -> new PublicReview(review.getAuthorName(), review.getRating(), review.getComment(),
                        review.getCreatedAt()))
                .toList();
        var average = published.stream().mapToInt(PublicReview::rating).average();
        return new PublishedReviews(average.isPresent() ? average.getAsDouble() : null, published.size(), published);
    }

    record PublicReview(String author, short rating, String comment, OffsetDateTime createdAt) {}

    record PublishedReviews(Double averageRating, int totalCount, List<PublicReview> reviews) {}
}
