package com.hotelbooking.account.service;

import com.hotelbooking.account.db.GuestAccountEntity;
import com.hotelbooking.account.db.GuestAccountRepository;
import com.hotelbooking.account.model.ChangePasswordRequest;
import com.hotelbooking.account.model.GuestProfile;
import com.hotelbooking.account.model.RegisterRequest;
import com.hotelbooking.account.model.StaffAccountRequest;
import com.hotelbooking.account.model.UpdateProfileRequest;
import com.hotelbooking.auth.HotelUserDetailsService;
import com.hotelbooking.guest.db.GuestEntity;
import com.hotelbooking.guest.db.GuestRepository;
import com.hotelbooking.guest.service.GuestService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.regex.Pattern;

/** Guest logins: registration, profile and password of the personal account. */
@Service
@Slf4j
@Transactional(readOnly = true)
public class GuestAccountService {

    /**
     * The same encoder Spring Security uses to check passwords when no PasswordEncoder bean is declared:
     * new hashes are bcrypt, the stored prefix tells which algorithm to use when checking.
     */
    static final PasswordEncoder PASSWORDS = PasswordEncoderFactories.createDelegatingPasswordEncoder();

    /** Same rule as the database CHECK constraint chk_guest_accounts_username. */
    private static final Pattern USERNAME = Pattern.compile("^[A-Za-z0-9._-]{3,50}$");
    private static final int MIN_PASSWORD_LENGTH = 8;
    /** bcrypt uses only the first 72 bytes of a password. */
    private static final int MAX_PASSWORD_BYTES = 72;

    private final GuestAccountRepository accounts;
    private final GuestRepository guests;
    private final GuestService guestService;
    private final HotelUserDetailsService users;

    public GuestAccountService(GuestAccountRepository accounts, GuestRepository guests,
                               GuestService guestService, HotelUserDetailsService users) {
        this.accounts = accounts;
        this.guests = guests;
        this.guestService = guestService;
        this.users = users;
    }

    /**
     * Creates a login for a guest.
     * <ul>
     *     <li>New passport: a new guest profile is created with the front-desk rules.</li>
     *     <li>Passport already known to the hotel: the login is linked to that profile, so the guest sees the
     *     bookings made at the front desk. The phone must match the one in the profile, otherwise anyone who
     *     knows a passport number could take over the profile.</li>
     * </ul>
     */
    @Transactional
    public GuestProfile register(RegisterRequest request) {
        String username = request.username().strip();
        checkUsername(username);
        checkPassword(request.password(), username);
        if (users.isStaff(username) || accounts.existsByUsernameIgnoreCase(username)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Этот логин уже занят");
        }

        String passport = GuestService.normalizePassport(request.passportNum());
        GuestEntity guest = guests.findByPassportNum(passport).orElse(null);
        if (guest != null) {
            if (accounts.existsByGuest_GuestId(guest.getGuestId())) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "Для этого паспорта уже создан личный кабинет. Войдите с вашим логином");
            }
            if (!guest.getPhoneNum().equals(GuestService.normalizePhone(request.phoneNum()))) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "Гость с этим паспортом уже есть в отеле. Укажите телефон, который вы оставляли "
                                + "на стойке регистрации, или обратитесь к администратору");
            }
        } else {
            guest = new GuestEntity();
            guest.setFirstName(request.firstName());
            guest.setLastName(request.lastName());
            guest.setPassportNum(request.passportNum());
            guest.setPhoneNum(request.phoneNum());
            guestService.create(guest);
        }

        GuestAccountEntity account = save(guest, username, request.password());
        log.info("Registered guest account id={} for guest id={}", account.getAccountId(), guest.getGuestId());
        return toProfile(account);
    }

    /**
     * Front desk gives a registered guest a login. The receptionist sees the passport, so the phone is not checked.
     * The guest can change the password later in the personal account.
     */
    @Transactional
    public GuestProfile createForGuest(StaffAccountRequest request) {
        String username = request.username().strip();
        checkUsername(username);
        checkPassword(request.password(), username);
        if (users.isStaff(username) || accounts.existsByUsernameIgnoreCase(username)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Этот логин уже занят");
        }
        String passport = GuestService.normalizePassport(request.passportNum());
        GuestEntity guest = guests.findByPassportNum(passport)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Гость с паспортом " + passport + " не найден. Сначала зарегистрируйте гостя"));
        if (accounts.existsByGuest_GuestId(guest.getGuestId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "У этого гостя уже есть логин личного кабинета");
        }
        GuestAccountEntity account = save(guest, username, request.password());
        log.info("Front desk created guest account id={} for guest id={}", account.getAccountId(), guest.getGuestId());
        return toProfile(account);
    }

    private GuestAccountEntity save(GuestEntity guest, String username, String password) {
        OffsetDateTime now = OffsetDateTime.now();
        GuestAccountEntity account = new GuestAccountEntity();
        account.setGuest(guest);
        account.setUsername(username);
        account.setPasswordHash(PASSWORDS.encode(password));
        account.setCreatedAt(now);
        account.setPasswordChangedAt(now);
        try {
            return accounts.saveAndFlush(account);
        } catch (DataIntegrityViolationException exception) {
            // Two requests with the same login or guest at the same moment.
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Этот логин или гость только что заняты. Попробуйте ещё раз", exception);
        }
    }

    /**
     * Account of the signed-in user. A configured GUEST login from the application settings has no profile
     * in the database, so it can't use the personal account.
     */
    public GuestAccountEntity currentAccount(String username) {
        return accounts.findByUsernameIgnoreCase(username)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "Этот вход не связан с профилем гостя. Зарегистрируйтесь в личном кабинете"));
    }

    public GuestProfile profile(String username) {
        return toProfile(currentAccount(username));
    }

    @Transactional
    public GuestProfile updateProfile(String username, UpdateProfileRequest request) {
        GuestAccountEntity account = currentAccount(username);
        guestService.updateContact(account.getGuest().getGuestId(),
                request.firstName(), request.lastName(), request.phoneNum());
        return toProfile(account);
    }

    @Transactional
    public void changePassword(String username, ChangePasswordRequest request) {
        GuestAccountEntity account = currentAccount(username);
        if (!PASSWORDS.matches(request.currentPassword(), account.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Текущий пароль указан неверно");
        }
        if (request.currentPassword().equals(request.newPassword())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Новый пароль совпадает с текущим");
        }
        checkPassword(request.newPassword(), account.getUsername());
        account.setPasswordHash(PASSWORDS.encode(request.newPassword()));
        account.setPasswordChangedAt(OffsetDateTime.now());
        accounts.save(account);
        log.info("Changed password of guest account id={}", account.getAccountId());
    }

    private static void checkUsername(String username) {
        if (!USERNAME.matcher(username).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Логин: от 3 до 50 латинских букв, цифр и знаков . _ -");
        }
    }

    static void checkPassword(String password, String username) {
        if (password == null || password.length() < MIN_PASSWORD_LENGTH) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Пароль должен быть не короче " + MIN_PASSWORD_LENGTH + " символов");
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Пароль слишком длинный");
        }
        if (password.chars().noneMatch(Character::isLetter) || password.chars().noneMatch(Character::isDigit)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Пароль должен содержать хотя бы одну букву и одну цифру");
        }
        if (password.toLowerCase().contains(username.toLowerCase())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Пароль не должен содержать логин");
        }
    }

    private static GuestProfile toProfile(GuestAccountEntity account) {
        GuestEntity guest = account.getGuest();
        return new GuestProfile(account.getUsername(), guest.getGuestId(), guest.getFirstName(),
                guest.getLastName(), guest.getPhoneNum(), maskPassport(guest.getPassportNum()),
                guest.getCreatedAt(), account.getCreatedAt(), account.getPasswordChangedAt());
    }

    /** Shows only the last 3 characters: the profile page can be seen over the guest's shoulder. */
    static String maskPassport(String passport) {
        if (passport == null || passport.length() <= 3) {
            return "•••";
        }
        return "•".repeat(passport.length() - 3) + passport.substring(passport.length() - 3);
    }
}
