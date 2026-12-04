package com.hotelbooking.auth;

import com.hotelbooking.account.db.GuestAccountRepository;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;

import java.util.Collection;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * The single login source of the API.
 * Staff (ADMIN, RECEPTIONIST and the optional configured GUEST) come from the application configuration,
 * guests who registered in the personal account come from the guest_accounts table and get the GUEST role.
 * A staff name always wins, and registration refuses staff names, so the two lists never overlap.
 */
public class HotelUserDetailsService implements UserDetailsService {
    public static final String GUEST_ROLE = "GUEST";

    private final InMemoryUserDetailsManager staff;
    private final GuestAccountRepository guestAccounts;
    private final Map<String, String> staffUsernames;

    public HotelUserDetailsService(InMemoryUserDetailsManager staff, GuestAccountRepository guestAccounts,
                                   Collection<String> staffUsernames) {
        this.staff = staff;
        this.guestAccounts = guestAccounts;
        this.staffUsernames = staffUsernames.stream()
                .collect(Collectors.toUnmodifiableMap(HotelUserDetailsService::normalize, Function.identity()));
    }

    /** True when the name belongs to a configured account (case is ignored). */
    public boolean isStaff(String username) {
        return username != null && staffUsernames.containsKey(normalize(username));
    }

    @Override
    public UserDetails loadUserByUsername(String username) {
        String staffUsername = staffUsernames.get(normalize(username));
        if (staffUsername != null) {
            return staff.loadUserByUsername(staffUsername);
        }
        return guestAccounts.findByUsernameIgnoreCase(username)
                .map(account -> User.withUsername(account.getUsername())
                        .password(account.getPasswordHash())
                        .roles(GUEST_ROLE)
                        .build())
                .orElseThrow(() -> new UsernameNotFoundException("Unknown user"));
    }

    private static String normalize(String username) {
        return username.toLowerCase(Locale.ROOT);
    }
}
