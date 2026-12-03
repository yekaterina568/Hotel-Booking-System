package com.hotelbooking.account.model;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Self-registration of a guest. A guest who has already stayed at the hotel registers with the same passport
 * and the phone left at the front desk, and the new login is linked to the existing profile and bookings.
 * Name, passport and phone formats are checked by GuestService, the same rules as at the front desk.
 */
public record RegisterRequest(
        @NotBlank(message = "Укажите логин")
        @Size(max = 50, message = "Логин — не длиннее 50 символов")
        String username,

        @NotBlank(message = "Укажите пароль")
        @Size(max = 72, message = "Пароль — не длиннее 72 символов")
        String password,

        String firstName,
        String lastName,

        @NotBlank(message = "Укажите номер паспорта")
        String passportNum,

        @NotBlank(message = "Укажите телефон")
        String phoneNum
) {
    @Override
    public String toString() {
        return "RegisterRequest[username=" + username + ", password=***]";
    }
}
