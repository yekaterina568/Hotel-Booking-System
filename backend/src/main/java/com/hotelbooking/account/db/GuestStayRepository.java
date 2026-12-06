package com.hotelbooking.account.db;

import com.hotelbooking.booking.db.BookingEntity;
import com.hotelbooking.refund.db.RefundEntity;
import com.hotelbooking.review.db.ReviewEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

/**
 * Read queries of the personal account. Every query is limited to one guest, so a guest
 * can never load another guest's booking, refund or review by changing an id in the URL.
 */
public interface GuestStayRepository extends JpaRepository<BookingEntity, Long> {

    @Query("""
            select b from BookingEntity b join fetch b.room
            where b.guest.guestId = :guestId
            order by b.expectedArrival desc, b.bookingId desc
            """)
    List<BookingEntity> findAllOfGuest(@Param("guestId") Long guestId);

    @Query("""
            select b from BookingEntity b join fetch b.room
            where b.bookingId = :bookingId and b.guest.guestId = :guestId
            """)
    Optional<BookingEntity> findOwned(@Param("bookingId") Long bookingId, @Param("guestId") Long guestId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select b from BookingEntity b where b.bookingId = :bookingId and b.guest.guestId = :guestId")
    Optional<BookingEntity> lockOwned(@Param("bookingId") Long bookingId, @Param("guestId") Long guestId);

    @Query("""
            select r from RefundEntity r
            where r.booking.bookingId = :bookingId and r.booking.guest.guestId = :guestId
            order by r.refundId
            """)
    List<RefundEntity> findRefunds(@Param("bookingId") Long bookingId, @Param("guestId") Long guestId);

    @Query("""
            select case when count(k) > 0 then true else false end from KeycardEntity k
            where k.booking.bookingId = :bookingId and k.isActive = true
            """)
    boolean hasActiveKeycard(@Param("bookingId") Long bookingId);

    @Query("""
            select r from ReviewEntity r join fetch r.hotel
            where r.guestId = :guestId
            order by r.createdAt desc, r.reviewId desc
            """)
    List<ReviewEntity> findReviews(@Param("guestId") Long guestId);

    @Query("select r.bookingId from ReviewEntity r where r.guestId = :guestId and r.bookingId is not null")
    List<Long> findReviewedBookingIds(@Param("guestId") Long guestId);

    @Query("""
            select case when count(r) > 0 then true else false end from ReviewEntity r
            where r.bookingId = :bookingId
            """)
    boolean reviewExistsForBooking(@Param("bookingId") Long bookingId);
}
