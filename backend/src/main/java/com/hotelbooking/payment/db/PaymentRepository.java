package com.hotelbooking.payment.db;

import com.hotelbooking.payment.model.PaymentState;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PaymentRepository extends JpaRepository<PaymentEntity, Long> {
    @Query("select p.booking.bookingId from PaymentEntity p where p.paymentId = :id")
    Optional<Long> findBookingIdByPaymentId(@Param("id") Long id);

    Optional<PaymentEntity> findByBooking_BookingIdAndIdempotencyKey(Long bookingId, UUID idempotencyKey);

    List<PaymentEntity> findByBooking_BookingIdOrderByPaymentId(Long bookingId);

    @Query("select sum(p.amount) from PaymentEntity p where p.booking.bookingId = :bookingId and p.state = :state")
    BigDecimal totalByState(@Param("bookingId") Long bookingId, @Param("state") PaymentState state);

    @Query("""
            select p from PaymentEntity p
            where p.state = coalesce(:state, p.state)
              and p.booking.bookingId = coalesce(:bookingId, p.booking.bookingId)
            """)
    Page<PaymentEntity> search(@Param("state") PaymentState state, @Param("bookingId") Long bookingId,
                               Pageable pageable);
}
