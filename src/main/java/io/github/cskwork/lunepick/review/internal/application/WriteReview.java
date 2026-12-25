package io.github.cskwork.lunepick.review.internal.application;

import jakarta.validation.constraints.*;

public record WriteReview(
        @NotNull(message = "별점을 선택해주세요.")
                @Min(value = 1, message = "별점은 1점부터 5점까지 줄 수 있습니다.")
                @Max(value = 5, message = "별점은 1점부터 5점까지 줄 수 있습니다.")
                Integer rating,
        @Size(max = 60, message = "제목은 60자 이내로 입력해주세요.") String title,
        @NotNull(message = "리뷰 내용을 입력해주세요.")
                @Size(min = 10, max = 1000, message = "리뷰 내용은 10자 이상 1,000자 이내로 입력해주세요.")
                String body) {
    public WriteReview {
        title = title == null || title.isBlank() ? null : title.strip();
        body = body == null ? null : body.strip();
    }
}
