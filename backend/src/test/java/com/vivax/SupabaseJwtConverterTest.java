package com.vivax;

import com.vivax.entity.Profile;
import com.vivax.entity.Role;
import com.vivax.repository.ProfileRepository;
import com.vivax.security.ProfileNotFoundAuthenticationException;
import com.vivax.security.SupabaseJwtAuthenticationConverter;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;

import java.lang.reflect.Proxy;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SupabaseJwtConverterTest {

    private static ProfileRepository stubRepository(Map<UUID, Profile> store) {
        return (ProfileRepository) Proxy.newProxyInstance(
                ProfileRepository.class.getClassLoader(),
                new Class<?>[]{ProfileRepository.class},
                (proxy, method, args) -> {
                    if ("findById".equals(method.getName()) && args != null && args.length == 1) {
                        return Optional.ofNullable(store.get(args[0]));
                    }
                    throw new UnsupportedOperationException("Unexpected call: " + method.getName());
                }
        );
    }

    @Test
    void missingProfileThrowsProfileNotFoundException() {
        UUID userId = UUID.randomUUID();
        SupabaseJwtAuthenticationConverter converter = new SupabaseJwtAuthenticationConverter(stubRepository(Map.of()));
        Jwt jwt = Jwt.withTokenValue("tok")
                .header("alg", "ES256")
                .subject(userId.toString())
                .claim("aud", "authenticated")
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(60))
                .build();

        assertThatThrownBy(() -> converter.convert(jwt))
                .isInstanceOf(ProfileNotFoundAuthenticationException.class)
                .hasMessage("Profile not found");
    }

    @Test
    void roleAlwaysComesFromDatabaseNotUserMetadata() {
        UUID userId = UUID.randomUUID();
        Profile profile = new Profile();
        profile.setId(userId);
        profile.setEmail("student@example.com");
        profile.setFullName("Student User");
        profile.setRole(Role.STUDENT);

        SupabaseJwtAuthenticationConverter converter =
                new SupabaseJwtAuthenticationConverter(stubRepository(Map.of(userId, profile)));

        Jwt jwt = Jwt.withTokenValue("tok")
                .header("alg", "ES256")
                .subject(userId.toString())
                .claim("user_metadata", Map.of("role", "TEACHER"))
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(60))
                .build();

        AbstractAuthenticationToken auth = converter.convert(jwt);
        assertThat(auth.getAuthorities())
                .extracting(GrantedAuthority::getAuthority)
                .containsExactly("ROLE_STUDENT");
    }
}
