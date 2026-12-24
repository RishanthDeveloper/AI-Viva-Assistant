package com.vivax.dto;

import jakarta.validation.constraints.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.util.List;

@Getter
@Setter
public class VivaRequest {

    @NotBlank(message = "Title is required")
    @Size(max = 255, message = "Title must be at most 255 characters")
    private String title;

    @Size(max = 5000)
    private String description;

    @NotNull(message = "Subject is required")
    private Long subjectId;

    private Instant startTime;

    private Instant endTime;

    @Min(value = 1, message = "Duration must be at least 1 minute")
    @Max(value = 300, message = "Duration must be at most 300 minutes")
    private int durationMinutes = 30;

    @NotBlank(message = "Difficulty is required")
    @Pattern(regexp = "EASY|MEDIUM|HARD", message = "Difficulty must be EASY, MEDIUM, or HARD")
    private String difficulty = "MEDIUM";

    @Size(max = 5000)
    private String instructions;

    private List<Long> questionIds;

    @AssertTrue(message = "End time must be after start time")
    public boolean isValidWindow() {
        return startTime == null || endTime == null || endTime.isAfter(startTime);
    }
}
