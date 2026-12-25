package io.github.cskwork.lunepick.review.internal.domain;

/** The public form of a member name: the first character, then a fixed mask. */
public final class AuthorName {
    private AuthorName() {}

    public static String mask(String name) {
        String trimmed = name == null ? "" : name.strip();
        if (trimmed.isEmpty()) return "회원";
        return trimmed.substring(0, trimmed.offsetByCodePoints(0, 1)) + "**";
    }
}
