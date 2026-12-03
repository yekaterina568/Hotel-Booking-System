package com.hotelbooking.account.model;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Front desk creates a personal-account login for a guest registered at the desk. */
public record StaffAccountRequest(
        @NotBlank(message = "Укажите паспорт гостя")
        String passportNum,

        @NotBlank(message = "Укажите логин")
        @Size(max = 50, message = "Логин — не длиннее 50 символов")
        String username,

        @NotBlank(message = "Укажите пароль")
        @Size(max = 72, message = "Пароль — не длиннее 72 символов")
        String password
) {
    @Override
    public String toString() {
        return "StaffAccountRequest[passportNum=" + passportNum + ", username=" + username + ", password=***]";
    }
}
