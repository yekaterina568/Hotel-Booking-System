package com.hotelbooking.account.controller;

import com.hotelbooking.account.model.GuestProfile;
import com.hotelbooking.account.model.RegisterRequest;
import com.hotelbooking.account.service.GuestAccountService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Self-registration of guests. Open without a login (see SecurityConfig). */
@RestController
@RequestMapping("/api/account")
public class AccountController {

    private final GuestAccountService accounts;

    public AccountController(GuestAccountService accounts) {
        this.accounts = accounts;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public GuestProfile register(@Valid @RequestBody RegisterRequest request) {
        return accounts.register(request);
    }
}
