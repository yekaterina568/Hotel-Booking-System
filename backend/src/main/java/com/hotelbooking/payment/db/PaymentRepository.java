package com.hotelbooking.payment.db;

import com.hotelbooking.payment.model.PaymentState;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface PaymentRepository extends JpaRepository<PaymentEntity, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from PaymentEntity p where p.paymentId = :id")
    Optional<PaymentEntity> lockById(@Param("id") Long id);

    @Query("""
            select p from PaymentEntity p
            where (:state is null or p.state = :state)
              and (:bookingId is null or p.booking.bookingId = :bookingId)
            """)
    Page<PaymentEntity> search(@Param("state") PaymentState state, @Param("bookingId") Long bookingId,
                               Pageable pageable);
}
