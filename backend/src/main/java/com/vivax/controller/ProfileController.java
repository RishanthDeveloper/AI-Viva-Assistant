package com.vivax.controller;

import com.vivax.dto.ApiResponse;
import com.vivax.dto.ProfileResponse;
import com.vivax.dto.UpdateProfileRequest;
import com.vivax.entity.Profile;
import com.vivax.service.ProfileService;
import com.vivax.service.VivaDomainHelper;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/me")
public class ProfileController {

    private final VivaDomainHelper domainHelper;
    private final ProfileService profileService;

    public ProfileController(VivaDomainHelper domainHelper, ProfileService profileService) {
        this.domainHelper = domainHelper;
        this.profileService = profileService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse> getMe(Authentication authentication) {
        Profile profile = domainHelper.requireProfile(authentication);
        ProfileResponse response = profileService.getProfile(profile);
        return ResponseEntity.ok(new ApiResponse(true, "Profile fetched", response));
    }

    @PutMapping
    public ResponseEntity<ApiResponse> updateMe(Authentication authentication,
                                                @Valid @RequestBody UpdateProfileRequest request) {
        Profile profile = domainHelper.requireProfile(authentication);
        ProfileResponse response = profileService.updateProfile(profile, request);
        return ResponseEntity.ok(new ApiResponse(true, "Profile updated", response));
    }
}
