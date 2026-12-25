package io.github.cskwork.lunepick.order;

import java.time.Instant;
import java.util.List;

/** What a member has paid for. Cancelled and unpaid orders do not count. */
public interface PurchaseApi {
    boolean hasPurchased(long memberId, long productId);

    /** Each paid product once with its latest order time, the latest first. */
    List<Purchase> purchases(long memberId);

    record Purchase(long productId, Instant purchasedAt) {}
}
