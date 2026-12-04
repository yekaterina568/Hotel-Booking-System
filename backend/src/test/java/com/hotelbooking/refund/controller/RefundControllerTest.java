package com.hotelbooking.refund.controller;

import com.hotelbooking.refund.model.RefundDto;
import com.hotelbooking.refund.model.RefundState;
import com.hotelbooking.refund.service.RefundService;
import com.hotelbooking.refund.db.RefundEntity;
import com.hotelbooking.booking.db.BookingEntity;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.List;

import static org.mockito.Mockito.*;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Tests the REST layer of /api/refunds. The service is mocked, no server or database is started. */
class RefundControllerTest {

    private RefundService refundService;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        refundService = mock(RefundService.class);
        mockMvc = MockMvcBuilders.standaloneSetup(new RefundController(refundService)).build();
    }

    @Test
    @DisplayName("50. GET /api/refunds returns the list of refunds as JSON")
    void getAll_returnsJsonList() throws Exception {
        when(refundService.findAll()).thenReturn(List.of(
                new RefundDto(1L, 5L, new BigDecimal("15000.00"), "Guest cancelled", null, RefundState.COMPLETED)));

        mockMvc.perform(get("/api/refunds"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].bookingId").value(5))
                .andExpect(jsonPath("$[0].refundReason").value("Guest cancelled"))
                .andExpect(jsonPath("$[0].state").value("COMPLETED"));
    }

    @Test
    @DisplayName("51. GET /api/refunds/{id} for an unknown refund returns 404")
    void getById_unknownRefund_returns404() throws Exception {
        when(refundService.findById(404L))
                .thenThrow(new ResponseStatusException(HttpStatus.NOT_FOUND, "Refund not found: 404"));

        mockMvc.perform(get("/api/refunds/404"))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("POST /api/refunds accepts a validated request DTO")
    void create_mapsRequestDtoAndDefaultsToPending() throws Exception {
        when(refundService.create(any(RefundEntity.class))).thenAnswer(invocation -> {
            RefundEntity refund = invocation.getArgument(0);
            return new RefundDto(9L, refund.getBooking().getBookingId(), refund.getAmount(),
                    refund.getRefundReason(), null, refund.getState());
        });

        mockMvc.perform(post("/api/refunds")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"booking":{"bookingId":5},"amount":25.00,"refundReason":"Adjustment"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.bookingId").value(5))
                .andExpect(jsonPath("$.state").value("PENDING"));

        var captor = org.mockito.ArgumentCaptor.forClass(RefundEntity.class);
        verify(refundService).create(captor.capture());
        BookingEntity booking = captor.getValue().getBooking();
        assertEquals(5L, booking.getBookingId().longValue());
        assertEquals(RefundState.PENDING, captor.getValue().getState());
    }

    @Test
    @DisplayName("Refund create rejects non-positive amounts")
    void create_nonPositiveAmount_returns400() throws Exception {
        mockMvc.perform(post("/api/refunds")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"booking":{"bookingId":5},"amount":0.00}
                                """))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(refundService);
    }
}
