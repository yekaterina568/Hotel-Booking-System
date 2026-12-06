package com.hotelbooking.config;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

public class ApiProblem extends ResponseStatusException {
    public ApiProblem(HttpStatus status, String code, String detail) {
        super(status, detail);
        getBody().setProperty("code", code);
    }
}
