package io.github.cskwork.lunepick.review.internal.web;

import io.github.cskwork.lunepick.review.internal.application.ReviewService;
import io.github.cskwork.lunepick.review.internal.application.ReviewService.MyReview;
import io.github.cskwork.lunepick.review.internal.application.ReviewService.WritableProduct;
import io.github.cskwork.lunepick.review.internal.application.WriteReview;
import io.github.cskwork.lunepick.shared.ApiResponse;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class ReviewController {
    private final ReviewService reviews;

    public ReviewController(ReviewService reviews) {
        this.reviews = reviews;
    }

    @PostMapping("/products/{productId:\\d+}/reviews")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "리뷰 작성", description = "결제를 마친 상품에 회원당 하나의 리뷰를 씁니다.")
    ApiResponse<MyReview> write(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable long productId,
            @Valid @RequestBody WriteReview request) {
        return ApiResponse.ok(reviews.write(member(jwt), productId, request));
    }

    @GetMapping("/me/reviews")
    @Operation(summary = "내가 쓴 리뷰", description = "최근에 쓴 순서로 조회합니다.")
    ApiResponse<List<MyReview>> written(@AuthenticationPrincipal Jwt jwt) {
        return ApiResponse.ok(reviews.written(member(jwt)));
    }

    @GetMapping("/me/reviews/writable")
    @Operation(summary = "리뷰를 쓸 수 있는 상품", description = "결제를 마쳤고 아직 리뷰를 쓰지 않은 상품입니다.")
    ApiResponse<List<WritableProduct>> writable(@AuthenticationPrincipal Jwt jwt) {
        return ApiResponse.ok(reviews.writable(member(jwt)));
    }

    @PatchMapping("/me/reviews/{reviewId:\\d+}")
    @Operation(summary = "리뷰 수정")
    ApiResponse<MyReview> edit(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable long reviewId,
            @Valid @RequestBody WriteReview request) {
        return ApiResponse.ok(reviews.edit(member(jwt), reviewId, request));
    }

    @DeleteMapping("/me/reviews/{reviewId:\\d+}")
    @Operation(summary = "리뷰 삭제")
    ApiResponse<Void> remove(@AuthenticationPrincipal Jwt jwt, @PathVariable long reviewId) {
        reviews.remove(member(jwt), reviewId);
        return ApiResponse.ok(null);
    }

    private static long member(Jwt jwt) {
        return Long.parseLong(jwt.getSubject());
    }
}
