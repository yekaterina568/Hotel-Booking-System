package com.hotelbooking.account.model;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

/** Review of a completed stay. The hotel and author name are taken from the booking and the profile. */
public record MyReviewRequest(
        @NotNull(message = "Укажите бронь")
        @Positive(message = "Укажите бронь")
        Long bookingId,

        @NotNull(message = "Поставьте оценку от 1 до 5")
        @Min(value = 1, message = "Поставьте оценку от 1 до 5")
        @Max(value = 5, message = "Поставьте оценку от 1 до 5")
        Integer rating,

        @NotBlank(message = "Напишите текст отзыва")
        @Size(max = 2000, message = "Отзыв — не длиннее 2000 символов")
        String comment
) {
}
