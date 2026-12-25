package io.github.cskwork.lunepick.review.internal.application;

import io.github.cskwork.lunepick.catalog.CatalogApi;
import io.github.cskwork.lunepick.catalog.CatalogApi.ProductListItem;
import io.github.cskwork.lunepick.catalog.CatalogReviewApi;
import io.github.cskwork.lunepick.catalog.CatalogReviewApi.MemberReview;
import io.github.cskwork.lunepick.catalog.CatalogReviewApi.ReviewText;
import io.github.cskwork.lunepick.member.MemberApi;
import io.github.cskwork.lunepick.order.PurchaseApi;
import io.github.cskwork.lunepick.order.PurchaseApi.Purchase;
import io.github.cskwork.lunepick.review.internal.domain.AuthorName;
import io.github.cskwork.lunepick.shared.ApiException;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class ReviewService {
    public record MyReview(
            long id,
            long productId,
            String productName,
            String thumbnailUrl,
            int rating,
            String title,
            String body,
            Instant createdAt) {}

    public record WritableProduct(
            long productId, String productName, String thumbnailUrl, Instant purchasedAt) {}

    private final CatalogReviewApi reviews;
    private final CatalogApi catalog;
    private final PurchaseApi purchases;
    private final MemberApi members;

    public ReviewService(
            CatalogReviewApi reviews,
            CatalogApi catalog,
            PurchaseApi purchases,
            MemberApi members) {
        this.reviews = reviews;
        this.catalog = catalog;
        this.purchases = purchases;
        this.members = members;
    }

    public MyReview write(long memberId, long productId, WriteReview request) {
        if (catalog.searchProduct(productId).isEmpty())
            throw new ApiException(404, "PRODUCT_NOT_FOUND", "상품을 찾을 수 없습니다.");
        if (!purchases.hasPurchased(memberId, productId))
            throw new ApiException(403, "REVIEW_NOT_ALLOWED", "결제를 마친 상품에만 리뷰를 쓸 수 있습니다.");
        String author =
                AuthorName.mask(
                        members.findMember(memberId)
                                .map(MemberApi.MemberSummary::name)
                                .orElse(null));
        return reviews.add(memberId, productId, author, text(request))
                .map(this::view)
                .orElseThrow(
                        () ->
                                new ApiException(
                                        409,
                                        "REVIEW_ALREADY_WRITTEN",
                                        "이미 리뷰를 쓴 상품입니다. 내 리뷰에서 고칠 수 있습니다."));
    }

    public MyReview edit(long memberId, long reviewId, WriteReview request) {
        return reviews.edit(memberId, reviewId, text(request))
                .map(this::view)
                .orElseThrow(ReviewService::notFound);
    }

    public void remove(long memberId, long reviewId) {
        if (!reviews.remove(memberId, reviewId)) throw notFound();
    }

    @Transactional(readOnly = true)
    public List<MyReview> written(long memberId) {
        return views(reviews.byMember(memberId));
    }

    /** Paid products without a review yet, the latest purchase first. */
    @Transactional(readOnly = true)
    public List<WritableProduct> writable(long memberId) {
        var reviewed =
                reviews.byMember(memberId).stream()
                        .map(MemberReview::productId)
                        .collect(Collectors.toSet());
        var open =
                purchases.purchases(memberId).stream()
                        .filter(purchase -> !reviewed.contains(purchase.productId()))
                        .toList();
        var products = products(open.stream().map(Purchase::productId).toList());
        return open.stream()
                .filter(purchase -> products.containsKey(purchase.productId()))
                .map(
                        purchase -> {
                            var product = products.get(purchase.productId());
                            return new WritableProduct(
                                    product.productId(),
                                    product.productName(),
                                    product.thumbnailUrl(),
                                    purchase.purchasedAt());
                        })
                .toList();
    }

    private MyReview view(MemberReview review) {
        return views(List.of(review)).getFirst();
    }

    private List<MyReview> views(List<MemberReview> written) {
        var products = products(written.stream().map(MemberReview::productId).toList());
        return written.stream()
                .map(
                        review -> {
                            // A hidden product keeps its review; the member can still remove it.
                            var product = products.get(review.productId());
                            return new MyReview(
                                    review.id(),
                                    review.productId(),
                                    product == null ? null : product.productName(),
                                    product == null ? null : product.thumbnailUrl(),
                                    review.rating(),
                                    review.title(),
                                    review.body(),
                                    review.createdAt());
                        })
                .toList();
    }

    private Map<Long, ProductListItem> products(Collection<Long> ids) {
        return catalog.summaries(ids).stream()
                .collect(Collectors.toMap(ProductListItem::productId, Function.identity()));
    }

    private static ReviewText text(WriteReview request) {
        return new ReviewText(request.rating(), request.title(), request.body());
    }

    private static ApiException notFound() {
        return new ApiException(404, "REVIEW_NOT_FOUND", "리뷰를 찾을 수 없습니다.");
    }
}
