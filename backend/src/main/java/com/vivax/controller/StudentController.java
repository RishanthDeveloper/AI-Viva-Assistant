package com.vivax.controller;

import com.vivax.dto.ApiResponse;
import com.vivax.dto.ResultReviewDto;
import com.vivax.dto.SaveAnswersRequest;
import com.vivax.entity.Profile;
import com.vivax.service.StudentService;
import com.vivax.service.VivaDomainHelper;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/student")
public class StudentController {

    private final VivaDomainHelper domainHelper;
    private final StudentService studentService;

    public StudentController(VivaDomainHelper domainHelper, StudentService studentService) {
        this.domainHelper = domainHelper;
        this.studentService = studentService;
    }

    @GetMapping("/dashboard")
    public ResponseEntity<ApiResponse> getDashboard(Authentication authentication) {
        Profile student = domainHelper.requireProfile(authentication);
        return ResponseEntity.ok(new ApiResponse(true, "Dashboard data fetched", studentService.getDashboard(student)));
    }

    @GetMapping("/vivas")
    public ResponseEntity<ApiResponse> getVivas(Authentication authentication,
                                                @RequestParam(defaultValue = "0") int page,
                                                @RequestParam(defaultValue = "20") int size) {
        Profile student = domainHelper.requireProfile(authentication);
        List<Map<String, Object>> all = studentService.getPublishedVivas(student);
        VivaDomainHelper.PagedSlice<Map<String, Object>> slice = VivaDomainHelper.paginate(all, page, size);
        return ResponseEntity.ok(new ApiResponse(true, "Vivas fetched", slice.items(), slice.meta()));
    }

    @PostMapping("/vivas/{id}/start")
    public ResponseEntity<ApiResponse> startViva(Authentication authentication, @PathVariable Long id) {
        Profile student = domainHelper.requireProfile(authentication);
        return ResponseEntity.ok(new ApiResponse(true, "Viva started", studentService.startOrResumeViva(student, id)));
    }

    @PutMapping("/attempts/{attemptId}/answers")
    public ResponseEntity<ApiResponse> saveAnswers(Authentication authentication,
                                                   @PathVariable Long attemptId,
                                                   @Valid @RequestBody SaveAnswersRequest request) {
        Profile student = domainHelper.requireProfile(authentication);
        return ResponseEntity.ok(new ApiResponse(true, "Answers saved", studentService.saveAnswers(student, attemptId, request)));
    }

    @PostMapping("/attempts/{attemptId}/submit")
    public ResponseEntity<ApiResponse> submitAttempt(Authentication authentication,
                                                     @PathVariable Long attemptId,
                                                     @Valid @RequestBody(required = false) SaveAnswersRequest request) {
        Profile student = domainHelper.requireProfile(authentication);
        ResultReviewDto result = studentService.submitAttempt(student, attemptId, request);
        return ResponseEntity.ok(new ApiResponse(true, "Viva submitted", result));
    }

    @GetMapping("/results")
    public ResponseEntity<ApiResponse> getResults(Authentication authentication,
                                                  @RequestParam(defaultValue = "0") int page,
                                                  @RequestParam(defaultValue = "20") int size) {
        Profile student = domainHelper.requireProfile(authentication);
        List<Map<String, Object>> all = studentService.getResults(student);
        VivaDomainHelper.PagedSlice<Map<String, Object>> slice = VivaDomainHelper.paginate(all, page, size);
        return ResponseEntity.ok(new ApiResponse(true, "Results fetched", slice.items(), slice.meta()));
    }

    @GetMapping("/results/{attemptId}")
    public ResponseEntity<ApiResponse> getResultDetail(Authentication authentication, @PathVariable Long attemptId) {
        Profile student = domainHelper.requireProfile(authentication);
        return ResponseEntity.ok(new ApiResponse(true, "Result fetched", studentService.getResultDetail(student, attemptId)));
    }
}
