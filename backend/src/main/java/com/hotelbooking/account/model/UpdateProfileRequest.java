package com.hotelbooking.account.model;

import jakarta.validation.constraints.NotBlank;

/** New name and phone of the guest. Formats are checked by GuestService. */
public record UpdateProfileRequest(
        @NotBlank(message = "Укажите имя") String firstName,
        @NotBlank(message = "Укажите фамилию") String lastName,
        @NotBlank(message = "Укажите телефон") String phoneNum
) {
}
