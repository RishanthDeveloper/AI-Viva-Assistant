package com.vivax.dto;

import java.time.Instant;

public record QuestionResponse(
        Long id,
        String questionText,
        Long subjectId,
        String subjectName,
        String subjectCode,
        String questionType,
        String difficulty,
        int marks,
        String optionA,
        String optionB,
        String optionC,
        String optionD,
        String correctAnswer,
        String explanation,
        Instant createdAt,
        Instant updatedAt
) {}
