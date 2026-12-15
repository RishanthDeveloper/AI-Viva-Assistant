package com.vivax.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.util.List;

@Getter
@Setter
public class SaveAnswersRequest {

    @NotNull(message = "Answers list is required")
    @Valid
    private List<AnswerItem> answers;

    @Getter
    @Setter
    public static class AnswerItem {
        @NotNull(message = "questionId is required")
        private Long questionId;

        @Size(max = 10)
        private String selectedOption;

        @Size(max = 10000)
        private String answerText;
    }
}
