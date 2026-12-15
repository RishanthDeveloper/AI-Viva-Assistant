package com.vivax.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

import java.util.List;

@Getter
@Setter
public class VivaQuestionsUpdateRequest {
    @NotNull(message = "questionIds list is required")
    private List<Long> questionIds;
}
