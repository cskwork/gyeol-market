package io.github.cskwork.lunepick.catalog;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

/** Stores member reviews; the review module decides who may write one. */
public interface CatalogReviewApi {
    /** Empty when the member already reviewed the product. */
    Optional<MemberReview> add(long memberId, long productId, String authorName, ReviewText text);

    /** Empty when the member has no such review. */
    Optional<MemberReview> edit(long memberId, long reviewId, ReviewText text);

    /** False when the member has no such review. */
    boolean remove(long memberId, long reviewId);

    /** The latest review first. */
    List<MemberReview> byMember(long memberId);

    record ReviewText(int rating, String title, String body) {}

    record MemberReview(
            long id, long productId, int rating, String title, String body, Instant createdAt) {}
}
