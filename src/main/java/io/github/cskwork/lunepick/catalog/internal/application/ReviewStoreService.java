package io.github.cskwork.lunepick.catalog.internal.application;

import io.github.cskwork.lunepick.catalog.CatalogReviewApi;
import io.github.cskwork.lunepick.catalog.ProductChanged;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.Optional;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Every write publishes ProductChanged, because search sorts by rating too. */
@Service
@Transactional
public class ReviewStoreService implements CatalogReviewApi {
    private static final String COLUMNS = "id,product_id,rating,title,content,created_at";
    private final JdbcClient jdbc;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    public ReviewStoreService(JdbcClient jdbc, ApplicationEventPublisher events, Clock clock) {
        this.jdbc = jdbc;
        this.events = events;
        this.clock = clock;
    }

    @Override
    public Optional<MemberReview> add(
            long memberId, long productId, String authorName, ReviewText text) {
        return changed(
                jdbc.sql(
                                """
                                INSERT INTO product_review(product_id,member_id,member_name,author_name,rating,title,content,created_at)
                                VALUES(:product,:member,:author,:author,:rating,:title,:body,:now)
                                ON CONFLICT(member_id,product_id) DO NOTHING RETURNING
                                """
                                        + COLUMNS)
                        .param("product", productId)
                        .param("member", memberId)
                        .param("author", authorName)
                        .param("rating", text.rating())
                        .param("title", text.title())
                        .param("body", text.body())
                        .param("now", Timestamp.from(clock.instant()))
                        .query(this::row)
                        .optional());
    }

    @Override
    public Optional<MemberReview> edit(long memberId, long reviewId, ReviewText text) {
        return changed(
                jdbc.sql(
                                "UPDATE product_review SET rating=:rating,title=:title,content=:body"
                                        + " WHERE id=:id AND member_id=:member RETURNING "
                                        + COLUMNS)
                        .param("id", reviewId)
                        .param("member", memberId)
                        .param("rating", text.rating())
                        .param("title", text.title())
                        .param("body", text.body())
                        .query(this::row)
                        .optional());
    }

    @Override
    public boolean remove(long memberId, long reviewId) {
        return changed(
                        jdbc.sql(
                                        "DELETE FROM product_review WHERE id=:id AND"
                                                + " member_id=:member RETURNING "
                                                + COLUMNS)
                                .param("id", reviewId)
                                .param("member", memberId)
                                .query(this::row)
                                .optional())
                .isPresent();
    }

    @Override
    @Transactional(readOnly = true)
    public List<MemberReview> byMember(long memberId) {
        return jdbc.sql(
                        "SELECT "
                                + COLUMNS
                                + " FROM product_review WHERE member_id=:member"
                                + " ORDER BY created_at DESC, id DESC")
                .param("member", memberId)
                .query(this::row)
                .list();
    }

    private Optional<MemberReview> changed(Optional<MemberReview> review) {
        review.ifPresent(r -> events.publishEvent(new ProductChanged(r.productId())));
        return review;
    }

    private MemberReview row(ResultSet rs, int index) throws SQLException {
        return new MemberReview(
                rs.getLong("id"),
                rs.getLong("product_id"),
                rs.getBigDecimal("rating").intValue(),
                rs.getString("title"),
                rs.getString("content"),
                rs.getTimestamp("created_at").toInstant());
    }
}
