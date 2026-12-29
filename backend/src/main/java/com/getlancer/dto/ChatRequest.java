package com.getlancer.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.util.UUID;

public final class ChatRequest {
  private ChatRequest() {}

  public record Send(@NotNull UUID nonce, @NotBlank @Size(max = 2000) String body, @Positive Long reference) {}
  public record Seen(@Positive long seq) {}
}
