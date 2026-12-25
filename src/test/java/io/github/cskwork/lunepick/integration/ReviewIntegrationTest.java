package io.github.cskwork.lunepick.integration;

import static org.assertj.core.api.Assertions.*;

import io.github.cskwork.lunepick.catalog.internal.application.CatalogService;
import io.github.cskwork.lunepick.order.PurchaseApi;
import io.github.cskwork.lunepick.review.internal.application.*;
import io.github.cskwork.lunepick.search.SearchApi;
import io.github.cskwork.lunepick.search.internal.application.SearchIndexWorker;
import io.github.cskwork.lunepick.shared.ApiException;
import io.github.cskwork.lunepick.shared.PageQuery;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import org.awaitility.Awaitility;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

@SpringBootTest
@ActiveProfiles("test")
class ReviewIntegrationTest extends EmbeddedDatabase {
    static final long MEMBER = 910001, OTHER = 910002;
    static final WriteReview FIVE = new WriteReview(5, "제목", "열 글자가 넘는 좋은 리뷰입니다");
    static final WriteReview TWO = new WriteReview(2, null, "열 글자가 넘는 아쉬운 리뷰입니다");
    @Autowired JdbcTemplate jdbc;
    @Autowired ReviewService reviews;
    @Autowired PurchaseApi purchases;
    @Autowired CatalogService catalog;
    @Autowired SearchApi search;
    @Autowired SearchIndexWorker indexWorker;

    @BeforeEach
    void members() {
        jdbc.update("delete from product_review");
        jdbc.update(
                "delete from order_items where order_id in (select id from orders where member_id in"
                        + " (?,?))",
                MEMBER,
                OTHER);
        jdbc.update("delete from orders where member_id in (?,?)", MEMBER, OTHER);
        for (long id : List.of(MEMBER, OTHER))
            jdbc.update(
                    "insert into members(id,email,password_hash,name,created_at)"
                            + " values(?,?,'x','샘플 회원',now()) on conflict do nothing",
                    id,
                    id + "@example.test");
    }

    @Test
    void onlyPaidOrdersCountAsPurchases() {
        order(MEMBER, "PAYMENT_PENDING", 3);
        order(MEMBER, "CANCELLED", 4);
        assertThat(purchases.purchases(MEMBER)).isEmpty();
        assertThatThrownBy(() -> reviews.write(MEMBER, 3, FIVE))
                .isInstanceOfSatisfying(
                        ApiException.class,
                        e -> assertThat(e.code()).isEqualTo("REVIEW_NOT_ALLOWED"));

        order(MEMBER, "PAID", 3);
        order(MEMBER, "PAID", 3);
        assertThat(purchases.purchases(MEMBER)).hasSize(1);
        assertThat(purchases.hasPurchased(OTHER, 3)).isFalse();
        assertThat(reviews.writable(MEMBER)).hasSize(1);
    }

    @Test
    void simultaneousSubmissionsKeepOneReview() throws Exception {
        order(MEMBER, "PAID", 3);
        var rejected = new AtomicInteger();
        Callable<Void> submit =
                () -> {
                    try {
                        reviews.write(MEMBER, 3, FIVE);
                    } catch (ApiException e) {
                        assertThat(e.code()).isEqualTo("REVIEW_ALREADY_WRITTEN");
                        rejected.incrementAndGet();
                    }
                    return null;
                };
        try (var pool = Executors.newFixedThreadPool(6)) {
            for (var result : pool.invokeAll(java.util.Collections.nCopies(6, submit)))
                result.get();
        }
        assertThat(rejected).hasValue(5);
        assertThat(catalog.detail(3).reviewCount()).isEqualTo(1);
    }

    @Test
    void ratingsReachCatalogAndSearchOrderAndOnlyTheAuthorCanChangeThem() {
        order(MEMBER, "PAID", 3, 5);
        order(OTHER, "PAID", 5);
        long mine = reviews.write(MEMBER, 3, TWO).id();
        reviews.write(MEMBER, 5, FIVE);
        reviews.write(OTHER, 5, FIVE);

        assertThat(catalog.products(null, null, "RATING", new PageQuery(0, 3)).items())
                .extracting("productId")
                .containsExactly(5L, 3L, 1L);
        assertSearchStartsWith(5, 3);
        var published = catalog.reviews(3, new PageQuery(0, 5)).items().getFirst();
        assertThat(published.authorName()).isEqualTo("샘**");

        assertThatThrownBy(() -> reviews.edit(OTHER, mine, FIVE)).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> reviews.remove(OTHER, mine)).isInstanceOf(ApiException.class);
        assertThat(reviews.edit(MEMBER, mine, FIVE).rating()).isEqualTo(5);
        reviews.remove(MEMBER, mine);
        assertThat(catalog.detail(3).reviewCount()).isZero();
        assertThat(reviews.writable(MEMBER)).extracting("productId").containsExactly(3L);
        assertSearchStartsWith(5, 1);
    }

    @Test
    void everyProductHasBuyingInformation() {
        for (long id = 1; id <= 13; id++)
            assertThat(catalog.detail(id).notes())
                    .matches(notes -> !notes.specs().isEmpty() && !notes.usage().isEmpty());
    }

    private void assertSearchStartsWith(long first, long second) {
        Awaitility.await()
                .atMost(Duration.ofSeconds(10))
                .untilAsserted(
                        () -> {
                            indexWorker.processBatch();
                            assertThat(search.search("", null, "RATING", 2, 0).products())
                                    .extracting("productId")
                                    .containsExactly(first, second);
                        });
    }

    private void order(long member, String status, long... products) {
        Long id =
                jdbc.queryForObject(
                        "insert into orders(member_id,order_no,status,created_at)"
                                + " values(?,'R-'||currval('order_id_seq')||'-'||random(),?,now())"
                                + " returning id",
                        Long.class,
                        member,
                        status);
        for (int i = 0; i < products.length; i++)
            jdbc.update(
                    "insert into"
                            + " order_items(order_id,position,product_id,product_option_id,product_name,option_name,unit_price,quantity,total_amount)"
                            + " values(?,?,?,1,'상품','기본',1000,1,1000)",
                    id,
                    i,
                    products[i]);
    }
}
