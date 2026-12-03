package com.hotelbooking.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableWebSecurity
public class SecurityConfig {
    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        return http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(Customizer.withDefaults())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(authorize -> authorize
                        .requestMatchers(HttpMethod.GET, "/api/auth/check", "/api/auth/me").authenticated()
                        // Guest self-registration for the personal account; everything under /api/me needs a guest login.
                        .requestMatchers(HttpMethod.POST, "/api/account/register").permitAll()
                        .requestMatchers("/api/me", "/api/me/**").hasRole("GUEST")
                        .requestMatchers(HttpMethod.GET, "/api/reception/**",
                                "/api/rooms", "/api/rooms/*", "/api/bookings/*",
                                "/api/bookings/*/refund/quote").hasAnyRole("ADMIN", "RECEPTIONIST")
                        .requestMatchers(HttpMethod.POST, "/api/guests", "/api/guest-accounts", "/api/bookings",
                                "/api/bookings/*/check-in", "/api/bookings/*/check-out",
                                "/api/bookings/*/extend", "/api/bookings/*/cancel",
                                "/api/bookings/*/refund").hasAnyRole("ADMIN", "RECEPTIONIST")
                        .anyRequest().hasRole("ADMIN"))
                .httpBasic(Customizer.withDefaults())
                .build();
    }
}
