package com.getlancer.inquiries;

import static com.getlancer.shared.Support.id;
import static com.getlancer.shared.Support.text;

import com.getlancer.notifications.Mail;
import com.getlancer.security.Security;
import com.getlancer.shared.ApiError;
import com.getlancer.shared.Pages;
import com.getlancer.shared.Rules;
import com.getlancer.shared.Support;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ClientInquiryService {
  final JdbcTemplate db;
  final Security security;
  final InquiryOutcomeService confirmations;
  final Mail mail;

  public ClientInquiryService(
      JdbcTemplate db, Security security, InquiryOutcomeService confirmations, Mail mail) {
    this.db = db;
    this.security = security;
    this.confirmations = confirmations;
    this.mail = mail;
  }

  Map<String, Object> client(HttpServletRequest request) {
    var user = security.principal(request);
    if (user.get("email_verified_at") == null)
      throw new ApiError(
          403, "EMAIL_NOT_VERIFIED", "Confirm your account email to view your requests.");
    return user;
  }

  Map<String, Object> owned(
      UUID id, Map<String, Object> client, boolean lock, HttpServletRequest request) {
    var rows =
        db.queryForList(
            "SELECT id,reference_product_id,developer_user_id,client_email,client_name,company_name,request_type,description,budget_band,timeline_band,current_status,email_confirmed_at,idempotency_key,request_hash,created_at,updated_at,moderation_status,moderation_reason,reported_value,reported_currency,acquisition_source FROM inquiries WHERE id=? AND client_email=?" + (lock ? " FOR UPDATE" : ""),
            id,
            client.get("email"));
    if (rows.isEmpty()) throw new ApiError(404, "NOT_FOUND", "Request not found.");
    if (lock) requireCurrentClient(client, request);
    return rows.get(0);
  }

  void requireCurrentClient(Map<String, Object> expected, HttpServletRequest request) {
    var current = client(request);
    if (!Objects.equals(expected.get("id"), current.get("id"))
        || !Objects.equals(expected.get("email"), current.get("email")))
      throw new ApiError(403, "FORBIDDEN", "Your request access changed. Reload your account.");
  }

  boolean requestedBy(UUID id, Map<String, Object> user) {
    return db.queryForObject(
            "SELECT count(*) FROM inquiries WHERE id=? AND client_email=?",
            Integer.class,
            id,
            user.get("email"))
        > 0;
  }

  public Map<String, Object> list(HttpServletRequest request) {
    var user = client(request);
    return Pages.query(
        db,
        request,
        "SELECT i.id,EXISTS(SELECT 1 FROM chat_access a WHERE a.actor=?"
            + " AND a.room='project-' || i.id) AS \"chatAvailable\",i.description,i.current_status AS status,i.moderation_status AS"
            + " \"moderationStatus\",i.budget_band AS \"budgetBand\",i.timeline_band AS"
            + " \"timelineBand\",i.updated_at AS \"updatedAt\",p.title AS"
            + " \"projectTitle\",d.display_name AS builder,EXISTS(SELECT 1 FROM reviews r WHERE"
            + " r.inquiry_id=i.id) AS \"reviewSubmitted\" FROM inquiries i JOIN products p ON"
            + " p.id=i.reference_product_id JOIN developer_profiles d ON"
            + " d.user_id=i.developer_user_id WHERE i.client_email=? ORDER BY i.updated_at"
            + " DESC,i.id",
        user.get("id"), user.get("email"));
  }

  public Map<String, Object> detail(UUID id, HttpServletRequest request) {
    var inquiry = owned(id, client(request), false, request);
    return Map.of(
        "description",
        inquiry.get("description"),
        "status",
        inquiry.get("current_status"),
        "moderationStatus",
        inquiry.get("moderation_status"),
        "events",
        db.queryForList(
            "SELECT event_type,actor_type,created_at FROM inquiry_events WHERE inquiry_id=? ORDER"
                + " BY created_at,id",
            id));
  }

  @Transactional
  public Map<String, Object> decision(
      UUID id, Map<String, Object> body, HttpServletRequest request) {
    var user = client(request);
    var inquiry = owned(id, user, true, request);
    InquiryPolicy.requireClear(inquiry);
    String kind = text(body, "kind", 1, 40), decision = text(body, "decision", 1, 10);
    if (!Set.of("HIRE_CONFIRMATION", "COMPLETION_CONFIRMATION").contains(kind)
        || !Set.of("ACCEPT", "REJECT").contains(decision))
      throw new ApiError(400, "VALIDATION_ERROR", "Choose a valid confirmation action.");
    String state = (String) inquiry.get("current_status");
    // A retry of the same accepted outcome is harmless; no second event or email.
    if (decision.equals("ACCEPT")
        && ((kind.equals("HIRE_CONFIRMATION")
                && Set.of("HIRED", "IN_PROGRESS", "COMPLETION_PENDING_CONFIRMATION", "COMPLETED")
                    .contains(state))
            || (kind.equals("COMPLETION_CONFIRMATION") && state.equals("COMPLETED"))))
      return Map.of("status", state);
    String next =
        confirmations.applyDecision(inquiry, kind, decision, "CLIENT", (UUID) user.get("id"));
    requireCurrentClient(user, request);
    return Map.of("status", next);
  }

  @Transactional
  public Map<String, Object> review(UUID id, Map<String, Object> body, HttpServletRequest request) {
    var user = client(request);
    confirmations.submitReview(owned(id, user, true, request), body);
    requireCurrentClient(user, request);
    return Map.of("ok", true, "status", "HELD_FOR_REVIEW");
  }

  @Transactional
  public Map<String, Object> resend(UUID id, HttpServletRequest request) {
    var user = client(request);
    var inquiry = owned(id, user, true, request);
    InquiryPolicy.requireClear(inquiry);
    InquiryPolicy.requireSender(db, (String) inquiry.get("client_email"));
    String kind =
        switch ((String) inquiry.get("current_status")) {
          case "EXPIRED" -> {
            db.update(
                "UPDATE inquiries SET current_status='CREATED_UNVERIFIED',updated_at=now() WHERE"
                    + " id=?",
                id);
            yield "CLIENT_INQUIRY_CONFIRMATION";
          }
          case "CREATED_UNVERIFIED" -> "CLIENT_INQUIRY_CONFIRMATION";
          case "HIRE_PENDING_CONFIRMATION" -> "HIRE_CONFIRMATION";
          case "COMPLETION_PENDING_CONFIRMATION" -> "COMPLETION_CONFIRMATION";
          case "COMPLETED" -> "REVIEW";
          default ->
              throw new ApiError(409, "INVALID_STATE_TRANSITION", "No confirmation is waiting.");
        };
    mail.token(kind, null, id, (String) inquiry.get("client_email"));
    requireCurrentClient(user, request);
    return Map.of("ok", true);
  }

  @Transactional
  public Map<String, Object> close(UUID id, HttpServletRequest request) {
    var user = client(request);
    var inquiry = owned(id, user, true, request);
    if (inquiry.get("current_status").equals("NOT_HIRED")) return Map.of("ok", true);
    InquiryPolicy.requireClear(inquiry);
    String next = Rules.transition((String) inquiry.get("current_status"), "not-hired");
    db.update("UPDATE inquiries SET current_status=?,updated_at=now() WHERE id=?", next, id);
    db.update(
        "INSERT INTO inquiry_events(id,inquiry_id,event_type,actor_type,actor_id)"
            + " VALUES(?,?,'NOT_HIRED','CLIENT',?)",
        Support.id(),
        id,
        user.get("id"));
    mail.notify(
        (UUID) inquiry.get("developer_user_id"), "Your client closed an inquiry as not hired.");
    requireCurrentClient(user, request);
    return Map.of("ok", true);
  }
}
