package com.vivax.dto;

import java.time.Instant;
import java.util.UUID;

public record ProfileResponse(
        UUID id,
        String fullName,
        String email,
        String role,
        String phone,
        Instant createdAt,
        StudentDetails student,
        TeacherDetails teacher
) {
    public record StudentDetails(String registerNumber, String department, String year) {}
    public record TeacherDetails(String department, String designation) {}
}
