package com.getlancer.chat;

import com.getlancer.dto.ChatRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.multipart.MultipartFile;
import com.getlancer.security.Security;
import com.getlancer.shared.ApiError;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ChatService {
  private final JdbcTemplate db;
  private final Security security;

  public ChatService(JdbcTemplate db, Security security) {
    this.db = db;
    this.security = security;
  }

  private UUID actor(HttpServletRequest request) {
    var user = security.principal(request);
    if (user.get("email_verified_at") == null)
      throw new ApiError(403, "EMAIL_NOT_VERIFIED", "Verify your email to use chat.");
    return (UUID) user.get("id");
  }

  private UUID requireRoom(String room, HttpServletRequest request) {
    UUID user = actor(request);
    if (!Boolean.TRUE.equals(db.queryForObject(
        "SELECT exists(SELECT 1 FROM chat_access WHERE actor=? AND room=?)",
        Boolean.class, user, room)))
      throw new ApiError(404, "NOT_FOUND", "Conversation unavailable.");
    return user;
  }

  public List<Map<String, Object>> rooms(int offset, UUID inquiryId, HttpServletRequest request) {
    return db.queryForList("""
        SELECT a.room,a.project,a.peer,
          CASE WHEN i.developer_user_id<>a.actor THEN i.reference_product_id END AS "productId",
          (SELECT count(*) FROM chat_messages m WHERE m.room=a.room
             AND m.seq>coalesce(p.seen,0) AND m.author<>a.actor) AS unread
        FROM chat_access a LEFT JOIN chat_presence p ON p.actor=a.actor AND p.room=a.room
        LEFT JOIN inquiries i ON i.id=CASE WHEN a.room LIKE 'project-%'
            THEN substring(a.room from 9)::uuid END
        WHERE a.actor=?
        ORDER BY (a.room=?) DESC,coalesce((SELECT created_at FROM chat_messages WHERE room=a.room
                           ORDER BY seq DESC LIMIT 1),a.started) DESC,a.room LIMIT 51 OFFSET ?
        """, actor(request), "project-" + inquiryId, Math.max(0, offset));
  }

  @Transactional(readOnly = true)
  public Map<String, Object> history(String room, long before, HttpServletRequest request) {
    UUID user = requireRoom(room, request);
    var messages = db.queryForList("""
        SELECT m.seq,m.source_seq AS reference,m.filename,m.bytes,m.body,m.author=? AS mine,m.created_at AS sent,
          coalesce(nullif(d.display_name,''),'Participant') AS sender
        FROM chat_messages m LEFT JOIN developer_profiles d ON d.user_id=m.author
        WHERE m.room=? AND m.seq<? ORDER BY m.seq DESC LIMIT 51
        """, user, room, before);
    boolean typing = Boolean.TRUE.equals(db.queryForObject("""
        SELECT exists(SELECT 1 FROM chat_presence p JOIN chat_access a
          ON a.room=p.room AND a.actor=p.actor WHERE p.room=? AND p.actor<>?
          AND p.typing_until>clock_timestamp())
        """, Boolean.class, room, user));
    if (room.startsWith("project-") && before == Long.MAX_VALUE) {
      // The original brief may be longer than a chat message. Read it in place
      // under the same membership check, never copy it into the message log.
      var brief = db.queryForMap("""
          SELECT i.description,i.budget_band AS "budgetBand",i.timeline_band AS "timelineBand",
                 i.request_type AS "requestType",i.developer_user_id<>a.actor AS mine
          FROM inquiries i JOIN chat_access a ON a.room='project-' || i.id
          WHERE i.id=? AND a.actor=?
          """, UUID.fromString(room.substring(8)), user);
      return Map.of("messages", messages, "typing", typing, "brief", brief);
    }
    return Map.of("messages", messages, "typing", typing);
  }

  @Transactional
  public void send(String room, ChatRequest.Send message, HttpServletRequest request) {
    UUID user = requireRoom(room, request);
    // Serialize sequence allocation so later reads cannot skip an uncommitted send.
    db.queryForList("SELECT pg_advisory_xact_lock(hashtextextended(?,0))", room);
    requireRoom(room, request);
    String text = message.body().strip();
    if (message.reference() == null) {
      db.update("""
          INSERT INTO chat_messages(room,author,nonce,body) VALUES(?,?,?,?)
          ON CONFLICT(room,author,nonce) DO NOTHING
          """, room, user, message.nonce(), text);
    } else {
      // A quote may only reuse an attachment already visible in this room.
      db.update("""
          INSERT INTO chat_messages(room,author,nonce,body,filename,digest,bytes,source_seq)
          SELECT room,?,?,?,filename,digest,bytes,seq FROM chat_messages
          WHERE room=? AND seq=? AND filename IS NOT NULL
          ON CONFLICT(room,author,nonce) DO NOTHING
          """, user, message.nonce(), text, room, message.reference());
    }
    if (!Boolean.TRUE.equals(db.queryForObject("""
        SELECT exists(SELECT 1 FROM chat_messages WHERE room=? AND author=? AND nonce=?
        AND body=? AND source_seq IS NOT DISTINCT FROM ?::bigint
        AND (digest IS NULL OR source_seq IS NOT NULL))
        """, Boolean.class,room,user,message.nonce(),text,message.reference())))
      throw new ApiError(409, "MESSAGE_CHANGED", "Check the referenced file and retry.");
    db.update("UPDATE chat_presence SET typing_until=NULL WHERE room=? AND actor=?",room,user);
  }

  public void seen(String room, long seq, HttpServletRequest request) {
    UUID user = requireRoom(room, request);
    db.update("""
        INSERT INTO chat_presence(room,actor,seen)
        SELECT room,?,seq FROM chat_messages WHERE room=? AND seq=?
        ON CONFLICT(room,actor) DO UPDATE SET seen=greatest(chat_presence.seen,excluded.seen)
        """, user, room, seq);
  }

  public void typing(String room, HttpServletRequest request) {
    UUID user = requireRoom(room, request);
    db.update("""
        INSERT INTO chat_presence(room,actor,typing_until)
        VALUES(?,?,clock_timestamp()+interval '6 seconds')
        ON CONFLICT(room,actor) DO UPDATE SET typing_until=excluded.typing_until
        """, room, user);
  }

  @Transactional
  public void upload(String room, UUID nonce, MultipartFile part, String caption,
      HttpServletRequest request) {
    UUID user = requireRoom(room,request);
    if (caption.length()>2000) throw new ApiError(422,"INVALID_CAPTION","Shorten the caption.");
    var file = ChatFile.read(part);
    String body = caption.isBlank() ? file.name() : caption.strip();
    db.queryForList("SELECT pg_advisory_xact_lock(hashtextextended(?,0))",room);
    requireRoom(room,request);
    var prior = db.queryForList(
        "SELECT digest,filename,body FROM chat_messages WHERE room=? AND author=? AND nonce=?",
        room,user,nonce);
    if (!prior.isEmpty()) {
      var row=prior.get(0);
      if (file.digest().equals(row.get("digest")) && file.name().equals(row.get("filename"))
          && body.equals(row.get("body"))) return;
      throw new ApiError(409,"MESSAGE_CHANGED","Retry with a new attachment.");
    }
    int added=db.update("""
        INSERT INTO chat_blobs(room,digest,payload,uploaded_by) VALUES(?,?,?,?)
        ON CONFLICT(room,digest) DO NOTHING
        """,room,file.digest(),file.bytes(),user);
    if (added>0 && db.queryForObject(
        "SELECT sum(octet_length(payload)) FROM chat_blobs WHERE room=?",Long.class,room)>524288000L)
      throw new ApiError(413,"ARCHIVE_FULL","This discussion has reached its 500 MB file limit.");
    db.update("""
        INSERT INTO chat_messages(room,author,nonce,body,filename,digest,bytes)
        VALUES(?,?,?,?,?,?,?)
        """,room,user,nonce,body,file.name(),file.digest(),file.bytes().length);
    db.update("UPDATE chat_presence SET typing_until=NULL WHERE room=? AND actor=?",room,user);
  }

  public List<Map<String,Object>> archive(String room,String query,long before,
      HttpServletRequest request) {
    UUID user=requireRoom(room,request);
    if (query.length()>160) throw new ApiError(422,"INVALID_SEARCH","Shorten the search.");
    return db.queryForList("""
        SELECT m.seq,m.source_seq AS reference,m.filename,m.bytes,m.body,m.author=? AS mine,m.created_at AS sent,
          coalesce(nullif(d.display_name,''),'Participant') AS sender
        FROM chat_messages m LEFT JOIN developer_profiles d ON d.user_id=m.author
        WHERE room=? AND m.seq<? AND filename IS NOT NULL AND source_seq IS NULL
          AND strpos(lower(filename || ' ' || body),lower(?))>0
        ORDER BY m.seq DESC LIMIT 51
        """,user,room,before,query.strip());
  }

  public ResponseEntity<byte[]> download(String room,long seq,HttpServletRequest request) {
    UUID user=requireRoom(room,request);
    var rows=db.queryForList("""
        SELECT b.payload,b.digest,m.filename FROM chat_messages m
        JOIN chat_blobs b ON b.room=m.room AND b.digest=m.digest
        JOIN chat_access a ON a.room=m.room AND a.actor=?
        WHERE m.room=? AND m.seq=?
        """,user,room,seq);
    if (rows.isEmpty()) throw new ApiError(404,"NOT_FOUND","File unavailable.");
    var row=rows.get(0);
    var bytes=(byte[])row.get("payload");
    if (!ChatFile.hash(bytes).equals(row.get("digest")))
      throw new ApiError(409,"INTEGRITY_ERROR","File integrity check failed.");
    var disposition=org.springframework.http.ContentDisposition.attachment()
        .filename((String)row.get("filename"),java.nio.charset.StandardCharsets.UTF_8).build();
    return ResponseEntity.ok().header("Content-Disposition",disposition.toString())
        .header("Cache-Control","private, no-store").header("X-Content-Type-Options","nosniff")
        .contentType(org.springframework.http.MediaType.APPLICATION_OCTET_STREAM).body(bytes);
  }
}
