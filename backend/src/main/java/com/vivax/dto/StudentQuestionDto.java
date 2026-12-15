package com.vivax.dto;

public record StudentQuestionDto(
        Long id,
        String questionText,
        String questionType,
        String difficulty,
        int marks,
        String optionA,
        String optionB,
        String optionC,
        String optionD,
        String savedSelectedOption,
        String savedAnswerText
) {}
