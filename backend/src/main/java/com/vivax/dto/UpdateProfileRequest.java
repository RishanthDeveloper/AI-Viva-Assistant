package com.vivax.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class UpdateProfileRequest {

    @NotBlank(message = "Full name is required")
    @Size(max = 150, message = "Full name must be at most 150 characters")
    private String fullName;

    @Size(max = 30, message = "Phone must be at most 30 characters")
    private String phone;

    @Size(max = 150, message = "Department must be at most 150 characters")
    private String department;

    @Size(max = 50, message = "Year must be at most 50 characters")
    private String year;

    @Size(max = 100, message = "Register number must be at most 100 characters")
    private String registerNumber;

    @Size(max = 150, message = "Designation must be at most 150 characters")
    private String designation;
}
