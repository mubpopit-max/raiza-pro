# RAIZA PRO implementation status

Updated: 2026-12-21

This file distinguishes code committed to the repository from integrations that still require infrastructure or further implementation. A passing CI run proves schema validation, compilation, and automated tests for that commit; it does not prove production deployment or end-to-end operation against external services.

## Implemented foundations

- Flutter mobile workspace and bilingual Arabic/English application shell scaffold.
- Mobile networking layer using HTTP with access/refresh token persistence in platform secure storage; includes login/register/email verification, token refresh/retry, feed/search/community, likes, creator overview, text publishing, and signed image/video upload requests. Server base URL is supplied at build time via `RAIZA_API_BASE_URL`.
- Bilingual mobile UI baseline: login, registration and email-token verification, feed refresh, likes/comments, search results, public/private community listing and joining, community creation, text posts, image/video gallery selection and upload, optimized image display and HLS video playback, profile editing/privacy, active session management/logout, age assessment, creator analytics, admin analytics, moderator spam-review, wallet balances/history/RZC transfer, direct/group messaging, and digital marketplace listing/purchase/orders. This remains an early functional UI, not the final approved visual implementation.
- NestJS API bootstrap, strict DTO validation, Helmet, CORS allowlist, global throttling.
- PostgreSQL/Prisma identity schema and migrations.
- Email verification and password reset token flows; Argon2id password hashing.
- Access JWTs, refresh-token rotation, server-side session revocation, account-status checks.
- Profile read/update, password change, session listing and revocation APIs.
- Post data model and authenticated API for text/media posts, feed pagination, comments/replies, likes, and owner-authorized deletion.
- Follow graph with public-account follows, private-account follow requests and acceptance/rejection, follower/following lists, and privacy-aware profile access.
- Community backend foundation: public/private communities, unique slugs, owner membership, public join and private join requests, member listing, leave, request approval, member role assignment, and member removal. Owner-only control over administrator promotion/removal is enforced. Community API is authenticated and cursor-paginated.
- Feed, post, and signed-media read endpoints enforce accepted-follower access for follower-only posts and restricted-profile content.
- S3-compatible object storage adapter using MinIO locally; short-lived presigned uploads, object size/content-type/signature verification, and access-controlled signed read URLs.

## Community API baseline

- `POST /v1/communities` creates a public or private community and its owner membership.
- `GET /v1/communities` returns visible communities with cursor pagination.
- `GET /v1/communities/:communityId` returns details subject to private-community membership checks.
- `POST /v1/communities/:communityId/join` joins public communities or creates a pending request for private communities.
- `DELETE /v1/communities/:communityId/leave` leaves, except owners must transfer ownership first.
- `GET /v1/communities/:communityId/members` lists active members.
- `POST /v1/communities/:communityId/members/:memberId/approve` approves a private join request.
- `POST /v1/communities/:communityId/members/:memberId/role` assigns ADMIN/MODERATOR/MEMBER with owner/admin boundaries.
- `DELETE /v1/communities/:communityId/members/:memberId` removes a member with owner protection.
- Mobile community baseline includes listing public/accessible communities, creating a community, and sending a join request or joining a public group. Private join approvals, member management and community discussions are not yet exposed in the mobile UI.

## Discovery API baseline

- `GET /v1/discover/search?q=term&limit=10` searches public accounts, public published posts, and public communities.
- Private accounts and follower-only/private posts are excluded; post authors must be active public accounts; hidden/removed posts are excluded.
- The current implementation is bounded basic database search, not a production search index or recommendation engine. Ranking, cursor pagination, personalization, and abuse-aware ranking remain open. Mobile search UI is connected to the basic search endpoint.

## Mobile media upload baseline

- The Flutter composer can select an image or video from the gallery, request a signed object-storage upload, stream the file bytes to the signed URL, complete server-side signature/metadata verification, wait for the background processing job, and create a post referencing the ready media asset.
- A database-backed worker processes images into WebP previews/thumbnails and videos into HLS playlists with multiple bitrate/resolution renditions plus thumbnails. The HLS master/variant playlists and segments are served through authenticated API routes that re-check post visibility on each request. The dev Compose file includes a MinIO bucket initializer and media-worker service.
- The original upload is retained; optimized WebP previews and HLS renditions are generated asynchronously. Mobile image previews use signed optimized URLs, while video playback uses the protected HLS manifest and segment routes. Production performance/load testing, CDN delivery, and adaptive playback verification on physical Android/iOS devices remain outstanding.
- Uploads require a reachable API and working S3-compatible storage configuration; no production endpoint or credentials are provisioned in this repository.

## Messaging API baseline

- `POST /v1/messaging/direct` creates or reuses a direct conversation using the recipient username.
- `GET /v1/messaging/conversations` lists only conversations the signed-in user belongs to.
- `GET /v1/messaging/conversations/:id/messages` returns paginated messages after membership verification.
- `POST /v1/messaging/conversations/:id/messages` sends a text message only to a conversation member.
- `POST /v1/messaging/conversations/:id/read` updates the member read timestamp.
- Group creation and direct chat UI are implemented; message attachments, typing/presence, push notifications, message encryption beyond transport/storage protections, call UI/WebRTC media transport, and TURN infrastructure remain unimplemented. Signaling relay alone does not establish a working audio/video call.

## Marketplace API baseline\n\n- `POST /v1/marketplace/items` creates a digital listing from a ready media asset owned by the seller.\n- `GET /v1/marketplace/items` returns active listings with cursor pagination and basic text search.\n- `POST /v1/marketplace/items/:id/purchase` atomically debits buyer RZC, credits seller RZC, writes double-entry ledger records, and creates a paid order with idempotency protection.\n- `GET /v1/marketplace/orders` lists the signed-in user's purchases and sales.\n- `GET /v1/marketplace/orders/:id/download` returns a short-lived signed download URL only to the buyer of a paid order.\n- Marketplace checkout uses internal RZC only. Since no verified RZC funding/payment provider is configured, users cannot currently top up RZC through the app.\n\n## Wallet API baseline

- `GET /v1/wallet` returns RZC and RAIZA CASH balances as integer strings, with explicit unit/policy labels.
- `GET /v1/wallet/transactions` returns paginated ledger entries for the signed-in user.
- `POST /v1/wallet/transfers` transfers RZC only, atomically debits and credits user accounts, writes balanced debit/credit entries, checks available balance, and supports idempotency keys.
- There is no public endpoint to mint or top up RZC, and no RAIZA CASH deposit/withdrawal/redemption path. Payment provider settlement and legal/compliance requirements remain unimplemented.

## Current media constraints

- Images: JPEG, PNG, WebP; maximum 25 MiB.
- Videos: MP4, WebM; maximum 250 MiB.
- Upload completion validates declared MIME type, exact object size, and leading file signature before queuing background processing. The worker sets READY only after optimized renditions are stored.
- Images receive WebP previews/thumbnails and dimensions. Videos receive HLS variant playlists/segments and thumbnails, with duration/dimensions extracted. Malware scanning and automated media cleanup remain unimplemented.
- Local device uploads require S3_PUBLIC_ENDPOINT to be reachable from the phone. The API uses S3_ENDPOINT for internal object operations.

## Not yet complete

- Production deployment, managed database, production object storage, DNS/TLS, secrets management, SMTP delivery validation.
- Mobile UI flows still missing: password recovery/password change, camera capture, community member administration, full user-report queue, media editing tools, live updates for messages outside an open chat, and voice/video call UI/media transport. The direct chat UI receives live message events over Socket.IO and uses REST for send/history fallback; real-time delivery has not yet been validated against a deployed server. API client and screens have not been exercised end-to-end against a deployed server.
- Community discussion posts/feed, event scheduling, invitations, member bans, owner transfer, granular community moderation settings, and comprehensive community tests.
- Search baseline: authenticated `GET /v1/discover/search?q=...` returns public active accounts, public published posts from public active accounts, and public communities. Private profiles/posts and hidden/removed posts are excluded. This is basic database search, not yet full-text indexing, cursor pagination, ranking or personalized recommendations.
- Creator Studio baseline: authenticated `GET /v1/creator/studio/overview` returns follower/following counts, published post count, likes, comments, unique daily post views, and recent posts. Revenue remains unmeasured and is not fabricated. Feed views are privacy-checked and deduplicated per viewer/post/UTC day.
- Wallet baseline: separate `RZC` and `RAIZA_CASH` accounts with integer minor-unit balances, double-entry ledger records, authenticated balance/history endpoints, and idempotent RZC-only user transfers. RAIZA CASH deposits, withdrawals, redemption and settlement are intentionally unavailable until verified payment providers and compliance controls are integrated.
- Marketplace baseline: sellers can list ready digital media assets with RZC prices; buyers can browse, purchase with RZC through a balanced wallet ledger transaction, view orders, and request a time-limited download URL. Downloads are restricted to the paid buyer. No external payment provider, refunds, dispute workflow, platform commission, reviews, or marketplace analytics are enabled.
- Age assurance baseline: users can self-declare a 13–17 or 18+ age band without storing full birth dates; posts support ALL_AGES, TEEN_13_PLUS and ADULT_18_PLUS ratings. Feed, discovery, post detail, and media access enforce age bands. Self-declaration does not unlock adult content; ADULT_18_PLUS requires independently VERIFIED status. No external age-verification provider is connected yet.
- Automated safety triage baseline: text posts and comments are checked for repeated recent content, excessive links and extreme repeated-character patterns. High-scoring items create moderator-review flags; nothing is automatically hidden or deleted by these heuristics. Moderators can review flags and clear or hide the content through a bilingual mobile review screen. This is anti-spam triage, not AI classification of hate, violence, sexual content or misinformation.
- Admin analytics baseline: `GET /v1/admin/analytics/overview` is ADMIN-only and reports user/content/moderation/media/community/marketplace counts, automated safety flags, internal RZC and RAIZA CASH ledger balances, and age-assurance status totals. The Flutter profile exposes its bilingual dashboard only to ADMIN accounts. Ledger totals are not represented as bank or payment settlements.
- Messaging baseline: authenticated direct and group conversations, conversation list, paginated message history, send-message and mark-read endpoints. Access is checked against conversation membership; a non-member receives not-found rather than message content. An authenticated Socket.IO gateway validates access JWTs against active refresh sessions, authorizes conversation room joins, broadcasts new messages, and relays bounded WebRTC offer/answer/ICE/end signaling events. The mobile chat screen connects to this socket for incoming updates while retaining REST send/history fallback.
- Creator Studio editing tools, post scheduling and revenue analytics; live streaming; voice/video call media transport and UI.
- External payment provider integration, RAIZA CASH creator settlements, membership plan administration, subscription billing/renewals/cancellation and entitlement enforcement; live streaming infrastructure; call media transport/TURN; automated AI content moderation; independent age-verification provider; production deployment and load testing.
- Independent age-verification provider integration, automated content classification/moderation, appeals, extended audit trails, abuse detection, admin analytics.
- MFA/passkeys, account export/deletion, accessibility, performance/load testing, security review, backup/restore and observability.
- End-to-end tests against PostgreSQL and MinIO, including real upload from Android device.

## Release gate

Do not generate a release APK until all required product areas are implemented, integrated into the mobile app, and pass unit, integration, security, localization, performance, and stability checks. No placeholder or simulated flows should be presented as production-ready.
