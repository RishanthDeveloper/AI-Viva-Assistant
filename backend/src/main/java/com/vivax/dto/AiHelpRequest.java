package com.vivax.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.util.List;

@Getter
@Setter
public class AiHelpRequest {

    @NotBlank(message = "Message is required")
    @Size(max = 1000, message = "Message must be at most 1000 characters")
    private String message;

    @Size(max = 20, message = "History can contain at most 20 turns")
    @Valid
    private List<ChatTurn> history;

    @Size(max = 120, message = "Page identifier is too long")
    private String page;

    @Getter
    @Setter
    public static class ChatTurn {
        @NotBlank(message = "Role is required")
        private String role;

        @NotBlank(message = "Content is required")
        @Size(max = 4000, message = "History message is too long")
        private String content;
    }
}
