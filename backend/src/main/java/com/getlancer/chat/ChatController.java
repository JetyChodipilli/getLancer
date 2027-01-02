package com.getlancer.chat;

import com.getlancer.dto.ChatRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.multipart.MultipartFile;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@PreAuthorize("@authorization.routeAllowed(authentication)")
@RestController
@RequestMapping("/api/v1/chat")
public class ChatController {
  private final ChatService service;

  public ChatController(ChatService service) {
    this.service = service;
  }

  @GetMapping("/rooms")
  public List<Map<String, Object>> rooms(@RequestParam(defaultValue = "0") int offset,
      @RequestParam(required = false) java.util.UUID inquiryId, HttpServletRequest request) {
    return service.rooms(offset, inquiryId, request);
  }

  @GetMapping("/rooms/{room}")
  public Map<String, Object> history(@PathVariable String room,
      @RequestParam(defaultValue = "9223372036854775807") long before, HttpServletRequest request) {
    return service.history(room, before, request);
  }

  @PostMapping("/rooms/{room}/messages")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void send(@PathVariable String room, @Valid @RequestBody ChatRequest.Send message,
      HttpServletRequest request) {
    service.send(room, message, request);
  }

  @PostMapping("/rooms/{room}/seen")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void seen(@PathVariable String room, @Valid @RequestBody ChatRequest.Seen read,
      HttpServletRequest request) {
    service.seen(room, read.seq(), request);
  }

  @PostMapping("/rooms/{room}/typing")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void typing(@PathVariable String room, HttpServletRequest request) {
    service.typing(room, request);
  }

  @PostMapping("/rooms/{room}/files")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void upload(@PathVariable String room, @RequestParam java.util.UUID nonce,
      @RequestParam MultipartFile file, @RequestParam(defaultValue = "") String caption,
      HttpServletRequest request) {
    service.upload(room, nonce, file, caption, request);
  }

  @GetMapping("/rooms/{room}/files")
  public List<Map<String,Object>> archive(@PathVariable String room,
      @RequestParam(defaultValue = "") String q,
      @RequestParam(defaultValue = "9223372036854775807") long before, HttpServletRequest request) {
    return service.archive(room, q, before, request);
  }

  @GetMapping("/rooms/{room}/files/{seq}")
  public ResponseEntity<byte[]> download(@PathVariable String room, @PathVariable long seq,
      HttpServletRequest request) {
    return service.download(room, seq, request);
  }
}
