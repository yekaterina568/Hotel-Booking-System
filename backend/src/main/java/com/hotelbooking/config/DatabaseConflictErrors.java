package com.hotelbooking.config;

import jakarta.servlet.http.HttpServletRequest;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.NestedExceptionUtils;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.net.URI;

/**
 * Turns database constraint errors into 409 Conflict with a readable message instead of 500.
 * The main case is the exclusion constraint that forbids double bookings: it fires when two requests
 * for the same room and dates get past the application check at the same moment.
 */
@Slf4j
@RestControllerAdvice
@Order(Ordered.HIGHEST_PRECEDENCE)
public class DatabaseConflictErrors {

    static final String NO_OVERLAP_CONSTRAINT = "excl_bookings_room_no_overlap";
    static final String UNIQUE_PASSPORT_CONSTRAINT = "guests_passport_num_key";

    @ExceptionHandler(ApiProblem.class)
    public ResponseEntity<ProblemDetail> handle(ApiProblem exception) {
        return ResponseEntity.status(exception.getStatusCode()).body(exception.getBody());
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ProblemDetail> handle(DataIntegrityViolationException exception, HttpServletRequest request) {
        Throwable cause = NestedExceptionUtils.getMostSpecificCause(exception);
        String text = cause.getMessage() == null ? "" : cause.getMessage();
        String detail;
        if (text.contains(NO_OVERLAP_CONSTRAINT)) {
            detail = "Номер уже занят на эти даты";
        } else if (text.contains(UNIQUE_PASSPORT_CONSTRAINT)) {
            detail = "Гость с таким паспортом уже зарегистрирован";
        } else {
            detail = "Операция нарушает ограничения базы данных";
        }
        log.warn("Database rejected a write due to a constraint violation");
        ProblemDetail body = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, detail);
        body.setInstance(URI.create(request.getRequestURI()));
        return ResponseEntity.status(HttpStatus.CONFLICT).body(body);
    }
}
