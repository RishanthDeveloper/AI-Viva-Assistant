package com.vivax.service;

import com.vivax.dto.ResultReviewDto;
import com.vivax.dto.SaveAnswersRequest;
import com.vivax.dto.StudentQuestionDto;
import com.vivax.entity.*;
import com.vivax.exception.BadRequestException;
import com.vivax.exception.ConflictException;
import com.vivax.exception.ForbiddenException;
import com.vivax.exception.ResourceNotFoundException;
import com.vivax.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class StudentService {

    private final VivaRepository vivaRepository;
    private final VivaQuestionRepository vivaQuestionRepository;
    private final VivaAttemptRepository attemptRepository;
    private final StudentAnswerRepository answerRepository;
    private final StudentRepository studentRepository;

    public StudentService(VivaRepository vivaRepository,
                          VivaQuestionRepository vivaQuestionRepository,
                          VivaAttemptRepository attemptRepository,
                          StudentAnswerRepository answerRepository,
                          StudentRepository studentRepository) {
        this.vivaRepository = vivaRepository;
        this.vivaQuestionRepository = vivaQuestionRepository;
        this.attemptRepository = attemptRepository;
        this.answerRepository = answerRepository;
        this.studentRepository = studentRepository;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getDashboard(Profile student) {
        List<VivaAttempt> allAttempts = attemptRepository.findByStudentIdWithViva(student.getId());
        List<VivaAttempt> finished = allAttempts.stream()
                .filter(VivaDomainHelper::isFinished)
                .collect(Collectors.toList());

        List<Viva> published = vivaRepository.findByStatusWithDetails("PUBLISHED");
        Set<Long> doneVivaIds = finished.stream()
                .map(a -> a.getViva().getId())
                .collect(Collectors.toSet());

        Instant now = Instant.now();
        long upcoming = published.stream()
                .filter(v -> !doneVivaIds.contains(v.getId()))
                .filter(v -> v.getEndTime() == null || v.getEndTime().isAfter(now))
                .count();

        double avgScore = finished.stream()
                .mapToDouble(VivaAttempt::getPercentage)
                .average()
                .orElse(0.0);

        List<Map<String, Object>> recent = finished.stream()
                .sorted(Comparator.comparing(VivaAttempt::getSubmittedAt,
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .limit(5)
                .map(a -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", a.getId());
                    m.put("vivaId", a.getViva().getId());
                    m.put("vivaTitle", a.getViva().getTitle());
                    m.put("subjectName", a.getViva().getSubject() != null ? a.getViva().getSubject().getName() : null);
                    m.put("submittedAt", a.getSubmittedAt());
                    m.put("score", VivaDomainHelper.roundTwoDecimals(a.getScore()));
                    m.put("percentage", VivaDomainHelper.roundTwoDecimals(a.getPercentage()));
                    m.put("status", a.getStatus());
                    return m;
                })
                .collect(Collectors.toList());

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("totalTests", published.size());
        data.put("completed", finished.size());
        data.put("upcoming", upcoming);
        data.put("avgScore", VivaDomainHelper.roundTwoDecimals(avgScore));
        data.put("recentTests", recent);
        return data;
    }

    @Transactional
    public List<Map<String, Object>> getPublishedVivas(Profile student) {
        List<Viva> published = vivaRepository.findByStatusWithDetails("PUBLISHED");
        Map<Long, VivaAttempt> attemptByVivaId = attemptRepository.findByStudentIdWithViva(student.getId()).stream()
                .collect(Collectors.toMap(a -> a.getViva().getId(), Function.identity(), (a, b) -> a));

        Instant now = Instant.now();
        List<Map<String, Object>> result = new ArrayList<>();

        for (Viva v : published) {
            VivaAttempt attempt = attemptByVivaId.get(v.getId());
            if (attempt != null && !VivaDomainHelper.isFinished(attempt)) {
                Instant deadline = VivaDomainHelper.computeDeadline(attempt, v);
                if (now.isAfter(deadline)) {
                    attempt = finalizeAttempt(attempt, "AUTO_SUBMITTED", now);
                }
            }

            String studentStatus;
            if (attempt != null && VivaDomainHelper.isFinished(attempt)) {
                studentStatus = "ATTEMPTED";
            } else if (v.getStartTime() != null && now.isBefore(v.getStartTime())) {
                studentStatus = "UPCOMING";
            } else if (v.getEndTime() != null && now.isAfter(v.getEndTime())) {
                studentStatus = "CLOSED";
            } else {
                studentStatus = "OPEN";
            }

            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", v.getId());
            m.put("title", v.getTitle());
            m.put("description", v.getDescription());
            m.put("subject", v.getSubject() != null ? v.getSubject().getName() : null);
            m.put("subjectCode", v.getSubject() != null ? v.getSubject().getCode() : null);
            m.put("teacherName", v.getTeacher() != null ? v.getTeacher().getFullName() : null);
            m.put("startTime", v.getStartTime());
            m.put("endTime", v.getEndTime());
            m.put("durationMinutes", v.getDurationMinutes());
            m.put("questionCount", v.getQuestionCount());
            m.put("difficulty", v.getDifficulty());
            m.put("instructions", v.getInstructions());
            m.put("status", studentStatus);
            if (attempt != null) {
                m.put("attemptId", attempt.getId());
                m.put("attemptStatus", attempt.getStatus());
                if (VivaDomainHelper.isFinished(attempt)) {
                    m.put("score", VivaDomainHelper.roundTwoDecimals(attempt.getScore()));
                    m.put("percentage", VivaDomainHelper.roundTwoDecimals(attempt.getPercentage()));
                } else {
                    m.put("deadline", VivaDomainHelper.computeDeadline(attempt, v));
                }
            }
            result.add(m);
        }
        return result;
    }

    @Transactional
    public Map<String, Object> startOrResumeViva(Profile student, Long vivaId) {
        Viva viva = vivaRepository.findById(vivaId)
                .orElseThrow(() -> new ResourceNotFoundException("Viva not found"));

        if (!"PUBLISHED".equals(viva.getStatus())) {
            throw new BadRequestException("Viva is not published");
        }

        Instant now = Instant.now();
        if (viva.getStartTime() != null && now.isBefore(viva.getStartTime())) {
            throw new BadRequestException("Viva has not started yet");
        }
        if (viva.getEndTime() != null && now.isAfter(viva.getEndTime())) {
            throw new BadRequestException("Viva submission window has closed");
        }

        List<VivaQuestion> vivaQuestions = vivaQuestionRepository.findByVivaIdOrderByOrder(vivaId);
        if (vivaQuestions.isEmpty()) {
            throw new BadRequestException("This viva has no questions configured");
        }

        Optional<VivaAttempt> existingOpt = attemptRepository.findByVivaIdAndStudentId(vivaId, student.getId());
        VivaAttempt attempt;
        if (existingOpt.isPresent()) {
            attempt = existingOpt.get();
            if (VivaDomainHelper.isFinished(attempt)) {
                throw new ConflictException("You have already submitted this viva");
            }
            Instant deadline = VivaDomainHelper.computeDeadline(attempt, viva);
            if (now.isAfter(deadline)) {
                finalizeAttempt(attempt, "AUTO_SUBMITTED", now);
                throw new BadRequestException("Attempt time expired and has been auto-submitted");
            }
        } else {
            attempt = new VivaAttempt();
            attempt.setViva(viva);
            attempt.setStudent(student);
            attempt.setStartedAt(now);
            attempt.setStatus("IN_PROGRESS");
            attempt = attemptRepository.save(attempt);
        }

        Instant deadline = VivaDomainHelper.computeDeadline(attempt, viva);
        Map<Long, StudentAnswer> savedByQuestionId = answerRepository.findByAttemptIdWithQuestion(attempt.getId())
                .stream()
                .collect(Collectors.toMap(sa -> sa.getQuestion().getId(), Function.identity(), (a, b) -> a));

        List<StudentQuestionDto> questions = vivaQuestions.stream()
                .map(vq -> {
                    Question q = vq.getQuestion();
                    StudentAnswer saved = savedByQuestionId.get(q.getId());
                    return new StudentQuestionDto(
                            q.getId(),
                            q.getQuestionText(),
                            q.getQuestionType(),
                            q.getDifficulty(),
                            q.getMarks(),
                            q.getOptionA(),
                            q.getOptionB(),
                            q.getOptionC(),
                            q.getOptionD(),
                            saved != null ? saved.getSelectedOption() : null,
                            saved != null ? saved.getAnswerText() : null
                    );
                })
                .collect(Collectors.toList());

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("attemptId", attempt.getId());
        payload.put("vivaId", viva.getId());
        payload.put("title", viva.getTitle());
        payload.put("subjectName", viva.getSubject() != null ? viva.getSubject().getName() : null);
        payload.put("instructions", viva.getInstructions());
        payload.put("durationMinutes", viva.getDurationMinutes());
        payload.put("startedAt", attempt.getStartedAt());
        payload.put("deadline", deadline);
        payload.put("serverTime", Instant.now());
        payload.put("questions", questions);
        return payload;
    }

    @Transactional
    public Map<String, Object> saveAnswers(Profile student, Long attemptId, SaveAnswersRequest request) {
        VivaAttempt attempt = requireOwnedAttempt(student, attemptId);
        if (VivaDomainHelper.isFinished(attempt)) {
            throw new BadRequestException("Attempt is already submitted");
        }

        Instant now = Instant.now();
        Instant deadline = VivaDomainHelper.computeDeadline(attempt, attempt.getViva());
        if (now.isAfter(deadline)) {
            throw new BadRequestException("Attempt deadline has passed");
        }

        int savedCount = upsertAnswers(attempt, request, now);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("attemptId", attempt.getId());
        data.put("savedCount", savedCount);
        data.put("savedAt", now);
        return data;
    }

    @Transactional
    public ResultReviewDto submitAttempt(Profile student, Long attemptId, SaveAnswersRequest optionalFinalAnswers) {
        VivaAttempt attempt = requireOwnedAttempt(student, attemptId);
        if (VivaDomainHelper.isFinished(attempt)) {
            throw new ConflictException("Attempt has already been submitted");
        }

        Instant now = Instant.now();
        Instant deadline = VivaDomainHelper.computeDeadline(attempt, attempt.getViva());
        boolean pastDeadline = now.isAfter(deadline);

        if (optionalFinalAnswers != null && optionalFinalAnswers.getAnswers() != null && !pastDeadline) {
            upsertAnswers(attempt, optionalFinalAnswers, now);
        }

        String finalStatus = pastDeadline ? "AUTO_SUBMITTED" : "SUBMITTED";
        VivaAttempt saved = finalizeAttempt(attempt, finalStatus, now);

        List<VivaQuestion> vivaQuestions = vivaQuestionRepository.findByVivaIdOrderByOrder(saved.getViva().getId());
        List<StudentAnswer> answers = answerRepository.findByAttemptIdWithQuestion(saved.getId());
        String regNum = studentRepository.findByProfileId(student.getId())
                .map(Student::getRegisterNumber)
                .orElse(null);

        return VivaDomainHelper.buildResultReviewDto(saved, vivaQuestions, answers, regNum);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getResults(Profile student) {
        List<VivaAttempt> finished = attemptRepository.findByStudentIdWithViva(student.getId()).stream()
                .filter(VivaDomainHelper::isFinished)
                .collect(Collectors.toList());

        List<Map<String, Object>> list = new ArrayList<>();
        for (VivaAttempt a : finished) {
            List<VivaQuestion> vqs = vivaQuestionRepository.findByVivaIdOrderByOrder(a.getViva().getId());
            double totalMarks = vqs.stream().mapToDouble(vq -> vq.getQuestion().getMarks()).sum();
            boolean hasText = vqs.stream().anyMatch(vq -> "TEXT".equals(vq.getQuestion().getQuestionType()));

            Map<String, Object> m = new LinkedHashMap<>();
            m.put("attemptId", a.getId());
            m.put("vivaId", a.getViva().getId());
            m.put("vivaTitle", a.getViva().getTitle());
            m.put("subjectName", a.getViva().getSubject() != null ? a.getViva().getSubject().getName() : null);
            m.put("subjectCode", a.getViva().getSubject() != null ? a.getViva().getSubject().getCode() : null);
            m.put("status", a.getStatus());
            m.put("score", VivaDomainHelper.roundTwoDecimals(a.getScore()));
            m.put("totalMarks", VivaDomainHelper.roundTwoDecimals(totalMarks));
            m.put("percentage", VivaDomainHelper.roundTwoDecimals(a.getPercentage()));
            m.put("feedback", a.getFeedback());
            m.put("startedAt", a.getStartedAt());
            m.put("submittedAt", a.getSubmittedAt());
            m.put("hasPendingManualGrading", hasText);
            list.add(m);
        }
        return list;
    }

    @Transactional(readOnly = true)
    public ResultReviewDto getResultDetail(Profile student, Long attemptId) {
        VivaAttempt attempt = requireOwnedAttempt(student, attemptId);
        if (!VivaDomainHelper.isFinished(attempt)) {
            throw new BadRequestException("Results are only available after submission");
        }
        List<VivaQuestion> vivaQuestions = vivaQuestionRepository.findByVivaIdOrderByOrder(attempt.getViva().getId());
        List<StudentAnswer> answers = answerRepository.findByAttemptIdWithQuestion(attempt.getId());
        String regNum = studentRepository.findByProfileId(student.getId())
                .map(Student::getRegisterNumber)
                .orElse(null);

        return VivaDomainHelper.buildResultReviewDto(attempt, vivaQuestions, answers, regNum);
    }

    private VivaAttempt requireOwnedAttempt(Profile student, Long attemptId) {
        VivaAttempt attempt = attemptRepository.findById(attemptId)
                .orElseThrow(() -> new ResourceNotFoundException("Attempt not found"));
        if (!attempt.getStudent().getId().equals(student.getId())) {
            throw new ForbiddenException("You do not have access to this attempt");
        }
        return attempt;
    }

    private int upsertAnswers(VivaAttempt attempt, SaveAnswersRequest request, Instant now) {
        Map<Long, Question> vivaQuestionMap = vivaQuestionRepository.findByVivaIdOrderByOrder(attempt.getViva().getId())
                .stream()
                .map(VivaQuestion::getQuestion)
                .collect(Collectors.toMap(Question::getId, Function.identity()));

        int count = 0;
        for (SaveAnswersRequest.AnswerItem item : request.getAnswers()) {
            Question q = vivaQuestionMap.get(item.getQuestionId());
            if (q == null) {
                throw new BadRequestException("Question " + item.getQuestionId() + " does not belong to this viva");
            }
            StudentAnswer sa = answerRepository.findByAttemptIdAndQuestionId(attempt.getId(), q.getId())
                    .orElseGet(() -> {
                        StudentAnswer created = new StudentAnswer();
                        created.setAttempt(attempt);
                        created.setQuestion(q);
                        return created;
                    });
            sa.setSelectedOption(StringUtils.hasText(item.getSelectedOption())
                    ? item.getSelectedOption().trim().toUpperCase(Locale.ROOT)
                    : null);
            sa.setAnswerText(StringUtils.hasText(item.getAnswerText()) ? item.getAnswerText().trim() : null);
            sa.setAnsweredAt(now);
            answerRepository.save(sa);
            count++;
        }
        return count;
    }

    private VivaAttempt finalizeAttempt(VivaAttempt attempt, String status, Instant submittedAt) {
        List<VivaQuestion> vivaQuestions = vivaQuestionRepository.findByVivaIdOrderByOrder(attempt.getViva().getId());
        Map<Long, StudentAnswer> answerByQuestionId = answerRepository.findByAttemptIdWithQuestion(attempt.getId())
                .stream()
                .collect(Collectors.toMap(sa -> sa.getQuestion().getId(), Function.identity(), (a, b) -> a));

        double totalMarks = 0.0;
        double totalScore = 0.0;

        for (VivaQuestion vq : vivaQuestions) {
            Question q = vq.getQuestion();
            totalMarks += q.getMarks();
            StudentAnswer sa = answerByQuestionId.get(q.getId());
            if (sa == null) {
                continue;
            }
            if ("MULTIPLE_CHOICE".equals(q.getQuestionType())) {
                boolean correct = StringUtils.hasText(sa.getSelectedOption())
                        && StringUtils.hasText(q.getCorrectAnswer())
                        && sa.getSelectedOption().trim().equalsIgnoreCase(q.getCorrectAnswer().trim());
                sa.setCorrect(correct);
                double marks = correct ? q.getMarks() : 0.0;
                sa.setMarksObtained(marks);
                totalScore += marks;
            } else {
                // TEXT answers await teacher manual grading
                sa.setCorrect(false);
                sa.setMarksObtained(0.0);
            }
            answerRepository.save(sa);
        }

        double pct = totalMarks > 0 ? VivaDomainHelper.roundTwoDecimals((totalScore * 100.0) / totalMarks) : 0.0;
        attempt.setStatus(status);
        attempt.setSubmittedAt(submittedAt);
        attempt.setScore(VivaDomainHelper.roundTwoDecimals(totalScore));
        attempt.setPercentage(pct);
        return attemptRepository.save(attempt);
    }
}
