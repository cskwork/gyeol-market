package io.github.cskwork.lunepick.review.internal.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import io.github.cskwork.lunepick.review.internal.application.ReviewService;
import io.github.cskwork.lunepick.review.internal.application.ReviewService.MyReview;
import io.github.cskwork.lunepick.review.internal.application.WriteReview;
import io.github.cskwork.lunepick.shared.internal.web.*;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(ReviewController.class)
@Import({SecurityConfiguration.class, ApiExceptionHandler.class})
class ReviewControllerTest {
    static final String VALID = "{\"rating\":4,\"title\":\" \",\"body\":\"  열 글자가 넘는 리뷰입니다  \"}";
    @Autowired MockMvc mvc;
    @MockitoBean ReviewService reviews;
    @MockitoBean JwtDecoder decoder;

    @Test
    void writingNeedsASignedInMember() throws Exception {
        mvc.perform(
                        post("/api/products/3/reviews")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(VALID))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/me/reviews")).andExpect(status().isUnauthorized());
        verifyNoInteractions(reviews);
    }

    @Test
    void createEditAndDeleteUseTheTokenSubjectAndTrimmedText() throws Exception {
        var text = new WriteReview(4, null, "열 글자가 넘는 리뷰입니다");
        var saved = new MyReview(1, 3, "상품", null, 4, null, text.body(), Instant.EPOCH);
        when(reviews.write(7, 3, text)).thenReturn(saved);
        when(reviews.edit(7, 1, text)).thenReturn(saved);
        var member = jwt().jwt(j -> j.subject("7"));
        mvc.perform(
                        post("/api/products/3/reviews")
                                .with(member)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(VALID))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.rating").value(4))
                .andExpect(jsonPath("$.data.title").isEmpty());
        mvc.perform(
                        patch("/api/me/reviews/1")
                                .with(member)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(VALID))
                .andExpect(status().isOk());
        mvc.perform(delete("/api/me/reviews/1").with(member)).andExpect(status().isOk());
        verify(reviews).remove(7, 1);
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "{}",
                "{\"rating\":0,\"body\":\"열 글자가 넘는 리뷰입니다\"}",
                "{\"rating\":6,\"body\":\"열 글자가 넘는 리뷰입니다\"}",
                "{\"rating\":5,\"body\":\"   짧아요   \"}"
            })
    void rejectsMissingOutOfRangeAndTooShortInput(String body) throws Exception {
        mvc.perform(
                        post("/api/products/3/reviews")
                                .with(jwt())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        verify(reviews, never()).write(anyLong(), anyLong(), any());
    }
}
