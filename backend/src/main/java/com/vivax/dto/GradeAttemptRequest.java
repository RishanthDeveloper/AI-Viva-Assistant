package com.vivax.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.util.List;

@Getter
@Setter
public class GradeAttemptRequest {

    @Size(max = 2000, message = "Feedback must be at most 2000 characters")
    private String feedback;

    @NotEmpty(message = "Grades list is required")
    @Valid
    private List<AnswerGradeItem> grades;

    @Getter
    @Setter
    public static class AnswerGradeItem {
        @NotNull(message = "questionId is required")
        private Long questionId;

        @NotNull(message = "marksObtained is required")
        @DecimalMin(value = "0.0", message = "Marks cannot be negative")
        @DecimalMax(value = "1000.0", message = "Marks exceed maximum allowed value")
        private Double marksObtained;
    }
}
