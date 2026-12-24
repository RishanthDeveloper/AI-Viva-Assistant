package com.vivax.controller;

import com.vivax.dto.*;
import com.vivax.entity.Profile;
import com.vivax.service.TeacherService;
import com.vivax.service.VivaDomainHelper;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/teacher")
public class TeacherController {

    private final VivaDomainHelper domainHelper;
    private final TeacherService teacherService;

    public TeacherController(VivaDomainHelper domainHelper, TeacherService teacherService) {
        this.domainHelper = domainHelper;
        this.teacherService = teacherService;
    }

    @GetMapping("/dashboard")
    public ResponseEntity<ApiResponse> getDashboard(Authentication authentication) {
        Profile teacher = domainHelper.requireProfile(authentication);
        return ResponseEntity.ok(new ApiResponse(true, "Dashboard data fetched", teacherService.getDashboard(teacher)));
    }

    @GetMapping("/subjects")
    public ResponseEntity<ApiResponse> getSubjects() {
        return ResponseEntity.ok(new ApiResponse(true, "Subjects fetched", teacherService.getSubjects()));
    }

    @PostMapping("/subjects")
    public ResponseEntity<ApiResponse> createSubject(@Valid @RequestBody SubjectRequest request) {
        Map<String, Object> created = teacherService.createSubject(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse(true, "Subject created", created));
    }

    @DeleteMapping("/subjects/{id}")
    public ResponseEntity<ApiResponse> deleteSubject(@PathVariable Long id) {
        teacherService.deleteSubject(id);
        return ResponseEntity.ok(new ApiResponse(true, "Subject deleted", null));
    }

    @GetMapping("/questions")
    public ResponseEntity<ApiResponse> getQuestions(Authentication authentication,
                                                    @RequestParam(required = false) Long subjectId,
                                                    @RequestParam(defaultValue = "0") int page,
                                                    @RequestParam(defaultValue = "20") int size) {
        Profile teacher = domainHelper.requireProfile(authentication);
        List<QuestionResponse> all = teacherService.getQuestions(teacher, subjectId);
        VivaDomainHelper.PagedSlice<QuestionResponse> slice = VivaDomainHelper.paginate(all, page, size);
        return ResponseEntity.ok(new ApiResponse(true, "Questions fetched", slice.items(), slice.meta()));
    }

    @PostMapping("/questions")
    public ResponseEntity<ApiResponse> createQuestion(Authentication authentication,
                                                      @Valid @RequestBody QuestionRequest request) {
        Profile teacher = domainHelper.requireProfile(authentication);
        QuestionResponse created = teacherService.createQuestion(teacher, request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse(true, "Question created", created));
    }

    @PutMapping("/questions/{id}")
    public ResponseEntity<ApiResponse> updateQuestion(Authentication authentication,
                                                      @PathVariable Long id,
                                                      @Valid @RequestBody QuestionRequest request) {
        Profile teacher = domainHelper.requireProfile(authentication);
        return ResponseEntity.ok(new ApiResponse(true, "Question updated", teacherService.updateQuestion(teacher, id, request)));
    }

    @DeleteMapping("/questions/{id}")
    public ResponseEntity<ApiResponse> deleteQuestion(Authentication authentication, @PathVariable Long id) {
        Profile teacher = domainHelper.requireProfile(authentication);
        teacherService.deleteQuestion(teacher, id);
        return ResponseEntity.ok(new ApiResponse(true, "Question deleted", null));
    }

    @GetMapping("/vivas")
    public ResponseEntity<ApiResponse> getVivas(Authentication authentication,
                                                @RequestParam(defaultValue = "0") int page,
                                                @RequestParam(defaultValue = "20") int size) {
        Profile teacher = domainHelper.requireProfile(authentication);
        List<Map<String, Object>> all = teacherService.getVivas(teacher);
        VivaDomainHelper.PagedSlice<Map<String, Object>> slice = VivaDomainHelper.paginate(all, page, size);
        return ResponseEntity.ok(new ApiResponse(true, "Vivas fetched", slice.items(), slice.meta()));
    }

    @GetMapping("/vivas/{id}")
    public ResponseEntity<ApiResponse> getVivaDetail(Authentication authentication, @PathVariable Long id) {
        Profile teacher = domainHelper.requireProfile(authentication);
        return ResponseEntity.ok(new ApiResponse(true, "Viva fetched", teacherService.getVivaDetail(teacher, id)));
    }

    @PostMapping("/vivas")
    public ResponseEntity<ApiResponse> createViva(Authentication authentication,
                                                  @Valid @RequestBody VivaRequest request) {
        Profile teacher = domainHelper.requireProfile(authentication);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ApiResponse(true, "Viva created", teacherService.createViva(teacher, request)));
    }

    @PutMapping("/vivas/{id}")
    public ResponseEntity<ApiResponse> updateViva(Authentication authentication,
                                                  @PathVariable Long id,
                                                  @Valid @RequestBody VivaRequest request) {
        Profile teacher = domainHelper.requireProfile(authentication);
        return ResponseEntity.ok(new ApiResponse(true, "Viva updated", teacherService.updateViva(teacher, id, request)));
    }

    @PutMapping("/vivas/{id}/questions")
    public ResponseEntity<ApiResponse> updateVivaQuestions(Authentication authentication,
                                                           @PathVariable Long id,
                                                           @Valid @RequestBody VivaQuestionsUpdateRequest request) {
        Profile teacher = domainHelper.requireProfile(authentication);
        return ResponseEntity.ok(new ApiResponse(true, "Viva questions updated",
                teacherService.updateVivaQuestions(teacher, id, request)));
    }

    @PostMapping("/vivas/{id}/publish")
    public ResponseEntity<ApiResponse> publishViva(Authentication authentication, @PathVariable Long id) {
        Profile teacher = domainHelper.requireProfile(authentication);
        return ResponseEntity.ok(new ApiResponse(true, "Viva published", teacherService.publishViva(teacher, id)));
    }

    @PostMapping("/vivas/{id}/cancel")
    public ResponseEntity<ApiResponse> cancelViva(Authentication authentication, @PathVariable Long id) {
        Profile teacher = domainHelper.requireProfile(authentication);
        return ResponseEntity.ok(new ApiResponse(true, "Viva cancelled", teacherService.cancelViva(teacher, id)));
    }

    @GetMapping("/vivas/{id}/results")
    public ResponseEntity<ApiResponse> getVivaResults(Authentication authentication,
                                                      @PathVariable Long id,
                                                      @RequestParam(defaultValue = "0") int page,
                                                      @RequestParam(defaultValue = "20") int size) {
        Profile teacher = domainHelper.requireProfile(authentication);
        Map<String, Object> result = teacherService.getVivaResults(teacher, id);
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> allAttempts = (List<Map<String, Object>>) result.get("attempts");
        VivaDomainHelper.PagedSlice<Map<String, Object>> slice = VivaDomainHelper.paginate(allAttempts, page, size);
        result.put("attempts", slice.items());
        return ResponseEntity.ok(new ApiResponse(true, "Viva results fetched", result, slice.meta()));
    }

    @GetMapping("/attempts/{attemptId}")
    public ResponseEntity<ApiResponse> getAttemptDetail(Authentication authentication, @PathVariable Long attemptId) {
        Profile teacher = domainHelper.requireProfile(authentication);
        return ResponseEntity.ok(new ApiResponse(true, "Attempt fetched", teacherService.getAttemptDetail(teacher, attemptId)));
    }

    @PutMapping("/attempts/{attemptId}/grade")
    public ResponseEntity<ApiResponse> gradeAttempt(Authentication authentication,
                                                    @PathVariable Long attemptId,
                                                    @Valid @RequestBody GradeAttemptRequest request) {
        Profile teacher = domainHelper.requireProfile(authentication);
        return ResponseEntity.ok(new ApiResponse(true, "Attempt graded", teacherService.gradeAttempt(teacher, attemptId, request)));
    }
}
