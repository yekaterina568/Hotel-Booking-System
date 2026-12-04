package com.hotelbooking.refund.db;

import com.hotelbooking.refund.model.RefundState;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;


public interface RefundRepository extends JpaRepository<RefundEntity, Long> {

    /** True when the booking already has a refund in one of the given states. */
    boolean existsByBooking_BookingIdAndStateIn(Long bookingId, Collection<RefundState> states);

    @Query("""
            select r from RefundEntity r
            where (:state is null or r.state = :state)
              and (:bookingId is null or r.booking.bookingId = :bookingId)
            """)
    Page<RefundEntity> search(@Param("state") RefundState state, @Param("bookingId") Long bookingId,
                              Pageable pageable);
}
