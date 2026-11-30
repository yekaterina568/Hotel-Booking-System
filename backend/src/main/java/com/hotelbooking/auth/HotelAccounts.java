package com.hotelbooking.auth;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.security.autoconfigure.SecurityProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.Pbkdf2PasswordEncoder;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;

import java.util.ArrayList;
import java.util.List;

@Configuration(proxyBeanMethods = false)
class HotelAccounts {
    @Bean
    InMemoryUserDetailsManager hotelUsers(
            SecurityProperties security,
            @Value("${hotel.auth.receptionist.username}") String receptionist,
            @Value("${hotel.auth.receptionist.password}") String receptionistPassword,
            @Value("${hotel.auth.guest.username}") String guest,
            @Value("${hotel.auth.guest.password}") String guestPassword) {
        var admin = security.getUser();
        var encoder = Pbkdf2PasswordEncoder.defaultsForSpringSecurity_v5_8();
        var accounts = new ArrayList<UserDetails>();
        String password = admin.getPassword();
        String encoded = password.matches("^\\{[^}]+}.*") ? password : encode(encoder, password);
        accounts.add(User.withUsername(admin.getName()).password(encoded)
                .roles(admin.getRoles().toArray(String[]::new)).build());

        addAccount(accounts, encoder, receptionist, receptionistPassword, "RECEPTIONIST");
        addAccount(accounts, encoder, guest, guestPassword, "GUEST");
        return new InMemoryUserDetailsManager(accounts);
    }

    private static void addAccount(List<UserDetails> accounts, Pbkdf2PasswordEncoder encoder,
                                   String username, String password, String role) {
        if (username.isEmpty() && password.isEmpty()) return;
        if (username.isBlank() || username.contains(":") || !username.equals(username.strip()) || password.isBlank()) {
            throw new IllegalArgumentException("Set a valid username and password for " + role);
        }
        if (accounts.stream().anyMatch(account -> account.getUsername().equalsIgnoreCase(username))) {
            throw new IllegalArgumentException("Account usernames must be distinct");
        }
        accounts.add(User.withUsername(username).password(encode(encoder, password)).roles(role).build());
    }

    private static String encode(Pbkdf2PasswordEncoder encoder, String password) {
        return "{pbkdf2@SpringSecurity_v5_8}" + encoder.encode(password);
    }
}
