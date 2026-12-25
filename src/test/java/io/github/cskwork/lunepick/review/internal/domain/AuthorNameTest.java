package io.github.cskwork.lunepick.review.internal.domain;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class AuthorNameTest {
    @ParameterizedTest
    @CsvSource(
            value = {"샘플 회원|샘**", "A|A**", "' 봄 '|봄**", "😀이름|😀**", "'  '|회원", "NULL|회원"},
            delimiter = '|',
            nullValues = "NULL")
    void showsOnlyTheFirstCharacter(String name, String expected) {
        assertThat(AuthorName.mask(name)).isEqualTo(expected);
    }
}
