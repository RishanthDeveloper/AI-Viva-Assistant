package com.vivax.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class ApiResponse {
    private boolean success;
    private String message;
    private Object data;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    private PageMeta pagination;

    public ApiResponse() {}

    public ApiResponse(boolean success, String message, Object data) {
        this.success = success;
        this.message = message;
        this.data = data;
    }

    public ApiResponse(boolean success, String message, Object data, PageMeta pagination) {
        this.success = success;
        this.message = message;
        this.data = data;
        this.pagination = pagination;
    }

    public record PageMeta(
            int page,
            int size,
            long totalItems,
            int totalPages,
            boolean hasNext,
            boolean hasPrevious
    ) {
        public static PageMeta of(int page, int size, long totalItems) {
            int totalPages = totalItems == 0 ? 0 : (int) Math.ceil((double) totalItems / size);
            return new PageMeta(
                    page,
                    size,
                    totalItems,
                    totalPages,
                    page + 1 < totalPages,
                    page > 0 && totalPages > 0
            );
        }
    }
}
