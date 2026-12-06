package com.hotelbooking.auth;

import com.hotelbooking.account.db.GuestAccountRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.security.autoconfigure.SecurityProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;

import java.util.ArrayList;
import java.util.List;

@Configuration(proxyBeanMethods = false)
class HotelAccounts {
    /**
     * Staff accounts from the configuration plus guest accounts from the database.
     * Only one UserDetailsService bean may exist, otherwise Spring Security does not pick any of them.
     */
    @Bean
    PasswordEncoder passwordEncoder() {
        return PasswordEncoderFactories.createDelegatingPasswordEncoder();
    }

    @Bean
    HotelUserDetailsService hotelUsers(
            SecurityProperties security,
            GuestAccountRepository guestAccounts,
            PasswordEncoder passwordEncoder,
            @Value("${hotel.auth.receptionist.username}") String receptionist,
            @Value("${hotel.auth.receptionist.password}") String receptionistPassword,
            @Value("${hotel.auth.housekeeping.username}") String housekeeping,
            @Value("${hotel.auth.housekeeping.password}") String housekeepingPassword,
            @Value("${hotel.auth.guest.username}") String guest,
            @Value("${hotel.auth.guest.password}") String guestPassword) {
        var admin = security.getUser();
        var accounts = new ArrayList<UserDetails>();
        String adminName = admin.getName();
        String password = admin.getPassword();
        validateAccount(adminName, password, "ADMIN");
        String encoded = encode(passwordEncoder, password);
        accounts.add(User.withUsername(adminName).password(encoded)
                .roles(admin.getRoles().toArray(String[]::new)).build());

        addAccount(accounts, passwordEncoder, receptionist, receptionistPassword, "RECEPTIONIST");
        addAccount(accounts, passwordEncoder, housekeeping, housekeepingPassword, "HOUSEKEEPING");
        addAccount(accounts, passwordEncoder, guest, guestPassword, "GUEST");
        return new HotelUserDetailsService(new InMemoryUserDetailsManager(accounts), guestAccounts,
                accounts.stream().map(UserDetails::getUsername).toList());
    }

    private static void addAccount(List<UserDetails> accounts, PasswordEncoder encoder,
                                   String username, String password, String role) {
        if (username.isEmpty() && password.isEmpty()) return;
        validateAccount(username, password, role);
        if (accounts.stream().anyMatch(account -> account.getUsername().equalsIgnoreCase(username))) {
            throw new IllegalArgumentException("Account usernames must be distinct");
        }
        accounts.add(User.withUsername(username).password(encode(encoder, password)).roles(role).build());
    }

    private static void validateAccount(String username, String password, String role) {
        if (username == null || username.isBlank() || username.contains(":")
                || !username.equals(username.strip()) || password == null || password.isBlank()) {
            throw new IllegalArgumentException("Set a valid username and password for " + role);
        }
    }

    private static String encode(PasswordEncoder encoder, String password) {
        return password.matches("^\\{[^}]+}.*") ? password : encoder.encode(password);
    }
}
