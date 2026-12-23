package com.vivax.service;

import com.vivax.dto.*;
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
public class TeacherService {

    private final SubjectRepository subjectRepository;
    private final QuestionRepository questionRepository;
    private final VivaRepository vivaRepository;
    private final VivaQuestionRepository vivaQuestionRepository;
    private final VivaAttemptRepository attemptRepository;
    private final StudentAnswerRepository answerRepository;
    private final StudentRepository studentRepository;

    public TeacherService(SubjectRepository subjectRepository,
                          QuestionRepository questionRepository,
                          VivaRepository vivaRepository,
                          VivaQuestionRepository vivaQuestionRepository,
                          VivaAttemptRepository attemptRepository,
                          StudentAnswerRepository answerRepository,
                          StudentRepository studentRepository) {
        this.subjectRepository = subjectRepository;
        this.questionRepository = questionRepository;
        this.vivaRepository = vivaRepository;
        this.vivaQuestionRepository = vivaQuestionRepository;
        this.attemptRepository = attemptRepository;
        this.answerRepository = answerRepository;
        this.studentRepository = studentRepository;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getDashboard(Profile teacher) {
        List<Viva> vivas = vivaRepository.findByTeacherIdWithSubject(teacher.getId());
        long published = vivas.stream().filter(v -> "PUBLISHED".equals(v.getStatus())).count();

        // Single JOIN FETCH query replaces N+1 loop
        List<VivaAttempt> submissions = attemptRepository.findFinishedByTeacherId(teacher.getId());
        double avgScore = submissions.stream()
                .mapToDouble(VivaAttempt::getPercentage)
                .average()
                .orElse(0.0);

        List<Map<String, Object>> recent = submissions.stream()
                .limit(10)
                .map(a -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", a.getId());
                    m.put("vivaId", a.getViva().getId());
                    m.put("studentName", a.getStudent().getFullName());
                    m.put("vivaTitle", a.getViva().getTitle());
                    m.put("submittedAt", a.getSubmittedAt());
                    m.put("score", VivaDomainHelper.roundTwoDecimals(a.getScore()));
                    m.put("percentage", VivaDomainHelper.roundTwoDecimals(a.getPercentage()));
                    m.put("status", a.getStatus());
                    return m;
                })
                .collect(Collectors.toList());

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("totalVivas", vivas.size());
        data.put("publishedVivas", published);
        data.put("totalSubmissions", submissions.size());
        data.put("avgScore", VivaDomainHelper.roundTwoDecimals(avgScore));
        data.put("recentSubmissions", recent);
        return data;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getSubjects() {
        return subjectRepository.findAllByOrderByCodeAsc().stream()
                .map(TeacherService::toSubjectMap)
                .collect(Collectors.toList());
    }

    @Transactional
    public Map<String, Object> createSubject(SubjectRequest request) {
        String name = request.getName().trim();
        String code = request.getCode().trim().toUpperCase(Locale.ROOT);

        if (subjectRepository.findByCode(code).isPresent()) {
            throw new ConflictException("A subject with code '" + code + "' already exists");
        }

        Subject subject = new Subject();
        subject.setName(name);
        subject.setCode(code);
        return toSubjectMap(subjectRepository.save(subject));
    }

    @Transactional
    public void deleteSubject(Long id) {
        Subject subject = subjectRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Subject not found"));

        if (questionRepository.existsBySubjectId(id) || vivaRepository.existsBySubjectId(id)) {
            throw new ConflictException("Cannot delete a subject that is used by existing questions or vivas");
        }
        subjectRepository.delete(subject);
    }

    private static Map<String, Object> toSubjectMap(Subject s) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", s.getId());
        m.put("name", s.getName());
        m.put("code", s.getCode());
        return m;
    }

    @Transactional(readOnly = true)
    public List<QuestionResponse> getQuestions(Profile teacher, Long subjectId) {
        List<Question> questions = (subjectId != null)
                ? questionRepository.findByCreatedByIdAndSubjectIdWithSubject(teacher.getId(), subjectId)
                : questionRepository.findByCreatedByIdWithSubject(teacher.getId());
        return questions.stream().map(TeacherService::toQuestionResponse).collect(Collectors.toList());
    }

    @Transactional
    public QuestionResponse createQuestion(Profile teacher, QuestionRequest request) {
        Subject subject = subjectRepository.findById(request.getSubjectId())
                .orElseThrow(() -> new ResourceNotFoundException("Subject not found"));

        validateQuestionFields(request);

        Question q = new Question();
        applyQuestionFields(q, request, subject);
        q.setCreatedBy(teacher);
        return toQuestionResponse(questionRepository.save(q));
    }

    @Transactional
    public QuestionResponse updateQuestion(Profile teacher, Long id, QuestionRequest request) {
        Question q = questionRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Question not found"));
        if (!q.getCreatedBy().getId().equals(teacher.getId())) {
            throw new ForbiddenException("You do not own this question");
        }
        Subject subject = subjectRepository.findById(request.getSubjectId())
                .orElseThrow(() -> new ResourceNotFoundException("Subject not found"));

        validateQuestionFields(request);
        applyQuestionFields(q, request, subject);
        return toQuestionResponse(questionRepository.save(q));
    }

    @Transactional
    public void deleteQuestion(Profile teacher, Long id) {
        Question q = questionRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Question not found"));
        if (!q.getCreatedBy().getId().equals(teacher.getId())) {
            throw new ForbiddenException("You do not own this question");
        }
        if (vivaQuestionRepository.isQuestionUsedInPublishedOrAttemptedViva(id)) {
            throw new ConflictException("Cannot delete a question used in a published or attempted viva");
        }
        questionRepository.delete(q);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getVivas(Profile teacher) {
        List<Viva> vivas = vivaRepository.findByTeacherIdWithSubject(teacher.getId());
        Map<Long, Long> attemptCounts = attemptRepository.countAttemptsByVivaForTeacher(teacher.getId())
                .stream()
                .collect(Collectors.toMap(row -> (Long) row[0], row -> (Long) row[1]));

        return vivas.stream().map(v -> {
            long attempts = attemptCounts.getOrDefault(v.getId(), 0L);
            return toVivaSummaryMap(v, attempts);
        }).collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getVivaDetail(Profile teacher, Long vivaId) {
        Viva viva = requireOwnedViva(teacher, vivaId);
        long attemptCount = attemptRepository.countByVivaId(vivaId);
        List<QuestionResponse> attached = vivaQuestionRepository.findByVivaIdOrderByOrder(vivaId).stream()
                .map(vq -> toQuestionResponse(vq.getQuestion()))
                .collect(Collectors.toList());

        Map<String, Object> map = toVivaSummaryMap(viva, attemptCount);
        map.put("questions", attached);
        return map;
    }

    @Transactional
    public Map<String, Object> createViva(Profile teacher, VivaRequest request) {
        Subject subject = subjectRepository.findById(request.getSubjectId())
                .orElseThrow(() -> new ResourceNotFoundException("Subject not found"));
        validateVivaWindow(request.getStartTime(), request.getEndTime());

        Viva viva = new Viva();
        applyVivaFields(viva, request, subject);
        viva.setTeacher(teacher);
        viva.setStatus("DRAFT");
        viva = vivaRepository.save(viva);

        if (request.getQuestionIds() != null && !request.getQuestionIds().isEmpty()) {
            replaceVivaQuestions(teacher, viva, request.getQuestionIds());
        }

        return getVivaDetail(teacher, viva.getId());
    }

    @Transactional
    public Map<String, Object> updateViva(Profile teacher, Long vivaId, VivaRequest request) {
        Viva viva = requireOwnedViva(teacher, vivaId);
        if ("CANCELLED".equals(viva.getStatus())) {
            throw new ConflictException("Cancelled vivas cannot be edited");
        }
        Subject subject = subjectRepository.findById(request.getSubjectId())
                .orElseThrow(() -> new ResourceNotFoundException("Subject not found"));
        validateVivaWindow(request.getStartTime(), request.getEndTime());

        applyVivaFields(viva, request, subject);
        vivaRepository.save(viva);

        if (request.getQuestionIds() != null) {
            updateVivaQuestionsInternal(teacher, viva, request.getQuestionIds());
        }

        return getVivaDetail(teacher, viva.getId());
    }

    @Transactional
    public Map<String, Object> updateVivaQuestions(Profile teacher, Long vivaId, VivaQuestionsUpdateRequest request) {
        Viva viva = requireOwnedViva(teacher, vivaId);
        if ("CANCELLED".equals(viva.getStatus())) {
            throw new ConflictException("Cancelled vivas cannot be edited");
        }
        updateVivaQuestionsInternal(teacher, viva, request.getQuestionIds());
        return getVivaDetail(teacher, viva.getId());
    }

    @Transactional
    public Map<String, Object> publishViva(Profile teacher, Long vivaId) {
        Viva viva = requireOwnedViva(teacher, vivaId);
        if (!"DRAFT".equals(viva.getStatus())) {
            throw new BadRequestException("Only DRAFT vivas can be published");
        }
        List<VivaQuestion> questions = vivaQuestionRepository.findByVivaIdOrderByOrder(vivaId);
        if (questions.isEmpty()) {
            throw new BadRequestException("Attach at least one question before publishing");
        }
        viva.setQuestionCount(questions.size());
        viva.setStatus("PUBLISHED");
        vivaRepository.save(viva);
        return getVivaDetail(teacher, viva.getId());
    }

    @Transactional
    public Map<String, Object> cancelViva(Profile teacher, Long vivaId) {
        Viva viva = requireOwnedViva(teacher, vivaId);
        if ("CANCELLED".equals(viva.getStatus())) {
            throw new BadRequestException("Viva is already cancelled");
        }
        viva.setStatus("CANCELLED");
        vivaRepository.save(viva);
        return getVivaDetail(teacher, viva.getId());
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getVivaResults(Profile teacher, Long vivaId) {
        Viva viva = requireOwnedViva(teacher, vivaId);
        List<VivaQuestion> vivaQuestions = vivaQuestionRepository.findByVivaIdOrderByOrder(vivaId);
        double totalMarks = vivaQuestions.stream().mapToDouble(vq -> vq.getQuestion().getMarks()).sum();
        boolean hasTextQuestions = vivaQuestions.stream()
                .anyMatch(vq -> "TEXT".equals(vq.getQuestion().getQuestionType()));

        List<VivaAttempt> attempts = attemptRepository.findByVivaIdWithStudent(vivaId);
        List<UUID> studentIds = attempts.stream().map(a -> a.getStudent().getId()).distinct().toList();
        Map<UUID, String> regNumByStudentId = studentIds.isEmpty() ? Map.of()
                : studentRepository.findByProfileIdIn(studentIds).stream()
                .collect(Collectors.toMap(
                        s -> s.getProfile().getId(),
                        s -> s.getRegisterNumber() != null ? s.getRegisterNumber() : "",
                        (a, b) -> a));

        List<Map<String, Object>> attemptRows = attempts.stream().map(a -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("attemptId", a.getId());
            row.put("studentId", a.getStudent().getId());
            row.put("studentName", a.getStudent().getFullName());
            row.put("studentEmail", a.getStudent().getEmail());
            row.put("registerNumber", regNumByStudentId.getOrDefault(a.getStudent().getId(), ""));
            row.put("status", a.getStatus());
            row.put("score", VivaDomainHelper.roundTwoDecimals(a.getScore()));
            row.put("totalMarks", VivaDomainHelper.roundTwoDecimals(totalMarks));
            row.put("percentage", VivaDomainHelper.roundTwoDecimals(a.getPercentage()));
            row.put("feedback", a.getFeedback());
            row.put("startedAt", a.getStartedAt());
            row.put("submittedAt", a.getSubmittedAt());
            return row;
        }).collect(Collectors.toList());

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("vivaId", viva.getId());
        data.put("vivaTitle", viva.getTitle());
        data.put("subjectName", viva.getSubject() != null ? viva.getSubject().getName() : null);
        data.put("status", viva.getStatus());
        data.put("totalMarks", VivaDomainHelper.roundTwoDecimals(totalMarks));
        data.put("hasTextQuestions", hasTextQuestions);
        data.put("attempts", attemptRows);
        return data;
    }

    @Transactional(readOnly = true)
    public ResultReviewDto getAttemptDetail(Profile teacher, Long attemptId) {
        VivaAttempt attempt = attemptRepository.findById(attemptId)
                .orElseThrow(() -> new ResourceNotFoundException("Attempt not found"));
        if (!attempt.getViva().getTeacher().getId().equals(teacher.getId())) {
            throw new ForbiddenException("You do not have access to this attempt");
        }
        List<VivaQuestion> vivaQuestions = vivaQuestionRepository.findByVivaIdOrderByOrder(attempt.getViva().getId());
        List<StudentAnswer> answers = answerRepository.findByAttemptIdWithQuestion(attempt.getId());
        String regNum = studentRepository.findByProfileId(attempt.getStudent().getId())
                .map(Student::getRegisterNumber)
                .orElse(null);

        return VivaDomainHelper.buildResultReviewDto(attempt, vivaQuestions, answers, regNum);
    }

    @Transactional
    public ResultReviewDto gradeAttempt(Profile teacher, Long attemptId, GradeAttemptRequest request) {
        VivaAttempt attempt = attemptRepository.findById(attemptId)
                .orElseThrow(() -> new ResourceNotFoundException("Attempt not found"));
        if (!attempt.getViva().getTeacher().getId().equals(teacher.getId())) {
            throw new ForbiddenException("You do not own this viva");
        }
        if (!VivaDomainHelper.isFinished(attempt)) {
            throw new BadRequestException("Cannot grade an in-progress attempt before submission");
        }

        List<VivaQuestion> vivaQuestions = vivaQuestionRepository.findByVivaIdOrderByOrder(attempt.getViva().getId());
        Map<Long, Question> questionById = vivaQuestions.stream()
                .map(VivaQuestion::getQuestion)
                .collect(Collectors.toMap(Question::getId, Function.identity()));

        Map<Long, StudentAnswer> answerByQuestionId = answerRepository.findByAttemptIdWithQuestion(attemptId)
                .stream()
                .collect(Collectors.toMap(sa -> sa.getQuestion().getId(), Function.identity(), (a, b) -> a));

        for (GradeAttemptRequest.AnswerGradeItem item : request.getGrades()) {
            Question q = questionById.get(item.getQuestionId());
            if (q == null) {
                throw new BadRequestException("Question " + item.getQuestionId() + " is not in this viva");
            }
            double marks = item.getMarksObtained();
            if (marks < 0 || marks > q.getMarks()) {
                throw new BadRequestException("Marks for question " + q.getId()
                        + " must be between 0 and " + q.getMarks());
            }
            StudentAnswer sa = answerByQuestionId.computeIfAbsent(q.getId(), k -> {
                StudentAnswer created = new StudentAnswer();
                created.setAttempt(attempt);
                created.setQuestion(q);
                return created;
            });
            sa.setMarksObtained(VivaDomainHelper.roundTwoDecimals(marks));
            sa.setCorrect(marks > 0);
            answerRepository.save(sa);
        }

        double totalMarks = vivaQuestions.stream().mapToDouble(vq -> vq.getQuestion().getMarks()).sum();
        double totalScore = answerByQuestionId.values().stream()
                .mapToDouble(StudentAnswer::getMarksObtained)
                .sum();

        attempt.setFeedback(StringUtils.hasText(request.getFeedback()) ? request.getFeedback().trim() : null);
        attempt.setScore(VivaDomainHelper.roundTwoDecimals(totalScore));
        attempt.setPercentage(totalMarks > 0 ? VivaDomainHelper.roundTwoDecimals((totalScore * 100.0) / totalMarks) : 0.0);
        VivaAttempt saved = attemptRepository.save(attempt);

        List<StudentAnswer> updatedAnswers = answerRepository.findByAttemptIdWithQuestion(saved.getId());
        String regNum = studentRepository.findByProfileId(saved.getStudent().getId())
                .map(Student::getRegisterNumber)
                .orElse(null);

        return VivaDomainHelper.buildResultReviewDto(saved, vivaQuestions, updatedAnswers, regNum);
    }

    private Viva requireOwnedViva(Profile teacher, Long vivaId) {
        Viva viva = vivaRepository.findById(vivaId)
                .orElseThrow(() -> new ResourceNotFoundException("Viva not found"));
        if (!viva.getTeacher().getId().equals(teacher.getId())) {
            throw new ForbiddenException("You do not own this viva");
        }
        return viva;
    }

    private void updateVivaQuestionsInternal(Profile teacher, Viva viva, List<Long> requestedIds) {
        List<Long> dedupedIds = requestedIds.stream().distinct().toList();
        List<Long> currentIds = vivaQuestionRepository.findByVivaIdOrderByOrder(viva.getId()).stream()
                .map(vq -> vq.getQuestion().getId())
                .toList();

        if (dedupedIds.equals(currentIds)) {
            return;
        }
        if ("PUBLISHED".equals(viva.getStatus()) && attemptRepository.countByVivaId(viva.getId()) > 0) {
            throw new ConflictException("Cannot edit questions of a published viva that already has attempts");
        }
        replaceVivaQuestions(teacher, viva, dedupedIds);
    }

    private void replaceVivaQuestions(Profile teacher, Viva viva, List<Long> questionIds) {
        List<Long> deduped = questionIds.stream().distinct().toList();
        Map<Long, Question> ownedMap = deduped.isEmpty() ? Map.of()
                : questionRepository.findByIdInAndCreatedById(deduped, teacher.getId()).stream()
                .collect(Collectors.toMap(Question::getId, Function.identity()));

        for (Long qId : deduped) {
            if (!ownedMap.containsKey(qId)) {
                throw new ForbiddenException("Question " + qId + " not found or not owned by you");
            }
        }

        vivaQuestionRepository.deleteByVivaId(viva.getId());
        vivaQuestionRepository.flush();

        int order = 1;
        for (Long qId : deduped) {
            VivaQuestion vq = new VivaQuestion();
            vq.setViva(viva);
            vq.setQuestion(ownedMap.get(qId));
            vq.setQuestionOrder(order++);
            vivaQuestionRepository.save(vq);
        }
        viva.setQuestionCount(deduped.size());
        vivaRepository.save(viva);
    }

    private static void validateVivaWindow(Instant startTime, Instant endTime) {
        if (startTime != null && endTime != null && !endTime.isAfter(startTime)) {
            throw new BadRequestException("End time must be after start time");
        }
    }

    private static void validateQuestionFields(QuestionRequest r) {
        if ("MULTIPLE_CHOICE".equals(r.getQuestionType())) {
            if (!StringUtils.hasText(r.getOptionA()) || !StringUtils.hasText(r.getOptionB())) {
                throw new BadRequestException("Options A and B are required for multiple choice questions");
            }
            if (!StringUtils.hasText(r.getCorrectAnswer())) {
                throw new BadRequestException("Correct answer (A, B, C, or D) is required for multiple choice questions");
            }
            String ans = r.getCorrectAnswer().trim().toUpperCase(Locale.ROOT);
            if (!Set.of("A", "B", "C", "D").contains(ans)) {
                throw new BadRequestException("Correct answer must be A, B, C, or D");
            }
            if ("C".equals(ans) && !StringUtils.hasText(r.getOptionC())) {
                throw new BadRequestException("Option C cannot be empty if selected as correct answer");
            }
            if ("D".equals(ans) && !StringUtils.hasText(r.getOptionD())) {
                throw new BadRequestException("Option D cannot be empty if selected as correct answer");
            }
        }
    }

    private static void applyQuestionFields(Question q, QuestionRequest r, Subject subject) {
        q.setQuestionText(r.getQuestionText().trim());
        q.setSubject(subject);
        q.setQuestionType(r.getQuestionType().trim());
        q.setDifficulty(r.getDifficulty().trim());
        q.setMarks(r.getMarks());
        if ("MULTIPLE_CHOICE".equals(r.getQuestionType())) {
            q.setOptionA(trimToNull(r.getOptionA()));
            q.setOptionB(trimToNull(r.getOptionB()));
            q.setOptionC(trimToNull(r.getOptionC()));
            q.setOptionD(trimToNull(r.getOptionD()));
            q.setCorrectAnswer(r.getCorrectAnswer().trim().toUpperCase(Locale.ROOT));
        } else {
            q.setOptionA(null);
            q.setOptionB(null);
            q.setOptionC(null);
            q.setOptionD(null);
            q.setCorrectAnswer(trimToNull(r.getCorrectAnswer()));
        }
        q.setExplanation(trimToNull(r.getExplanation()));
    }

    private static void applyVivaFields(Viva v, VivaRequest r, Subject subject) {
        v.setTitle(r.getTitle().trim());
        v.setDescription(trimToNull(r.getDescription()));
        v.setSubject(subject);
        v.setStartTime(r.getStartTime());
        v.setEndTime(r.getEndTime());
        v.setDurationMinutes(r.getDurationMinutes());
        v.setDifficulty(r.getDifficulty().trim());
        v.setInstructions(trimToNull(r.getInstructions()));
    }

    private static String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }

    private static QuestionResponse toQuestionResponse(Question q) {
        return new QuestionResponse(
                q.getId(),
                q.getQuestionText(),
                q.getSubject().getId(),
                q.getSubject().getName(),
                q.getSubject().getCode(),
                q.getQuestionType(),
                q.getDifficulty(),
                q.getMarks(),
                q.getOptionA(),
                q.getOptionB(),
                q.getOptionC(),
                q.getOptionD(),
                q.getCorrectAnswer(),
                q.getExplanation(),
                q.getCreatedAt(),
                q.getUpdatedAt()
        );
    }

    private static Map<String, Object> toVivaSummaryMap(Viva v, long attemptCount) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", v.getId());
        m.put("title", v.getTitle());
        m.put("description", v.getDescription());
        m.put("subjectId", v.getSubject().getId());
        m.put("subjectName", v.getSubject().getName());
        m.put("subjectCode", v.getSubject().getCode());
        m.put("startTime", v.getStartTime());
        m.put("endTime", v.getEndTime());
        m.put("durationMinutes", v.getDurationMinutes());
        m.put("questionCount", v.getQuestionCount());
        m.put("difficulty", v.getDifficulty());
        m.put("instructions", v.getInstructions());
        m.put("status", v.getStatus());
        m.put("attemptCount", attemptCount);
        m.put("questionsEditable", !"CANCELLED".equals(v.getStatus())
                && !("PUBLISHED".equals(v.getStatus()) && attemptCount > 0));
        m.put("createdAt", v.getCreatedAt());
        m.put("updatedAt", v.getUpdatedAt());
        return m;
    }
}
