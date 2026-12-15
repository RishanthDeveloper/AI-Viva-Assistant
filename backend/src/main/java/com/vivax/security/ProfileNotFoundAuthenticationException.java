package com.vivax.security;

import org.springframework.security.core.AuthenticationException;

public class ProfileNotFoundAuthenticationException extends AuthenticationException {
    public ProfileNotFoundAuthenticationException(String msg) {
        super(msg);
    }
}
