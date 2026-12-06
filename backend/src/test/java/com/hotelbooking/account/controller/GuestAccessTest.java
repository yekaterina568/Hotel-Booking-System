package com.hotelbooking.account.controller;

import com.hotelbooking.account.model.GuestProfile;
import com.hotelbooking.account.model.RegisterRequest;
import com.hotelbooking.account.model.StaffAccountRequest;
import com.hotelbooking.account.service.GuestAccountService;
import com.hotelbooking.account.service.GuestStayService;
import com.hotelbooking.config.SecurityConfig;
import com.hotelbooking.payment.controller.PaymentController;
import com.hotelbooking.payment.model.PaymentCreateRequest;
import com.hotelbooking.payment.model.PaymentDto;
import com.hotelbooking.payment.model.PaymentMethod;
import com.hotelbooking.payment.model.PaymentState;
import com.hotelbooking.payment.model.PaymentStatusRequest;
import com.hotelbooking.payment.service.PaymentService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.security.autoconfigure.SecurityAutoConfiguration;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.cache.CacheManager;
import org.springframework.cache.support.NoOpCacheManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.nio.charset.StandardCharsets;
import java.util.Base64;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Who may use the personal-account API: real SecurityConfig, services mocked. */
@WebMvcTest(controllers = {MeController.class, AccountController.class, GuestLoginController.class,
        PaymentController.class})
@Import(SecurityConfig.class)
@ImportAutoConfiguration(SecurityAutoConfiguration.class)
class GuestAccessTest {
    private static final String GUEST = basic("riley", "sunny2027");
    private static final String ADMIN = basic("admin", "admin-pass1");
    private static final String RECEPTIONIST = basic("desk", "desk-pass1");

    @TestConfiguration(proxyBeanMethods = false)
    static class Users {
        @Bean
        InMemoryUserDetailsManager users() {
            return new InMemoryUserDetailsManager(
                    User.withUsername("riley").password("{noop}sunny2027").roles("GUEST").build(),
                    User.withUsername("admin").password("{noop}admin-pass1").roles("ADMIN").build(),
                    User.withUsername("desk").password("{noop}desk-pass1").roles("RECEPTIONIST").build());
        }

        @Bean
        CacheManager cacheManager() {
            return new NoOpCacheManager();
        }
    }

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private GuestAccountService accounts;

    @MockitoBean
    private GuestStayService stays;

    @MockitoBean
    private PaymentService payments;

    private static String basic(String username, String password) {
        return "Basic " + Base64.getEncoder().encodeToString(
                (username + ":" + password).getBytes(StandardCharsets.UTF_8));
    }

    @Test
    @DisplayName("118. Registration is open without a login and answers 201")
    void registerIsPublic() throws Exception {
        when(accounts.register(any(RegisterRequest.class))).thenReturn(new GuestProfile(
                "riley", 3L, "Riley", "Morgan", "7000000001", "••••001", null, null, null));

        mvc.perform(post("/api/account/register").contentType(MediaType.APPLICATION_JSON).content("""
                        {"username":"riley","password":"sunny2027","firstName":"Riley","lastName":"Morgan",
                         "passportNum":"TEST001","phoneNum":"7000000001"}
                        """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.guestId").value(3))
                .andExpect(jsonPath("$.username").value("riley"));
    }

    @Test
    @DisplayName("119. Registration without required fields answers 400 and does not reach the service")
    void registerValidation() throws Exception {
        mvc.perform(post("/api/account/register").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"riley\"}"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(accounts);
    }

    @Test
    @DisplayName("120. The personal account needs a login; admin and receptionist logins get 403")
    void meNeedsGuestRole() throws Exception {
        mvc.perform(get("/api/me/bookings")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/me/profile").header(HttpHeaders.AUTHORIZATION, ADMIN)).andExpect(status().isForbidden());
        mvc.perform(get("/api/me/summary").header(HttpHeaders.AUTHORIZATION, RECEPTIONIST)).andExpect(status().isForbidden());
        verifyNoInteractions(accounts, stays);
    }

    @Test
    @DisplayName("121. The guest is taken from the login, not from the request")
    void guestComesFromLogin() throws Exception {
        mvc.perform(get("/api/me/bookings?scope=upcoming").header(HttpHeaders.AUTHORIZATION, GUEST))
                .andExpect(status().isOk());
        mvc.perform(post("/api/me/bookings/5/cancel").header(HttpHeaders.AUTHORIZATION, GUEST))
                .andExpect(status().isOk());
        mvc.perform(put("/api/me/profile").header(HttpHeaders.AUTHORIZATION, GUEST)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"firstName\":\"Riley\",\"lastName\":\"Morgan\",\"phoneNum\":\"7000000001\"}"))
                .andExpect(status().isOk());

        verify(stays).bookings("riley", GuestStayService.Scope.UPCOMING);
        verify(stays).cancel("riley", 5L);
        verify(accounts).updateProfile(eq("riley"), any());
    }

    @Test
    @DisplayName("122. A guest login can't open staff APIs")
    void guestCannotUseStaffApis() throws Exception {
        mvc.perform(get("/api/rooms").header(HttpHeaders.AUTHORIZATION, GUEST)).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/hotels").header(HttpHeaders.AUTHORIZATION, GUEST)).andExpect(status().isForbidden());
        mvc.perform(post("/api/bookings/5/cancel").header(HttpHeaders.AUTHORIZATION, GUEST)).andExpect(status().isForbidden());
        mvc.perform(get("/api/payments").header(HttpHeaders.AUTHORIZATION, GUEST)).andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Receptionists may record and update payments, but guests may not")
    void paymentApiUsesStaffRoles() throws Exception {
        when(payments.findPage(any(), any(), any())).thenReturn(org.springframework.data.domain.Page.empty());
        when(payments.create(any(PaymentCreateRequest.class))).thenReturn(
                new PaymentDto(1L, 3L, null, PaymentMethod.CASH, PaymentState.PENDING, null, null));
        when(payments.changeState(eq(1L), any(PaymentStatusRequest.class))).thenReturn(
                new PaymentDto(1L, 3L, null, PaymentMethod.CASH, PaymentState.COMPLETED, null, null));
        String paymentBody = """
                {"bookingId":3,"amount":25.00,"method":"CASH","idempotencyKey":"11111111-1111-4111-8111-111111111111"}
                """;

        mvc.perform(get("/api/payments").header(HttpHeaders.AUTHORIZATION, RECEPTIONIST))
                .andExpect(status().isOk());
        mvc.perform(get("/api/payments").header(HttpHeaders.AUTHORIZATION, ADMIN))
                .andExpect(status().isOk());
        mvc.perform(get("/api/payments").header(HttpHeaders.AUTHORIZATION, GUEST))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/payments").header(HttpHeaders.AUTHORIZATION, RECEPTIONIST)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(paymentBody))
                .andExpect(status().isCreated());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch(
                        "/api/payments/1/status").header(HttpHeaders.AUTHORIZATION, RECEPTIONIST)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"state\":\"COMPLETED\"}"))
                .andExpect(status().isOk());
        mvc.perform(post("/api/payments").header(HttpHeaders.AUTHORIZATION, GUEST)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(paymentBody))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("126. Only staff can give a guest a login at the front desk")
    void staffCreatesGuestLogin() throws Exception {
        when(accounts.createForGuest(any(StaffAccountRequest.class))).thenReturn(new GuestProfile(
                "riley", 3L, "Riley", "Morgan", "7000000001", "••••001", null, null, null));
        String body = "{\"passportNum\":\"TEST001\",\"username\":\"riley\",\"password\":\"sunny2027\"}";

        mvc.perform(post("/api/guest-accounts").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/guest-accounts").header(HttpHeaders.AUTHORIZATION, GUEST)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/guest-accounts").header(HttpHeaders.AUTHORIZATION, RECEPTIONIST)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.username").value("riley"));
        mvc.perform(post("/api/guest-accounts").header(HttpHeaders.AUTHORIZATION, ADMIN)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated());
    }
}
