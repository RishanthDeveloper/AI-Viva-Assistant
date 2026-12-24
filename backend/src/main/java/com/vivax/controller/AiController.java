package com.vivax.controller;

import com.vivax.dto.AiHelpRequest;
import com.vivax.dto.ApiResponse;
import com.vivax.entity.Profile;
import com.vivax.service.AiService;
import com.vivax.service.VivaDomainHelper;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/ai")
public class AiController {

    private final VivaDomainHelper domainHelper;
    private final AiService aiService;

    public AiController(VivaDomainHelper domainHelper, AiService aiService) {
        this.domainHelper = domainHelper;
        this.aiService = aiService;
    }

    @PostMapping("/help")
    public ResponseEntity<ApiResponse> help(Authentication authentication,
                                            @Valid @RequestBody AiHelpRequest request) {
        Profile profile = domainHelper.requireProfile(authentication);
        if (aiService.isRateLimited(profile.getId())) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(new ApiResponse(false, "You're asking too fast. Please wait a minute before sending another message.", null));
        }

        AiService.AiResult result = aiService.askHelp(profile, request);
        if (!result.ok()) {
            return ResponseEntity.status(result.status())
                    .body(new ApiResponse(false, result.text(), null));
        }
        return ResponseEntity.ok(new ApiResponse(true, "AI reply generated", Map.of(
                "reply", result.text(),
                "role", profile.getRole().name()
        )));
    }
}
