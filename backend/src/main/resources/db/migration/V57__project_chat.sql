-- Membership is resolved on every operation. An assignee can discuss their
-- lead without receiving commercial permissions on the rest of the team.
CREATE VIEW chat_access WITH (security_invoker=true) AS
SELECT 'project-' || i.id AS room, actor.id AS actor, p.title AS project,
       CASE WHEN actor.id = c.id THEN coalesce(nullif(d.display_name,''),'Developer')
            ELSE concat_ws(' · ',i.client_name,nullif(i.company_name,'')) END AS peer,
       i.created_at AS started
FROM inquiries i JOIN products p ON p.id=i.reference_product_id
JOIN users c ON c.email=i.client_email AND c.email_verified_at IS NOT NULL AND c.account_status='ACTIVE'
JOIN users builder ON builder.id=i.developer_user_id AND builder.account_status='ACTIVE'
JOIN user_roles r ON r.user_id=builder.id AND r.role='DEVELOPER'
LEFT JOIN developer_profiles d ON d.user_id=builder.id
JOIN users actor ON actor.id IN (builder.id,c.id)
WHERE i.email_confirmed_at IS NOT NULL AND i.moderation_status='CLEAR' AND builder.id<>c.id
UNION ALL
SELECT 'lead-' || l.id,l.client_id,l.title,t.name,l.created_at
FROM team_leads l JOIN teams t ON t.id=l.team_id WHERE t.status='ACTIVE'
UNION ALL
SELECT a.kind || '-' || l.id,m.user_id,l.title,
       CASE WHEN a.kind='internal' THEN t.name ELSE coalesce(nullif(d.display_name,''),'Customer') END,l.created_at
FROM team_leads l JOIN teams t ON t.id=l.team_id AND t.status='ACTIVE'
JOIN team_members m ON m.team_id=t.id AND m.user_id<>l.client_id
JOIN users client ON client.id=l.client_id AND client.account_status='ACTIVE'
LEFT JOIN developer_profiles d ON d.user_id=l.client_id
CROSS JOIN (VALUES ('lead'),('internal')) a(kind)
WHERE (m.role IN ('OWNER','BUSINESS_MANAGER') OR m.user_id=l.assignee_id)
 AND (m.expires_at IS NULL OR m.expires_at>clock_timestamp());

CREATE TABLE chat_messages(
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 room varchar(48) NOT NULL,
 author uuid NOT NULL REFERENCES users,
 nonce uuid NOT NULL,
 body varchar(2000) NOT NULL CHECK (length(trim(body))>0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(room,author,nonce)
);
CREATE INDEX chat_history ON chat_messages(room,seq DESC);
CREATE TABLE chat_presence(
 room varchar(48) NOT NULL,
 actor uuid NOT NULL REFERENCES users,
 seen bigint NOT NULL DEFAULT 0,
 typing_until timestamptz,
 PRIMARY KEY(room,actor)
);

-- Keep binary data off the history path. PostgreSQL TOAST stores large values
-- out of line. The room boundary also scopes deduplication and retention.
CREATE TABLE chat_blobs(
 uploaded_by uuid NOT NULL REFERENCES users,
 room varchar(48) NOT NULL,
 digest char(64) NOT NULL,
 payload bytea NOT NULL CHECK (octet_length(payload) BETWEEN 1 AND 5242880),
 PRIMARY KEY(room,digest)
);
ALTER TABLE chat_messages ADD COLUMN filename varchar(160),
 ADD COLUMN source_seq bigint REFERENCES chat_messages(seq), ADD COLUMN digest char(64), ADD COLUMN bytes integer,
 ADD FOREIGN KEY(room,digest) REFERENCES chat_blobs(room,digest),
 ADD CHECK ((filename IS NULL AND digest IS NULL AND bytes IS NULL)
 OR (filename IS NOT NULL AND digest IS NOT NULL AND bytes IS NOT NULL));
CREATE INDEX chat_archive ON chat_messages(room,seq DESC) WHERE filename IS NOT NULL;
