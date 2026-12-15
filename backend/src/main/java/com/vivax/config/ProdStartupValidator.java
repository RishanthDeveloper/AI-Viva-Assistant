package com.vivax.config;

import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

@Component
@Profile("prod")
public class ProdStartupValidator {

    @Value("${spring.datasource.url:}")
    private String dbUrl;

    @Value("${spring.datasource.username:}")
    private String dbUsername;

    @Value("${spring.datasource.password:}")
    private String dbPassword;

    @Value("${supabase.url:}")
    private String supabaseUrl;

    @PostConstruct
    public void validateProdConfig() {
        if (!StringUtils.hasText(dbUrl) || !StringUtils.hasText(dbUsername) || !StringUtils.hasText(dbPassword)) {
            throw new IllegalStateException("DB_URL, DB_USERNAME, and DB_PASSWORD must be set in prod profile");
        }
        if (!StringUtils.hasText(supabaseUrl) || !supabaseUrl.startsWith("https://")) {
            throw new IllegalStateException("SUPABASE_URL must be an https:// URL in prod profile");
        }
    }
}
