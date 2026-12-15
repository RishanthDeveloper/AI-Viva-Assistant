package com.vivax.dto;

import jakarta.validation.constraints.*;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class QuestionRequest {

    @NotBlank(message = "Question text is required")
    @Size(max = 5000, message = "Question text is too long")
    private String questionText;

    @NotNull(message = "Subject is required")
    private Long subjectId;

    @NotBlank(message = "Question type is required")
    @Pattern(regexp = "MULTIPLE_CHOICE|TEXT", message = "Question type must be MULTIPLE_CHOICE or TEXT")
    private String questionType;

    @NotBlank(message = "Difficulty is required")
    @Pattern(regexp = "EASY|MEDIUM|HARD", message = "Difficulty must be EASY, MEDIUM, or HARD")
    private String difficulty;

    @Min(value = 1, message = "Marks must be at least 1")
    @Max(value = 100, message = "Marks must be at most 100")
    private int marks = 1;

    @Size(max = 500)
    private String optionA;

    @Size(max = 500)
    private String optionB;

    @Size(max = 500)
    private String optionC;

    @Size(max = 500)
    private String optionD;

    @Size(max = 500)
    private String correctAnswer;

    @Size(max = 5000)
    private String explanation;
}
