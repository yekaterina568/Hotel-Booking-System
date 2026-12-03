package com.hotelbooking.account.model;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ChangePasswordRequest(
        @NotBlank(message = "Укажите текущий пароль")
        String currentPassword,

        @NotBlank(message = "Укажите новый пароль")
        @Size(max = 72, message = "Пароль — не длиннее 72 символов")
        String newPassword
) {
    @Override
    public String toString() {
        return "ChangePasswordRequest[***]";
    }
}
