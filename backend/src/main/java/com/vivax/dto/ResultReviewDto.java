package com.vivax.dto;

import java.time.Instant;
import java.util.List;

public record ResultReviewDto(
        Long attemptId,
        Long vivaId,
        String vivaTitle,
        String subjectName,
        String subjectCode,
        String studentName,
        String studentRegisterNumber,
        String status,
        double score,
        double totalMarks,
        double percentage,
        String feedback,
        Instant startedAt,
        Instant submittedAt,
        boolean hasPendingManualGrading,
        List<QuestionReviewItem> items
) {
    public record QuestionReviewItem(
            Long questionId,
            String questionText,
            String questionType,
            int maxMarks,
            String optionA,
            String optionB,
            String optionC,
            String optionD,
            String selectedOption,
            String answerText,
            String correctAnswer,
            String explanation,
            boolean isCorrect,
            double marksObtained
    ) {}
}
