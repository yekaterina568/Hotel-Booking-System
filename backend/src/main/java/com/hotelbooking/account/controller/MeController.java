package com.hotelbooking.account.controller;

import com.hotelbooking.account.model.AccountSummary;
import com.hotelbooking.account.model.CancellationResult;
import com.hotelbooking.account.model.ChangePasswordRequest;
import com.hotelbooking.account.model.GuestProfile;
import com.hotelbooking.account.model.MyBooking;
import com.hotelbooking.account.model.MyBookingDetails;
import com.hotelbooking.account.model.MyReview;
import com.hotelbooking.account.model.MyReviewRequest;
import com.hotelbooking.account.model.UpdateProfileRequest;
import com.hotelbooking.account.service.GuestAccountService;
import com.hotelbooking.account.service.GuestStayService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Personal account of the signed-in guest (role GUEST).
 * No endpoint takes a guest id: the guest is always the one who signed in.
 */
@RestController
@RequestMapping("/api/me")
public class MeController {

    private final GuestAccountService accounts;
    private final GuestStayService stays;

    public MeController(GuestAccountService accounts, GuestStayService stays) {
        this.accounts = accounts;
        this.stays = stays;
    }

    @GetMapping("/summary")
    public AccountSummary summary(Authentication auth) {
        return stays.summary(auth.getName());
    }

    @GetMapping("/profile")
    public GuestProfile profile(Authentication auth) {
        return accounts.profile(auth.getName());
    }

    @PutMapping("/profile")
    public GuestProfile updateProfile(Authentication auth, @Valid @RequestBody UpdateProfileRequest request) {
        return accounts.updateProfile(auth.getName(), request);
    }

    @PostMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(Authentication auth, @Valid @RequestBody ChangePasswordRequest request) {
        accounts.changePassword(auth.getName(), request);
    }

    /** scope: all (default), upcoming, past, cancelled. */
    @GetMapping("/bookings")
    public List<MyBooking> bookings(Authentication auth, @RequestParam(required = false) String scope) {
        return stays.bookings(auth.getName(), GuestStayService.parseScope(scope));
    }

    @GetMapping("/bookings/{id}")
    public MyBookingDetails booking(Authentication auth, @PathVariable Long id) {
        return stays.booking(auth.getName(), id);
    }

    @PostMapping("/bookings/{id}/cancel")
    public CancellationResult cancel(Authentication auth, @PathVariable Long id) {
        return stays.cancel(auth.getName(), id);
    }

    @GetMapping("/reviews")
    public List<MyReview> reviews(Authentication auth) {
        return stays.reviews(auth.getName());
    }

    @PostMapping("/reviews")
    @ResponseStatus(HttpStatus.CREATED)
    public MyReview createReview(Authentication auth, @Valid @RequestBody MyReviewRequest request) {
        return stays.createReview(auth.getName(), request);
    }
}
