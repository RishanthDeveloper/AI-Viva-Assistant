package com.vivax.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class SubjectRequest {

    @NotBlank(message = "Subject name is required")
    @Size(max = 255, message = "Subject name must be at most 255 characters")
    private String name;

    @NotBlank(message = "Subject code is required")
    @Size(max = 100, message = "Subject code must be at most 100 characters")
    private String code;
}
