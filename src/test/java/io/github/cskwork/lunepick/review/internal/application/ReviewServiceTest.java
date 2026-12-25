package io.github.cskwork.lunepick.review.internal.application;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import io.github.cskwork.lunepick.catalog.CatalogApi;
import io.github.cskwork.lunepick.catalog.CatalogApi.ProductListItem;
import io.github.cskwork.lunepick.catalog.CatalogApi.SearchProduct;
import io.github.cskwork.lunepick.catalog.CatalogReviewApi;
import io.github.cskwork.lunepick.catalog.CatalogReviewApi.MemberReview;
import io.github.cskwork.lunepick.catalog.CatalogReviewApi.ReviewText;
import io.github.cskwork.lunepick.member.MemberApi;
import io.github.cskwork.lunepick.member.MemberApi.MemberSummary;
import io.github.cskwork.lunepick.order.PurchaseApi;
import io.github.cskwork.lunepick.order.PurchaseApi.Purchase;
import io.github.cskwork.lunepick.shared.ApiException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class ReviewServiceTest {
    static final Instant NOW = Instant.parse("2026-12-25T00:00:00Z");
    static final ReviewText TEXT = new ReviewText(5, null, "촉촉하고 향이 순해요.");
    CatalogReviewApi reviews = mock(CatalogReviewApi.class);
    CatalogApi catalog = mock(CatalogApi.class);
    PurchaseApi purchases = mock(PurchaseApi.class);
    MemberApi members = mock(MemberApi.class);
    ReviewService service = new ReviewService(reviews, catalog, purchases, members);
    WriteReview request = new WriteReview(5, " ", "  촉촉하고 향이 순해요.  ");

    @Test
    void writesOnlyForAPaidProductAndMasksTheAuthor() {
        when(catalog.searchProduct(3)).thenReturn(Optional.of(mock(SearchProduct.class)));
        when(members.findMember(7)).thenReturn(Optional.of(new MemberSummary(7, "샘플 회원")));
        assertCode("REVIEW_NOT_ALLOWED", () -> service.write(7, 3, request));
        verifyNoInteractions(reviews);

        when(purchases.hasPurchased(7, 3)).thenReturn(true);
        when(reviews.add(7, 3, "샘**", TEXT)).thenReturn(Optional.of(review(1, 3)));
        when(catalog.summaries(List.of(3L))).thenReturn(List.of(product(3)));
        assertThat(service.write(7, 3, request).productName()).isEqualTo("상품 3");

        when(reviews.add(anyLong(), anyLong(), any(), any())).thenReturn(Optional.empty());
        assertCode("REVIEW_ALREADY_WRITTEN", () -> service.write(7, 3, request));
    }

    @Test
    void missingProductsAndForeignReviewsAreNotFound() {
        assertCode("PRODUCT_NOT_FOUND", () -> service.write(7, 99, request));
        when(reviews.edit(7, 9, TEXT)).thenReturn(Optional.empty());
        assertCode("REVIEW_NOT_FOUND", () -> service.edit(7, 9, request));
        assertCode("REVIEW_NOT_FOUND", () -> service.remove(7, 9));
        when(reviews.remove(7, 9)).thenReturn(true);
        assertThatCode(() -> service.remove(7, 9)).doesNotThrowAnyException();
    }

    @Test
    void writableLeavesOutReviewedAndHiddenProducts() {
        when(purchases.purchases(7))
                .thenReturn(
                        List.of(new Purchase(3, NOW), new Purchase(4, NOW), new Purchase(5, NOW)));
        when(reviews.byMember(7)).thenReturn(List.of(review(1, 4)));
        when(catalog.summaries(List.of(3L, 5L))).thenReturn(List.of(product(3)));
        assertThat(service.writable(7))
                .extracting(ReviewService.WritableProduct::productId)
                .containsExactly(3L);
    }

    @Test
    void keepsReviewsOfHiddenProductsVisibleToTheirAuthor() {
        when(reviews.byMember(7)).thenReturn(List.of(review(1, 4)));
        when(catalog.summaries(List.of(4L))).thenReturn(List.of());
        assertThat(service.written(7).getFirst().productName()).isNull();
    }

    private static void assertCode(
            String code, org.assertj.core.api.ThrowableAssert.ThrowingCallable call) {
        assertThatThrownBy(call)
                .isInstanceOfSatisfying(
                        ApiException.class, e -> assertThat(e.code()).isEqualTo(code));
    }

    private static MemberReview review(long id, long productId) {
        return new MemberReview(id, productId, 5, null, TEXT.body(), NOW);
    }

    private static ProductListItem product(long id) {
        return new ProductListItem(
                id,
                "브랜드",
                "상품 " + id,
                BigDecimal.TEN,
                BigDecimal.TEN,
                BigDecimal.ZERO,
                null,
                BigDecimal.ZERO,
                0);
    }
}
