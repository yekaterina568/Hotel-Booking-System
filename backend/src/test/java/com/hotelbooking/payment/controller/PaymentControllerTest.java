package com.hotelbooking.payment.controller;

import com.hotelbooking.payment.model.PaymentDto;
import com.hotelbooking.payment.model.PaymentState;
import com.hotelbooking.payment.service.PaymentService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class PaymentControllerTest {
    private PaymentService paymentService;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        paymentService = mock(PaymentService.class);
        mockMvc = MockMvcBuilders.standaloneSetup(new PaymentController(paymentService)).build();
    }

    @Test
    void getPageReturnsFilteredPage() throws Exception {
        var pageable = PageRequest.of(0, 10, Sort.by(Sort.Direction.DESC, "paymentId"));
        var payment = new PaymentDto(7L, 3L, null, null, PaymentState.PENDING, null, null);
        when(paymentService.findPage(eq(PaymentState.PENDING), eq(3L), any()))
                .thenReturn(new PageImpl<>(List.of(payment), pageable, 1));

        mockMvc.perform(get("/api/payments")
                        .param("state", "PENDING")
                        .param("bookingId", "3")
                        .param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].paymentId").value(7))
                .andExpect(jsonPath("$.totalElements").value(1));

        verify(paymentService).findPage(eq(PaymentState.PENDING), eq(3L), any());
    }

    @Test
    void getPageRejectsOversizedPage() throws Exception {
        mockMvc.perform(get("/api/payments").param("size", "101"))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(paymentService);
    }
}
