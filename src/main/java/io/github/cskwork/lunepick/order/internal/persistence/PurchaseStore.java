package io.github.cskwork.lunepick.order.internal.persistence;

import io.github.cskwork.lunepick.order.PurchaseApi;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class PurchaseStore implements PurchaseApi {
    private final JdbcClient jdbc;

    public PurchaseStore(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public boolean hasPurchased(long memberId, long productId) {
        return jdbc.sql(
                        """
                        SELECT EXISTS(SELECT 1 FROM orders o JOIN order_items i ON i.order_id=o.id
                        WHERE o.member_id=:member AND o.status='PAID' AND i.product_id=:product)
                        """)
                .param("member", memberId)
                .param("product", productId)
                .query(Boolean.class)
                .single();
    }

    @Override
    public List<Purchase> purchases(long memberId) {
        return jdbc.sql(
                        """
                        SELECT i.product_id, max(o.created_at) AS purchased_at
                        FROM orders o JOIN order_items i ON i.order_id=o.id
                        WHERE o.member_id=:member AND o.status='PAID'
                        GROUP BY i.product_id ORDER BY purchased_at DESC, i.product_id
                        """)
                .param("member", memberId)
                .query(
                        (rs, n) ->
                                new Purchase(
                                        rs.getLong("product_id"),
                                        rs.getTimestamp("purchased_at").toInstant()))
                .list();
    }
}
