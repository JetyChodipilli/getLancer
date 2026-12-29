# Project chat and file archive

Sign in with a verified account and open Messages. Choose a project by customer, project title or the request code. The short code is for display. All operations use the complete server-issued room key. The dock remembers three recent conversations and keeps drafts in the mounted browser session. Closing the page discards drafts. Public demos and anonymous sessions do not access chat.

## Audience

* An email-confirmed, moderation-cleared project inquiry connects its developer with the active verified account matching the customer email, following the existing inquiry ownership check. Guests need that account before chat becomes available.
* Active team leads have a customer room and a separate private room. Owners, business managers and the current active assignee can participate. The client is always excluded from the internal room. Reassignment transfers access to that lead's history. A person who also has commercial management rights retains those rights.
* Membership is evaluated on each request. Active chats poll about every 3.5 seconds. Hidden tabs pause refreshes. This release sends no carrier messages.

## Files and references

Use the paperclip to attach one JPEG, PNG, PDF, DOCX or UTF-8 text file per message. Maximum size is 5 MiB per file and 500 MiB of unique bytes per discussion. The Files tab searches original uploads by filename and caption. Choose **Reference in chat** and add a comment to reuse a file in the same discussion. References retain the original bytes and do not add a second archive entry. Internal files cannot be referenced from a customer room.

PostgreSQL stores content separately from message metadata. The unique room and SHA-256 pair deduplicates retries and identical uploads within that audience. New bytes and their message commit together. The download handler rechecks membership and digest and returns an attachment with no caching. Format checks and bounded DOCX inspection do not provide antivirus scanning. Before a public rollout, decide the malware screening and retention requirements. There is no automatic purge or off-site backup job in this change.

## Operations

Apply Flyway V57 then rerun ops/database/10_permissions.sql for the target schema before starting the new API. Use the existing restricted runtime role. Include chat_blobs, chat_messages, chat_presence and the identity sequence in encrypted database backups. Restore a consistent snapshot into an isolated database and verify a sample download and its SHA-256 before recovery. Monitor storage and backup growth. Do not delete a blob while messages reference it. Roll back the application first if necessary and retain the additive schema and existing files.
