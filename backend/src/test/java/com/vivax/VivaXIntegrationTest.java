package com.vivax;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vivax.entity.*;
import com.vivax.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class VivaXIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private ProfileRepository profileRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private TeacherRepository teacherRepository;
    @Autowired private SubjectRepository subjectRepository;
    @Autowired private QuestionRepository questionRepository;
    @Autowired private VivaRepository vivaRepository;
    @Autowired private VivaQuestionRepository vivaQuestionRepository;
    @Autowired private VivaAttemptRepository attemptRepository;
    @Autowired private StudentAnswerRepository answerRepository;

    private UUID studentId;
    private UUID otherStudentId;
    private UUID teacherId;
    private Subject subject;

    @BeforeEach
    void setUp() {
        answerRepository.deleteAll();
        attemptRepository.deleteAll();
        vivaQuestionRepository.deleteAll();
        vivaRepository.deleteAll();
        questionRepository.deleteAll();
        studentRepository.deleteAll();
        teacherRepository.deleteAll();
        profileRepository.deleteAll();
        subjectRepository.deleteAll();

        subject = new Subject();
        subject.setName("Data Visualization");
        subject.setCode("CBB1403");
        subject = subjectRepository.save(subject);

        studentId = UUID.randomUUID();
        Profile s1 = new Profile();
        s1.setId(studentId);
        s1.setFullName("Alice Student");
        s1.setEmail("alice@example.com");
        s1.setRole(Role.STUDENT);
        profileRepository.save(s1);
        Student st1 = new Student();
        st1.setProfile(s1);
        st1.setRegisterNumber("REG001");
        st1.setDepartment("CSE");
        st1.setYear("3");
        studentRepository.save(st1);

        otherStudentId = UUID.randomUUID();
        Profile s2 = new Profile();
        s2.setId(otherStudentId);
        s2.setFullName("Bob Student");
        s2.setEmail("bob@example.com");
        s2.setRole(Role.STUDENT);
        profileRepository.save(s2);
        Student st2 = new Student();
        st2.setProfile(s2);
        st2.setRegisterNumber("REG002");
        studentRepository.save(st2);

        teacherId = UUID.randomUUID();
        Profile t1 = new Profile();
        t1.setId(teacherId);
        t1.setFullName("Prof. Clara");
        t1.setEmail("clara@example.com");
        t1.setRole(Role.TEACHER);
        profileRepository.save(t1);
        Teacher tr1 = new Teacher();
        tr1.setProfile(t1);
        tr1.setDepartment("CSE");
        tr1.setDesignation("Assistant Professor");
        teacherRepository.save(tr1);
    }

    private SecurityMockMvcRequestPostProcessors.JwtRequestPostProcessor asStudent(UUID id) {
        return jwt().jwt(j -> j.subject(id.toString())).authorities(new SimpleGrantedAuthority("ROLE_STUDENT"));
    }

    private SecurityMockMvcRequestPostProcessors.JwtRequestPostProcessor asTeacher(UUID id) {
        return jwt().jwt(j -> j.subject(id.toString())).authorities(new SimpleGrantedAuthority("ROLE_TEACHER"));
    }

    @Test
    void healthIsPublicAndUnauthenticatedProtectedRouteReturns401() throws Exception {
        mockMvc.perform(get("/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));

        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));

        mockMvc.perform(options("/api/me")
                        .header("Origin", "https://rishanthdeveloper.github.io")
                        .header("Access-Control-Request-Method", "GET")
                        .header("Access-Control-Request-Headers", "Authorization,Content-Type"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "https://rishanthdeveloper.github.io"));

        mockMvc.perform(options("/api/me")
                        .header("Origin", "http://localhost:5500")
                        .header("Access-Control-Request-Method", "GET")
                        .header("Access-Control-Request-Headers", "Authorization,Content-Type"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5500"));

        mockMvc.perform(get("/api/student/dashboard"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    void roleGuardsBlockCrossRoleAccessWith403() throws Exception {
        mockMvc.perform(get("/api/teacher/dashboard").with(asStudent(studentId)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(get("/api/student/dashboard").with(asTeacher(teacherId)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    void validationErrorsReturn400WithFieldMessages() throws Exception {
        String badQuestion = objectMapper.writeValueAsString(Map.of(
                "questionText", "",
                "subjectId", subject.getId(),
                "questionType", "INVALID",
                "difficulty", "MEDIUM",
                "marks", 0
        ));

        mockMvc.perform(post("/api/teacher/questions")
                        .with(asTeacher(teacherId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(badQuestion))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.data.questionText").exists())
                .andExpect(jsonPath("$.data.questionType").exists())
                .andExpect(jsonPath("$.data.marks").exists());
    }

    @Test
    void vivaStartOutsideWindowReturns400() throws Exception {
        Profile teacher = profileRepository.findById(teacherId).orElseThrow();
        Question q = createMcqQuestion(teacher, "What is a bar chart?", "A");

        Viva futureViva = new Viva();
        futureViva.setTitle("Future Viva");
        futureViva.setSubject(subject);
        futureViva.setTeacher(teacher);
        futureViva.setStatus("PUBLISHED");
        futureViva.setDurationMinutes(30);
        futureViva.setQuestionCount(1);
        futureViva.setStartTime(Instant.now().plus(2, ChronoUnit.HOURS));
        futureViva.setEndTime(Instant.now().plus(4, ChronoUnit.HOURS));
        futureViva = vivaRepository.save(futureViva);

        VivaQuestion vq = new VivaQuestion();
        vq.setViva(futureViva);
        vq.setQuestion(q);
        vq.setQuestionOrder(1);
        vivaQuestionRepository.save(vq);

        mockMvc.perform(post("/api/student/vivas/" + futureViva.getId() + "/start")
                        .with(asStudent(studentId)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    void endToEndMcqGradingAndAttemptOwnershipEnforcement() throws Exception {
        Profile teacher = profileRepository.findById(teacherId).orElseThrow();
        Question q1 = createMcqQuestion(teacher, "Which chart shows parts of a whole?", "B");
        Question q2 = createMcqQuestion(teacher, "Which library is for Python plotting?", "A");

        Viva viva = new Viva();
        viva.setTitle("DV Midterm Viva");
        viva.setSubject(subject);
        viva.setTeacher(teacher);
        viva.setStatus("PUBLISHED");
        viva.setDurationMinutes(20);
        viva.setQuestionCount(2);
        viva.setStartTime(Instant.now().minus(1, ChronoUnit.HOURS));
        viva.setEndTime(Instant.now().plus(2, ChronoUnit.HOURS));
        viva = vivaRepository.save(viva);

        VivaQuestion vq1 = new VivaQuestion();
        vq1.setViva(viva);
        vq1.setQuestion(q1);
        vq1.setQuestionOrder(1);
        VivaQuestion vq2 = new VivaQuestion();
        vq2.setViva(viva);
        vq2.setQuestion(q2);
        vq2.setQuestionOrder(2);
        vivaQuestionRepository.saveAll(List.of(vq1, vq2));

        // 1. Student starts viva: correctAnswer must NOT be exposed
        MvcResult startResult = mockMvc.perform(post("/api/student/vivas/" + viva.getId() + "/start")
                        .with(asStudent(studentId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.attemptId").isNumber())
                .andExpect(jsonPath("$.data.questions[0].correctAnswer").doesNotExist())
                .andReturn();

        JsonNode startJson = objectMapper.readTree(startResult.getResponse().getContentAsString());
        long attemptId = startJson.path("data").path("attemptId").asLong();

        // 2. Another student CANNOT save answers or read this attempt -> 403
        String answerPayload = objectMapper.writeValueAsString(Map.of(
                "answers", List.of(
                        Map.of("questionId", q1.getId(), "selectedOption", "B"),
                        Map.of("questionId", q2.getId(), "selectedOption", "C")
                )
        ));

        mockMvc.perform(put("/api/student/attempts/" + attemptId + "/answers")
                        .with(asStudent(otherStudentId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerPayload))
                .andExpect(status().isForbidden());

        // 3. Owner student saves answers (1 right, 1 wrong -> 2/4 marks = 50%)
        mockMvc.perform(put("/api/student/attempts/" + attemptId + "/answers")
                        .with(asStudent(studentId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.savedCount").value(2));

        // 4. Owner student submits -> MCQ graded server-side
        MvcResult submitResult = mockMvc.perform(post("/api/student/attempts/" + attemptId + "/submit")
                        .with(asStudent(studentId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("SUBMITTED"))
                .andExpect(jsonPath("$.data.score").value(2.0))
                .andExpect(jsonPath("$.data.totalMarks").value(4.0))
                .andExpect(jsonPath("$.data.percentage").value(50.0))
                .andReturn();

        JsonNode submitJson = objectMapper.readTree(submitResult.getResponse().getContentAsString());
        assertThat(submitJson.path("data").path("items").get(0).path("correctAnswer").asText()).isEqualTo("B");

        // 5. Other student cannot read owner's result -> 403
        mockMvc.perform(get("/api/student/results/" + attemptId)
                        .with(asStudent(otherStudentId)))
                .andExpect(status().isForbidden());

        // 6. Teacher cannot edit questions of published viva that has attempts -> 409
        String updateQuestionsBody = objectMapper.writeValueAsString(Map.of(
                "questionIds", List.of(q1.getId())
        ));
        mockMvc.perform(put("/api/teacher/vivas/" + viva.getId() + "/questions")
                        .with(asTeacher(teacherId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateQuestionsBody))
                .andExpect(status().isConflict());
    }

    @Test
    void teacherCanCreateAndDeleteSubject() throws Exception {
        String body = objectMapper.writeValueAsString(Map.of(
                "name", "Computer Networks",
                "code", "cbb1405"
        ));

        MvcResult createRes = mockMvc.perform(post("/api/teacher/subjects")
                        .with(asTeacher(teacherId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.code").value("CBB1405"))
                .andReturn();

        long newId = objectMapper.readTree(createRes.getResponse().getContentAsString())
                .path("data").path("id").asLong();

        // Duplicate code -> 409 Conflict
        mockMvc.perform(post("/api/teacher/subjects")
                        .with(asTeacher(teacherId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isConflict());

        // Student cannot create subjects -> 403 Forbidden
        mockMvc.perform(post("/api/teacher/subjects")
                        .with(asStudent(studentId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isForbidden());

        // Delete unused subject -> 200 OK
        mockMvc.perform(delete("/api/teacher/subjects/" + newId)
                        .with(asTeacher(teacherId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    @Test
    void publishRulesAndGradingValidationAndOwnership() throws Exception {
        Profile teacher = profileRepository.findById(teacherId).orElseThrow();
        Question q1 = createMcqQuestion(teacher, "What is SQL?", "A");

        // Create DRAFT viva without questions -> cannot publish (400)
        String emptyVivaBody = objectMapper.writeValueAsString(Map.of(
                "title", "Empty Viva",
                "subjectId", subject.getId(),
                "durationMinutes", 15,
                "difficulty", "EASY"
        ));
        MvcResult emptyRes = mockMvc.perform(post("/api/teacher/vivas")
                        .with(asTeacher(teacherId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(emptyVivaBody))
                .andExpect(status().isCreated())
                .andReturn();
        long emptyVivaId = objectMapper.readTree(emptyRes.getResponse().getContentAsString())
                .path("data").path("id").asLong();

        mockMvc.perform(post("/api/teacher/vivas/" + emptyVivaId + "/publish")
                        .with(asTeacher(teacherId)))
                .andExpect(status().isBadRequest());

        // Attach question, publish -> OK, publishing again -> 400
        mockMvc.perform(put("/api/teacher/vivas/" + emptyVivaId + "/questions")
                        .with(asTeacher(teacherId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("questionIds", List.of(q1.getId())))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/teacher/vivas/" + emptyVivaId + "/publish")
                        .with(asTeacher(teacherId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("PUBLISHED"));

        mockMvc.perform(post("/api/teacher/vivas/" + emptyVivaId + "/publish")
                        .with(asTeacher(teacherId)))
                .andExpect(status().isBadRequest());

        // Student starts and submits
        MvcResult startRes = mockMvc.perform(post("/api/student/vivas/" + emptyVivaId + "/start")
                        .with(asStudent(studentId)))
                .andExpect(status().isOk())
                .andReturn();
        String startBody = startRes.getResponse().getContentAsString();
        assertThat(startBody).doesNotContain("correctAnswer").doesNotContain("Because A");

        long attemptId = objectMapper.readTree(startBody).path("data").path("attemptId").asLong();
        mockMvc.perform(post("/api/student/attempts/" + attemptId + "/submit")
                        .with(asStudent(studentId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("answers", List.of()))))
                .andExpect(status().isOk());

        // Student cannot start same viva twice -> 409 Conflict
        mockMvc.perform(post("/api/student/vivas/" + emptyVivaId + "/start")
                        .with(asStudent(studentId)))
                .andExpect(status().isConflict());

        // Out-of-range marks (> maxMarks=2 or negative) -> 400 Bad Request
        mockMvc.perform(put("/api/teacher/attempts/" + attemptId + "/grade")
                        .with(asTeacher(teacherId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "grades", List.of(Map.of("questionId", q1.getId(), "marksObtained", 99.0))
                        ))))
                .andExpect(status().isBadRequest());

        // Another teacher cannot grade this attempt -> 403 Forbidden
        UUID otherTeacherId = UUID.randomUUID();
        Profile t2 = new Profile();
        t2.setId(otherTeacherId);
        t2.setFullName("Other Teacher");
        t2.setEmail("other-teacher@example.com");
        t2.setRole(Role.TEACHER);
        profileRepository.save(t2);

        mockMvc.perform(put("/api/teacher/attempts/" + attemptId + "/grade")
                        .with(asTeacher(otherTeacherId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "grades", List.of(Map.of("questionId", q1.getId(), "marksObtained", 1.0))
                        ))))
                .andExpect(status().isForbidden());
    }

    @Test
    void studentCannotStartUnpublishedOrOutOfWindowAndAutoSubmitsOnExpiry() throws Exception {
        Profile teacher = profileRepository.findById(teacherId).orElseThrow();
        Profile student = profileRepository.findById(studentId).orElseThrow();
        Question q1 = createMcqQuestion(teacher, "What is OS?", "B");

        // DRAFT viva -> 400
        Viva draftViva = new Viva();
        draftViva.setTitle("Draft Viva");
        draftViva.setSubject(subject);
        draftViva.setTeacher(teacher);
        draftViva.setDurationMinutes(20);
        draftViva.setDifficulty("MEDIUM");
        draftViva.setStatus("DRAFT");
        draftViva.setQuestionCount(1);
        draftViva = vivaRepository.save(draftViva);
        VivaQuestion dvq = new VivaQuestion();
        dvq.setViva(draftViva);
        dvq.setQuestion(q1);
        dvq.setQuestionOrder(1);
        vivaQuestionRepository.save(dvq);

        mockMvc.perform(post("/api/student/vivas/" + draftViva.getId() + "/start")
                        .with(asStudent(studentId)))
                .andExpect(status().isBadRequest());

        // Future PUBLISHED viva -> 400
        Viva futureViva = new Viva();
        futureViva.setTitle("Future Viva");
        futureViva.setSubject(subject);
        futureViva.setTeacher(teacher);
        futureViva.setStartTime(Instant.now().plus(2, ChronoUnit.HOURS));
        futureViva.setEndTime(Instant.now().plus(3, ChronoUnit.HOURS));
        futureViva.setDurationMinutes(20);
        futureViva.setDifficulty("MEDIUM");
        futureViva.setStatus("PUBLISHED");
        futureViva.setQuestionCount(1);
        futureViva = vivaRepository.save(futureViva);
        VivaQuestion fvq = new VivaQuestion();
        fvq.setViva(futureViva);
        fvq.setQuestion(q1);
        fvq.setQuestionOrder(1);
        vivaQuestionRepository.save(fvq);

        mockMvc.perform(post("/api/student/vivas/" + futureViva.getId() + "/start")
                        .with(asStudent(studentId)))
                .andExpect(status().isBadRequest());

        // Expired IN_PROGRESS attempt auto-submits via getPublishedVivas
        Viva openViva = new Viva();
        openViva.setTitle("Timed Viva");
        openViva.setSubject(subject);
        openViva.setTeacher(teacher);
        openViva.setStartTime(Instant.now().minus(1, ChronoUnit.HOURS));
        openViva.setEndTime(Instant.now().plus(1, ChronoUnit.HOURS));
        openViva.setDurationMinutes(10);
        openViva.setDifficulty("MEDIUM");
        openViva.setStatus("PUBLISHED");
        openViva.setQuestionCount(1);
        openViva = vivaRepository.save(openViva);
        VivaQuestion ovq = new VivaQuestion();
        ovq.setViva(openViva);
        ovq.setQuestion(q1);
        ovq.setQuestionOrder(1);
        vivaQuestionRepository.save(ovq);

        VivaAttempt expiredAttempt = new VivaAttempt();
        expiredAttempt.setViva(openViva);
        expiredAttempt.setStudent(student);
        expiredAttempt.setStartedAt(Instant.now().minus(30, ChronoUnit.MINUTES));
        expiredAttempt.setStatus("IN_PROGRESS");
        attemptRepository.save(expiredAttempt);

        mockMvc.perform(get("/api/student/vivas")
                        .with(asStudent(studentId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].attemptStatus").value("AUTO_SUBMITTED"));
    }

    @Test
    void aiHelpValidationAndRateLimit() throws Exception {
        mockMvc.perform(post("/api/ai/help")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"hello\"}"))
                .andExpect(status().isUnauthorized());

        String tooLong = "a".repeat(1005);
        mockMvc.perform(post("/api/ai/help")
                        .with(asStudent(studentId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("message", tooLong))))
                .andExpect(status().isBadRequest());

        // 20 requests allowed (returns 503 because AI_API_KEY is empty in test), 21st returns 429
        String validBody = objectMapper.writeValueAsString(Map.of("message", "How do I start a viva?"));
        for (int i = 0; i < 20; i++) {
            mockMvc.perform(post("/api/ai/help")
                            .with(asStudent(studentId))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(validBody))
                    .andExpect(status().isServiceUnavailable());
        }
        mockMvc.perform(post("/api/ai/help")
                        .with(asStudent(studentId))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validBody))
                .andExpect(status().isTooManyRequests());
    }

    private Question createMcqQuestion(Profile teacher, String text, String correctOption) {
        Question q = new Question();
        q.setQuestionText(text);
        q.setSubject(subject);
        q.setCreatedBy(teacher);
        q.setQuestionType("MULTIPLE_CHOICE");
        q.setDifficulty("MEDIUM");
        q.setMarks(2);
        q.setOptionA("Option A");
        q.setOptionB("Option B");
        q.setOptionC("Option C");
        q.setOptionD("Option D");
        q.setCorrectAnswer(correctOption);
        q.setExplanation("Because " + correctOption);
        return questionRepository.save(q);
    }
}
