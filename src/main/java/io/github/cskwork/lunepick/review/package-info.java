/** Member reviews: only a paid order for the product allows one, and each product takes one. */
@org.springframework.modulith.ApplicationModule(
        allowedDependencies = {"shared", "member", "catalog", "order"})
package io.github.cskwork.lunepick.review;
