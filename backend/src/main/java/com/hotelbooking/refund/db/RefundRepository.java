package com.hotelbooking.refund.db;

import com.hotelbooking.refund.model.RefundState;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Optional;


public interface RefundRepository extends JpaRepository<RefundEntity, Long> {

    List<RefundEntity> findByBooking_BookingIdOrderByRefundId(Long bookingId);

    @Query("select r.booking.bookingId from RefundEntity r where r.refundId = :id")
    Optional<Long> findBookingIdByRefundId(@Param("id") Long id);

    @Query("select sum(r.amount) from RefundEntity r where r.booking.bookingId = :bookingId and r.state in :states")
    BigDecimal totalByStates(@Param("bookingId") Long bookingId, @Param("states") Collection<RefundState> states);

    @Query("""
            select r from RefundEntity r
            where r.state = coalesce(:state, r.state)
              and r.booking.bookingId = coalesce(:bookingId, r.booking.bookingId)
            """)
    Page<RefundEntity> search(@Param("state") RefundState state, @Param("bookingId") Long bookingId,
                              Pageable pageable);
}
