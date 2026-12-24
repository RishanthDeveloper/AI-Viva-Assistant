package com.vivax.service;

import com.vivax.dto.ApiResponse;
import com.vivax.dto.ResultReviewDto;
import com.vivax.entity.*;
import com.vivax.exception.BadRequestException;
import com.vivax.exception.ForbiddenException;
import com.vivax.exception.ResourceNotFoundException;
import com.vivax.repository.ProfileRepository;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Component
public class VivaDomainHelper {

    private final ProfileRepository profileRepository;

    public VivaDomainHelper(ProfileRepository profileRepository) {
        this.profileRepository = profileRepository;
    }

    public UUID extractUserId(Authentication authentication) {
        if (authentication == null || authentication.getName() == null) {
            throw new ForbiddenException("Unauthenticated");
        }
        try {
            return UUID.fromString(authentication.getName());
        } catch (IllegalArgumentException ex) {
            throw new BadRequestException("Invalid user identifier");
        }
    }

    public Profile requireProfile(Authentication authentication) {
        UUID userId = extractUserId(authentication);
        return profileRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Profile not found"));
    }

    public static Instant computeDeadline(VivaAttempt attempt, Viva viva) {
        Instant durationEnd = attempt.getStartedAt().plus(viva.getDurationMinutes(), ChronoUnit.MINUTES);
        if (viva.getEndTime() != null && viva.getEndTime().isBefore(durationEnd)) {
            return viva.getEndTime();
        }
        return durationEnd;
    }

    public static boolean isFinished(VivaAttempt attempt) {
        return "SUBMITTED".equals(attempt.getStatus()) || "AUTO_SUBMITTED".equals(attempt.getStatus());
    }

    public static double roundTwoDecimals(double value) {
        return Math.round(value * 100.0) / 100.0;
    }

    public record PagedSlice<T>(List<T> items, ApiResponse.PageMeta meta) {}

    public static <T> PagedSlice<T> paginate(List<T> allItems, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));
        long total = allItems.size();
        int from = Math.min(safePage * safeSize, allItems.size());
        int to = Math.min(from + safeSize, allItems.size());
        List<T> slice = allItems.subList(from, to);
        return new PagedSlice<>(slice, ApiResponse.PageMeta.of(safePage, safeSize, total));
    }

    public static ResultReviewDto buildResultReviewDto(VivaAttempt attempt,
                                                       List<VivaQuestion> vivaQuestions,
                                                       List<StudentAnswer> answers,
                                                       String registerNumber) {
        Map<Long, StudentAnswer> answerByQuestionId = answers.stream()
                .collect(Collectors.toMap(sa -> sa.getQuestion().getId(), Function.identity(), (a, b) -> a));

        double totalMarks = 0.0;
        boolean hasPendingManual = false;
        List<ResultReviewDto.QuestionReviewItem> items = new ArrayList<>();

        for (VivaQuestion vq : vivaQuestions) {
            Question q = vq.getQuestion();
            totalMarks += q.getMarks();
            StudentAnswer sa = answerByQuestionId.get(q.getId());
            if ("TEXT".equals(q.getQuestionType())) {
                hasPendingManual = true;
            }
            items.add(new ResultReviewDto.QuestionReviewItem(
                    q.getId(),
                    q.getQuestionText(),
                    q.getQuestionType(),
                    q.getMarks(),
                    q.getOptionA(),
                    q.getOptionB(),
                    q.getOptionC(),
                    q.getOptionD(),
                    sa != null ? sa.getSelectedOption() : null,
                    sa != null ? sa.getAnswerText() : null,
                    q.getCorrectAnswer(),
                    q.getExplanation(),
                    sa != null && sa.isCorrect(),
                    sa != null ? sa.getMarksObtained() : 0.0
            ));
        }

        Viva viva = attempt.getViva();
        return new ResultReviewDto(
                attempt.getId(),
                viva.getId(),
                viva.getTitle(),
                viva.getSubject() != null ? viva.getSubject().getName() : null,
                viva.getSubject() != null ? viva.getSubject().getCode() : null,
                attempt.getStudent().getFullName(),
                registerNumber,
                attempt.getStatus(),
                roundTwoDecimals(attempt.getScore()),
                roundTwoDecimals(totalMarks),
                roundTwoDecimals(attempt.getPercentage()),
                attempt.getFeedback(),
                attempt.getStartedAt(),
                attempt.getSubmittedAt(),
                hasPendingManual,
                items
        );
    }
}
