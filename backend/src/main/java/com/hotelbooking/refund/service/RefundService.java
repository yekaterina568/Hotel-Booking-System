package com.hotelbooking.refund.service;

import com.hotelbooking.refund.db.RefundEntity;
import com.hotelbooking.refund.db.RefundRepository;
import com.hotelbooking.refund.model.RefundDto;
import com.hotelbooking.refund.model.RefundState;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.util.List;

@Service
@Slf4j
public class RefundService {

    private final RefundRepository refundRepository;
    private final RefundPolicyService refundPolicyService;

    public RefundService(RefundRepository refundRepository, RefundPolicyService refundPolicyService) {
        this.refundRepository = refundRepository;
        this.refundPolicyService = refundPolicyService;
    }

    @Cacheable("refunds")
    public List<RefundDto> findAll() {
        return refundRepository.findAll().stream().map(RefundDto::fromEntity).toList();
    }

    @Cacheable("refunds")
    public RefundDto findById(Long id) {
        return RefundDto.fromEntity(findRefundEntityById(id));
    }

    public Page<RefundDto> findPage(RefundState state, Long bookingId, Pageable pageable) {
        return refundRepository.search(state, bookingId, pageable).map(RefundDto::fromEntity);
    }

    private RefundEntity findRefundEntityById(Long id) {
        return refundRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Refund not found: " + id));
    }

    /** Refund entered by hand. The amount must be positive and not more than the cancellation rules allow. */
    @Transactional
    @CacheEvict(value = "refunds", allEntries = true)
    public RefundDto create(RefundEntity refund) {
        if (refund.getBooking() == null || refund.getBooking().getBookingId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Укажите бронь для возврата");
        }
        if (refund.getAmount() == null || refund.getAmount().signum() <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Сумма возврата должна быть больше нуля");
        }
        refundPolicyService.validateManualRefund(refund);
        if (refund.getState() == null) {
            refund.setState(RefundState.PENDING);
        }
        if (refund.getState() == RefundState.COMPLETED && refund.getProcessedAt() == null) {
            refund.setProcessedAt(OffsetDateTime.now());
        }
        RefundDto created = RefundDto.fromEntity(refundRepository.save(refund));
        log.info("Created refund id={}", created.refundId());
        return created;
    }

    @CacheEvict(value = "refunds", allEntries = true)
    public void delete(Long id) {
        refundPolicyService.changeState(id, RefundState.FAILED);
    }

    public RefundDto changeState(Long id, RefundState state) {
        return refundPolicyService.changeState(id, state);
    }
}
