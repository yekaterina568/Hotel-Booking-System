package com.hotelbooking.account.service;

import com.hotelbooking.account.db.GuestAccountEntity;
import com.hotelbooking.account.db.GuestAccountRepository;
import com.hotelbooking.account.model.ChangePasswordRequest;
import com.hotelbooking.account.model.GuestProfile;
import com.hotelbooking.account.model.RegisterRequest;
import com.hotelbooking.account.model.StaffAccountRequest;
import com.hotelbooking.auth.HotelUserDetailsService;
import com.hotelbooking.guest.db.GuestEntity;
import com.hotelbooking.guest.db.GuestRepository;
import com.hotelbooking.guest.model.GuestDto;
import com.hotelbooking.guest.service.GuestService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Guest logins: registration, linking to an existing guest, password rules. Repositories are mocked. */
class GuestAccountServiceTest {

    private static final PasswordEncoder PASSWORDS = PasswordEncoderFactories.createDelegatingPasswordEncoder();

    private GuestAccountRepository accounts;
    private GuestRepository guests;
    private GuestService guestService;
    private HotelUserDetailsService users;
    private GuestAccountService service;

    @BeforeEach
    void setUp() {
        accounts = mock(GuestAccountRepository.class);
        guests = mock(GuestRepository.class);
        guestService = mock(GuestService.class);
        users = mock(HotelUserDetailsService.class);
        service = new GuestAccountService(accounts, guests, guestService, users, PASSWORDS);
        when(accounts.saveAndFlush(any(GuestAccountEntity.class))).thenAnswer(inv -> {
            GuestAccountEntity account = inv.getArgument(0);
            account.setAccountId(1L);
            return account;
        });
    }

    private static RegisterRequest request(String username, String password, String passport, String phone) {
        return new RegisterRequest(username, password, "Riley", "Morgan", passport, phone);
    }

    private static GuestEntity knownGuest() {
        GuestEntity guest = new GuestEntity();
        guest.setGuestId(3L);
        guest.setFirstName("Riley");
        guest.setLastName("Morgan");
        guest.setPassportNum("TEST001");
        guest.setPhoneNum("7000000001");
        guest.setCreatedAt(OffsetDateTime.parse("2026-01-10T10:00:00+05:00"));
        return guest;
    }

    private static GuestAccountEntity account(GuestEntity guest, String password) {
        GuestAccountEntity account = new GuestAccountEntity();
        account.setAccountId(1L);
        account.setGuest(guest);
        account.setUsername("riley");
        account.setPasswordHash(PASSWORDS.encode(password));
        account.setCreatedAt(OffsetDateTime.now());
        account.setPasswordChangedAt(OffsetDateTime.now());
        return account;
    }

    @Test
    @DisplayName("104. Registration with a new passport creates the guest and stores only a password hash")
    void register_newGuest() {
        when(guests.findByPassportNum("N1234567")).thenReturn(Optional.empty());
        when(guestService.create(any(GuestEntity.class))).thenAnswer(inv -> {
            GuestEntity guest = inv.getArgument(0);
            guest.setGuestId(7L);
            guest.setPassportNum("N1234567");
            return GuestDto.fromEntity(guest);
        });

        GuestProfile profile = service.register(request(" riley.m ", "sunny2027", " n1234567 ", "+7 700 123 45 67"));

        ArgumentCaptor<GuestAccountEntity> saved = ArgumentCaptor.forClass(GuestAccountEntity.class);
        verify(accounts).saveAndFlush(saved.capture());
        assertEquals("riley.m", saved.getValue().getUsername());
        assertNotEquals("sunny2027", saved.getValue().getPasswordHash());
        assertTrue(saved.getValue().getPasswordHash().startsWith("{bcrypt}"));
        assertTrue(PASSWORDS.matches("sunny2027", saved.getValue().getPasswordHash()));
        assertEquals(7L, profile.guestId());
        assertEquals("•••••567", profile.passportMasked());
    }

    @Test
    @DisplayName("105. A guest known to the front desk registers with the same passport and phone and gets the old profile")
    void register_linksExistingGuest() {
        GuestEntity known = knownGuest();
        when(guests.findByPassportNum("TEST001")).thenReturn(Optional.of(known));
        when(accounts.existsByGuest_GuestId(3L)).thenReturn(false);

        GuestProfile profile = service.register(request("riley", "sunny2027", "test001", "700-000-0001"));

        verify(guestService, never()).create(any());
        ArgumentCaptor<GuestAccountEntity> saved = ArgumentCaptor.forClass(GuestAccountEntity.class);
        verify(accounts).saveAndFlush(saved.capture());
        assertSame(known, saved.getValue().getGuest());
        assertEquals(3L, profile.guestId());
    }

    @Test
    @DisplayName("106. A known passport with a different phone is refused: a passport number alone can't take over a profile")
    void register_knownPassportWrongPhone() {
        when(guests.findByPassportNum("TEST001")).thenReturn(Optional.of(knownGuest()));

        ResponseStatusException e = assertThrows(ResponseStatusException.class,
                () -> service.register(request("riley", "sunny2027", "TEST001", "+77779998877")));

        assertEquals(HttpStatus.CONFLICT, e.getStatusCode());
        verify(accounts, never()).saveAndFlush(any());
    }

    @Test
    @DisplayName("107. A passport that already has a personal account can't get a second login")
    void register_secondAccountForSameGuest() {
        when(guests.findByPassportNum("TEST001")).thenReturn(Optional.of(knownGuest()));
        when(accounts.existsByGuest_GuestId(3L)).thenReturn(true);

        ResponseStatusException e = assertThrows(ResponseStatusException.class,
                () -> service.register(request("riley2", "sunny2027", "TEST001", "7000000001")));

        assertEquals(HttpStatus.CONFLICT, e.getStatusCode());
        verify(accounts, never()).saveAndFlush(any());
    }

    @Test
    @DisplayName("108. Staff names and taken guest logins are refused (case is ignored)")
    void register_usernameTaken() {
        when(users.isStaff("Admin")).thenReturn(true);
        when(accounts.existsByUsernameIgnoreCase("RILEY")).thenReturn(true);

        assertEquals(HttpStatus.CONFLICT, assertThrows(ResponseStatusException.class,
                () -> service.register(request("Admin", "sunny2027", "N1234567", "7000000009"))).getStatusCode());
        assertEquals(HttpStatus.CONFLICT, assertThrows(ResponseStatusException.class,
                () -> service.register(request("RILEY", "sunny2027", "N1234567", "7000000009"))).getStatusCode());
        verify(accounts, never()).saveAndFlush(any());
    }

    @Test
    @DisplayName("109. Login and password rules: login format, 8+ characters, a letter and a digit, no login inside")
    void register_validation() {
        for (String[] bad : new String[][]{
                {"ri", "sunny2027"},           // login too short
                {"riley morgan", "sunny2027"}, // space in the login
                {"riley", "sun27"},            // password too short
                {"riley", "sunnyday"},         // no digit
                {"riley", "12345678"},         // no letter
                {"riley", "Riley2027"}}) {     // contains the login
            ResponseStatusException e = assertThrows(ResponseStatusException.class,
                    () -> service.register(request(bad[0], bad[1], "N1234567", "7000000009")),
                    bad[0] + " / " + bad[1]);
            assertEquals(HttpStatus.BAD_REQUEST, e.getStatusCode(), bad[0] + " / " + bad[1]);
        }
        verify(accounts, never()).saveAndFlush(any());
    }

    @Test
    @DisplayName("110. Password change needs the current password and stores a new hash")
    void changePassword() {
        GuestAccountEntity account = account(knownGuest(), "sunny2027");
        String oldHash = account.getPasswordHash();
        when(accounts.findByUsernameIgnoreCase("riley")).thenReturn(Optional.of(account));

        ResponseStatusException wrong = assertThrows(ResponseStatusException.class,
                () -> service.changePassword("riley", new ChangePasswordRequest("guess1234", "rainy2028")));
        assertEquals(HttpStatus.BAD_REQUEST, wrong.getStatusCode());
        assertEquals(oldHash, account.getPasswordHash());

        service.changePassword("riley", new ChangePasswordRequest("sunny2027", "rainy2028"));
        assertTrue(PASSWORDS.matches("rainy2028", account.getPasswordHash()));
        verify(accounts).save(account);
    }

    @Test
    @DisplayName("111. A GUEST login from the configuration has no guest profile and gets 403 in the personal account")
    void currentAccount_configuredGuestWithoutProfile() {
        when(accounts.findByUsernameIgnoreCase("demo-guest")).thenReturn(Optional.empty());

        ResponseStatusException e = assertThrows(ResponseStatusException.class, () -> service.profile("demo-guest"));

        assertEquals(HttpStatus.FORBIDDEN, e.getStatusCode());
    }

    @Test
    @DisplayName("123. Front desk gives a registered guest a login without the phone check")
    void createForGuest_linksByPassport() {
        GuestEntity known = knownGuest();
        when(guests.findByPassportNum("TEST001")).thenReturn(Optional.of(known));

        GuestProfile profile = service.createForGuest(new StaffAccountRequest(" test001 ", "riley", "sunny2027"));

        ArgumentCaptor<GuestAccountEntity> saved = ArgumentCaptor.forClass(GuestAccountEntity.class);
        verify(accounts).saveAndFlush(saved.capture());
        assertSame(known, saved.getValue().getGuest());
        assertTrue(PASSWORDS.matches("sunny2027", saved.getValue().getPasswordHash()));
        assertEquals(3L, profile.guestId());
    }

    @Test
    @DisplayName("124. Front desk login: unknown passport answers 404, a guest with a login answers 409")
    void createForGuest_unknownOrExisting() {
        when(guests.findByPassportNum("NOBODY01")).thenReturn(Optional.empty());
        when(guests.findByPassportNum("TEST001")).thenReturn(Optional.of(knownGuest()));
        when(accounts.existsByGuest_GuestId(3L)).thenReturn(true);

        assertEquals(HttpStatus.NOT_FOUND, assertThrows(ResponseStatusException.class,
                () -> service.createForGuest(new StaffAccountRequest("NOBODY01", "riley", "sunny2027"))).getStatusCode());
        assertEquals(HttpStatus.CONFLICT, assertThrows(ResponseStatusException.class,
                () -> service.createForGuest(new StaffAccountRequest("TEST001", "riley", "sunny2027"))).getStatusCode());
        verify(accounts, never()).saveAndFlush(any());
    }

    @Test
    @DisplayName("125. Front desk login follows the same login and password rules")
    void createForGuest_rules() {
        when(users.isStaff("admin")).thenReturn(true);

        assertEquals(HttpStatus.CONFLICT, assertThrows(ResponseStatusException.class,
                () -> service.createForGuest(new StaffAccountRequest("TEST001", "admin", "sunny2027"))).getStatusCode());
        assertEquals(HttpStatus.BAD_REQUEST, assertThrows(ResponseStatusException.class,
                () -> service.createForGuest(new StaffAccountRequest("TEST001", "riley", "short1"))).getStatusCode());
        verify(accounts, never()).saveAndFlush(any());
    }
}
