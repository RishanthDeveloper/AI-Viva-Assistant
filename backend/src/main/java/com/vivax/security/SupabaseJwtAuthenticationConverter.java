package com.vivax.security;

import com.vivax.entity.Profile;
import com.vivax.repository.ProfileRepository;
import org.springframework.core.convert.converter.Converter;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.UUID;

@Component
public class SupabaseJwtAuthenticationConverter implements Converter<Jwt, AbstractAuthenticationToken> {

    private final ProfileRepository profileRepository;

    public SupabaseJwtAuthenticationConverter(ProfileRepository profileRepository) {
        this.profileRepository = profileRepository;
    }

    @Override
    public AbstractAuthenticationToken convert(Jwt jwt) {
        String sub = jwt.getSubject();
        if (sub == null || sub.isBlank()) {
            throw new BadCredentialsException("Token missing subject claim");
        }

        UUID userId;
        try {
            userId = UUID.fromString(sub);
        } catch (IllegalArgumentException ex) {
            throw new BadCredentialsException("Token subject is not a valid UUID");
        }

        // Role is always loaded from public.profiles, never trusted from JWT user_metadata.
        Profile profile = profileRepository.findById(userId)
                .orElseThrow(() -> new ProfileNotFoundAuthenticationException("Profile not found"));

        List<SimpleGrantedAuthority> authorities = List.of(
                new SimpleGrantedAuthority("ROLE_" + profile.getRole().name())
        );

        return new JwtAuthenticationToken(jwt, authorities, userId.toString());
    }
}
