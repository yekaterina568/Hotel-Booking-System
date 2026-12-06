package com.hotelbooking.refund.controller;

import com.hotelbooking.booking.db.BookingEntity;
import com.hotelbooking.refund.db.RefundEntity;
import com.hotelbooking.refund.model.RefundCreateRequest;
import com.hotelbooking.refund.model.RefundDto;
import com.hotelbooking.refund.model.RefundState;
import com.hotelbooking.refund.service.RefundService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/refunds")
public class RefundController {

    private final RefundService refundService;

    public RefundController(RefundService refundService) {
        this.refundService = refundService;
    }

    @GetMapping
    public List<RefundDto> getAll() {
        return refundService.findAll();
    }

    @GetMapping("/{id}")
    public RefundDto getById(@PathVariable Long id) {
        return refundService.findById(id);
    }

    @GetMapping("/page")
    public Page<RefundDto> getPage(@RequestParam(defaultValue = "0") int page,
                                   @RequestParam(defaultValue = "20") int size,
                                   @RequestParam(required = false) RefundState state,
                                   @RequestParam(required = false) Long bookingId) {
        if (page < 0 || size < 1 || size > 100 || (bookingId != null && bookingId < 1)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Page must be non-negative, size must be between 1 and 100, and bookingId must be positive.");
        }
        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "refundId"));
        return refundService.findPage(state, bookingId, pageable);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public RefundDto create(@Valid @RequestBody RefundCreateRequest request) {
        BookingEntity booking = new BookingEntity();
        booking.setBookingId(request.booking().bookingId());
        RefundEntity refund = new RefundEntity();
        refund.setBooking(booking);
        refund.setAmount(request.amount());
        refund.setRefundReason(request.refundReason());
        refund.setState(RefundState.PENDING);
        return refundService.create(refund);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        refundService.delete(id);
    }

    @PatchMapping("/{id}/status")
    public RefundDto changeState(@PathVariable Long id, @Valid @RequestBody ChangeState request) {
        return refundService.changeState(id, request.state());
    }

    public record ChangeState(@NotNull RefundState state) {}
}
