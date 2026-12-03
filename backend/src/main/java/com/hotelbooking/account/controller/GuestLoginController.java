package com.hotelbooking.account.controller;

import com.hotelbooking.account.model.GuestProfile;
import com.hotelbooking.account.model.StaffAccountRequest;
import com.hotelbooking.account.service.GuestAccountService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Staff (admin, receptionist) give a registered guest a personal-account login. */
@RestController
@RequestMapping("/api/guest-accounts")
public class GuestLoginController {

    private final GuestAccountService accounts;

    public GuestLoginController(GuestAccountService accounts) {
        this.accounts = accounts;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public GuestProfile create(@Valid @RequestBody StaffAccountRequest request) {
        return accounts.createForGuest(request);
    }
}
