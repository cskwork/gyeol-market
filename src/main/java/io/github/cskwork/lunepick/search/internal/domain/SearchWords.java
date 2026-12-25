package io.github.cskwork.lunepick.search.internal.domain;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Stream;

/**
 * Everyday words of shoppers next to the words of the catalog. frontend/src/demo/searchWords.ts
 * holds the same table (mockApi.test.ts compares them).
 */
final class SearchWords {
    // spotless:off
    private static final Map<String, List<String>> SAME_MEANING =
            Map.ofEntries(
                    Map.entry("세안제", List.of("클렌징")),
                    Map.entry("세안", List.of("클렌징")),
                    Map.entry("세수", List.of("클렌징")),
                    Map.entry("클렌저", List.of("클렌징")),
                    Map.entry("폼클렌징", List.of("클렌징")),
                    Map.entry("클렌징폼", List.of("클렌징")),
                    Map.entry("민감", List.of("예민", "진정", "약산성")),
                    Map.entry("민감한", List.of("예민", "진정", "약산성")),
                    Map.entry("민감성", List.of("예민", "진정", "약산성")),
                    Map.entry("예민한", List.of("예민", "진정", "약산성")),
                    Map.entry("순한", List.of("예민", "진정", "약산성")),
                    Map.entry("자극없는", List.of("예민", "진정", "약산성")),
                    Map.entry("저자극", List.of("예민", "진정", "약산성")),
                    Map.entry("건성", List.of("건조", "수분", "보습")),
                    Map.entry("지성", List.of("번들거림")),
                    Map.entry("여드름", List.of("트러블")),
                    Map.entry("스킨", List.of("토너")),
                    Map.entry("에센스", List.of("세럼")),
                    Map.entry("앰플", List.of("세럼")),
                    Map.entry("수분크림", List.of("수분 크림")),
                    Map.entry("썬크림", List.of("선크림")),
                    Map.entry("선블록", List.of("선크림")),
                    Map.entry("자외선차단제", List.of("선크림")),
                    Map.entry("마스크시트", List.of("시트 마스크")),
                    Map.entry("팩", List.of("마스크")),
                    Map.entry("립스틱", List.of("립 틴트")),
                    Map.entry("립틴트", List.of("립 틴트")),
                    Map.entry("파데", List.of("파운데이션")),
                    Map.entry("바디클렌저", List.of("바디워시")),
                    Map.entry("손크림", List.of("핸드크림")),
                    Map.entry("핸드크림세트", List.of("핸드크림")),
                    Map.entry("선물", List.of("세트")),
                    Map.entry("선물세트", List.of("세트")),
                    Map.entry("남자", List.of("남성")),
                    Map.entry("아이", List.of("키즈", "어린이")),
                    Map.entry("아기", List.of("키즈", "어린이")));

    // spotless:on

    /** Say nothing about a product, so they never empty a result on their own. */
    private static final Set<String> FILLER =
            Set.of("피부", "피부용", "추천", "제품", "상품", "화장품", "딸", "엄마", "아내", "친구");

    private SearchWords() {}

    /**
     * One entry per word of the keyword: the word itself and what the catalog calls it. Empty when
     * a word is a single letter, which hides inside unrelated words: then only the phrase counts.
     */
    static List<List<String>> terms(String keyword) {
        List<String> words =
                Arrays.stream(keyword.split("\\s+")).filter(word -> !word.isEmpty()).toList();
        List<String> telling = words.stream().filter(word -> !FILLER.contains(word)).toList();
        List<String> used = telling.isEmpty() ? words : telling;
        if (used.stream().anyMatch(word -> word.length() == 1 && !SAME_MEANING.containsKey(word))) {
            return List.of();
        }
        return used.stream()
                .map(
                        word ->
                                Stream.concat(
                                                Stream.of(word),
                                                SAME_MEANING.getOrDefault(word, List.of()).stream())
                                        .toList())
                .toList();
    }
}
