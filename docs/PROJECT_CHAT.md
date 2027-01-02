# Project chat and file archive

Sign in with a verified account and open Messages. Choose a project by customer, project title or the request code. The short code is for display. All operations use the complete server-issued room key. The dock remembers three recent conversations and keeps drafts in the mounted browser session. Closing the page discards drafts. Public demos and anonymous sessions do not access chat.

## Contacting a publisher

Choose **Get in touch** on an available project or builder profile. The dialog keeps the project and recipient visible, accepts the brief, budget and timeline, and lets signed-in clients edit prefilled contact details. The standalone inquiry route still accepts guest submissions. Check the confirmation email before expecting a reply.

After confirmation and moderation clearance, open **My requests → Message builder** or **Qualified inquiries → Reply in chat**. The dock uses the full inquiry ID, including for conversations outside its first page. The optional inquiry ID prioritizes a room within the caller’s authorized list. The project page offers **Continue chat** for a matching client conversation in the loaded list. The original brief is available above the chat and stays separate from the message history and file archive.

In the workspace demo, use **Try a sample inquiry**, confirm the simulated email, and switch between the client and builder to try both sides of the conversation. Sample replies stay in the current tab.

## Audience

* An email-confirmed, moderation-cleared project inquiry connects its developer with the active verified account matching the customer email, following the existing inquiry ownership check. Guests need that account before chat becomes available.
* Active team leads have a customer room and a separate private room. Owners, business managers and the current active assignee can participate. The client is always excluded from the internal room. Reassignment transfers access to that lead's history. A person who also has commercial management rights retains those rights.
* Membership is evaluated on each request. Active chats poll about every 3.5 seconds. Hidden tabs pause refreshes. This release sends no carrier messages.

## Files and references

Use the paperclip to attach one JPEG, PNG, PDF, DOCX or UTF-8 text file per message. Maximum size is 5 MiB per file and 500 MiB of unique bytes per discussion. The Files tab searches original uploads by filename and caption. Choose **Reference in chat** and add a comment to reuse a file in the same discussion. References retain the original bytes and do not add a second archive entry. Internal files cannot be referenced from a customer room.

PostgreSQL stores content separately from message metadata. The unique room and SHA-256 pair deduplicates retries and identical uploads within that audience. New bytes and their message commit together. The download handler rechecks membership and digest and returns an attachment with no caching. Format checks and bounded DOCX inspection do not provide antivirus scanning. Before a public rollout, decide the malware screening and retention requirements. There is no automatic purge or off-site backup job in this change.

## Operations

Apply Flyway V57 then rerun ops/database/10_permissions.sql for the target schema before starting the new API. Use the existing restricted runtime role. Include chat_blobs, chat_messages, chat_presence and the identity sequence in encrypted database backups. Restore a consistent snapshot into an isolated database and verify a sample download and its SHA-256 before recovery. Monitor storage and backup growth. Do not delete a blob while messages reference it. Roll back the application first if necessary and retain the additive schema and existing files.
