package com.hotelbooking.auth;

import com.hotelbooking.account.db.GuestAccountRepository;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;

class HotelUserDetailsServiceTest {
    @Test
    void configuredStaffNamesAreMatchedWithoutCaseSensitivity() {
        var staff = new InMemoryUserDetailsManager(
                User.withUsername("FrontDesk").password("{noop}secret").roles("RECEPTIONIST").build());
        var users = new HotelUserDetailsService(staff, mock(GuestAccountRepository.class), List.of("FrontDesk"));

        assertTrue(users.isStaff("frontdesk"));
        assertEquals("FrontDesk", users.loadUserByUsername("FRONTDESK").getUsername());
    }
}
