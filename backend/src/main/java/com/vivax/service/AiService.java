package com.vivax.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vivax.dto.AiHelpRequest;
import com.vivax.entity.Profile;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class AiService {

    private static final Logger log = LoggerFactory.getLogger(AiService.class);
    private static final int MAX_REQUESTS_PER_MINUTE = 20;
    private static final long WINDOW_MS = 60_000L;
    private static final int MAX_HISTORY_TURNS = 10;

    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;
    private final String knowledgeBase;
    private final Map<UUID, Deque<Long>> rateLimitBuckets = new ConcurrentHashMap<>();

    @Value("${ai.api-key:}")
    private String aiApiKey;

    @Value("${ai.model:gemini-2.0-flash}")
    private String aiModel;

    public AiService(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(15))
                .build();
        this.knowledgeBase = loadKnowledgeBase();
    }

    private String loadKnowledgeBase() {
        try {
            ClassPathResource res = new ClassPathResource("vivax-help-knowledge.md");
            return new String(res.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            log.warn("Could not load vivax-help-knowledge.md, using fallback prompt", e);
            return "You are VivaX AI Help. Answer only about the VivaX viva examination platform in short numbered steps.";
        }
    }

    public boolean isRateLimited(UUID userId) {
        long now = System.currentTimeMillis();
        Deque<Long> timestamps = rateLimitBuckets.computeIfAbsent(userId, k -> new ArrayDeque<>());
        synchronized (timestamps) {
            while (!timestamps.isEmpty() && now - timestamps.peekFirst() > WINDOW_MS) {
                timestamps.pollFirst();
            }
            if (timestamps.size() >= MAX_REQUESTS_PER_MINUTE) {
                return true;
            }
            timestamps.addLast(now);
            return false;
        }
    }

    public AiResult askHelp(Profile profile, AiHelpRequest request) {
        if (!StringUtils.hasText(aiApiKey)) {
            return new AiResult(false, HttpStatus.SERVICE_UNAVAILABLE,
                    "AI Help is not configured on the server yet (missing AI_API_KEY).");
        }

        String systemPrompt = knowledgeBase
                + "\n\nCurrent user role: " + profile.getRole().name()
                + (StringUtils.hasText(request.getPage()) ? "\nCurrent page: " + request.getPage().trim() : "");

        List<Map<String, Object>> contents = new ArrayList<>();
        if (request.getHistory() != null) {
            int start = Math.max(0, request.getHistory().size() - MAX_HISTORY_TURNS);
            for (int i = start; i < request.getHistory().size(); i++) {
                AiHelpRequest.ChatTurn turn = request.getHistory().get(i);
                if (turn == null || !StringUtils.hasText(turn.getContent())) continue;
                String geminiRole = "assistant".equalsIgnoreCase(turn.getRole()) || "model".equalsIgnoreCase(turn.getRole())
                        ? "model"
                        : "user";
                contents.add(Map.of(
                        "role", geminiRole,
                        "parts", List.of(Map.of("text", turn.getContent().trim()))
                ));
            }
        }
        contents.add(Map.of(
                "role", "user",
                "parts", List.of(Map.of("text", request.getMessage().trim()))
        ));

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("systemInstruction", Map.of("parts", List.of(Map.of("text", systemPrompt))));
        payload.put("contents", contents);
        payload.put("generationConfig", Map.of(
                "temperature", 0.2,
                "maxOutputTokens", 500
        ));

        String modelName = StringUtils.hasText(aiModel) ? aiModel.trim() : "gemini-2.0-flash";
        String url = "https://generativelanguage.googleapis.com/v1beta/models/"
                + URLEncoder.encode(modelName, StandardCharsets.UTF_8)
                + ":generateContent?key="
                + URLEncoder.encode(aiApiKey.trim(), StandardCharsets.UTF_8);

        try {
            String jsonBody = objectMapper.writeValueAsString(payload);
            HttpRequest httpReq = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(25))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(jsonBody, StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> response = httpClient.send(httpReq, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.warn("Gemini API returned HTTP {}", response.statusCode());
                return new AiResult(false, HttpStatus.BAD_GATEWAY,
                        "The AI assistant could not respond right now. Please try again in a moment.");
            }

            JsonNode root = objectMapper.readTree(response.body());
            JsonNode textNode = root.path("candidates").path(0).path("content").path("parts").path(0).path("text");
            String reply = textNode.asText("").trim();
            if (!StringUtils.hasText(reply)) {
                return new AiResult(false, HttpStatus.BAD_GATEWAY,
                        "The AI assistant returned an empty response. Please try rephrasing your question.");
            }
            return new AiResult(true, HttpStatus.OK, reply);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return new AiResult(false, HttpStatus.GATEWAY_TIMEOUT, "AI request was interrupted. Please try again.");
        } catch (Exception e) {
            log.warn("Gemini request failed: {}", e.getMessage());
            return new AiResult(false, HttpStatus.GATEWAY_TIMEOUT,
                    "AI Help timed out or could not reach the AI provider. Please try again.");
        }
    }

    public record AiResult(boolean ok, HttpStatus status, String text) {}
}
