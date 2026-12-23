# RAIZA PRO implementation status

Updated: 2026-12-22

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
- Follow graph with public-account follows, private-account follow requests and acceptance/rejection, follower/following lists, and privacy-aware profile access. Mobile discovery now exposes follow/unfollow and private follow-request management; profile and request screens are undergoing the newest CI verification.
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
- Mobile community baseline includes listing public/accessible communities, creating a community, sending a join request or joining a public group, and (for owners/admins) reviewing private join requests, approving members, viewing members, assigning roles, and removing members. Private join approvals and member management are now exposed through a manager-only mobile screen; discussion posts and threaded comments are also connected.

## Community discussions mobile integration (2026-12-22)

- Added bilingual Arabic/English mobile community discussion view, opened from each community card.
- The screen loads the community discussion feed, supports pull-to-refresh, and publishes text posts through the authenticated API client.
- Added API client methods for listing and creating community posts.
- Added deletion endpoint for community posts. Authors can delete their own posts; active community owners, admins, and moderators can moderate posts. Unrelated members are denied.
- Added unit tests for active-member publishing, private-community visibility, cursor pagination, author deletion, and denial of unrelated-member deletion.
- API schema/migration and mobile changes are committed. Latest CI runs for the newest commits are pending; do not mark the newest deletion changes as verified until their API CI run completes.

## Community discussions (new)

- Authenticated members with ACTIVE membership can publish text discussion posts in a community.
- Community discussion feeds are cursor-paginated and include author identity fields.
- Public communities can be read by signed-in users; private community discussions are concealed from non-members and pending applicants.
- Publishing requires active membership; merely viewing a public community does not grant posting rights.
- API CI has been triggered for the schema, migration, DTO, controller, and service changes. Do not treat this feature as verified until that run succeeds and integration tests cover PostgreSQL behavior.

## Discovery API baseline

- `GET /v1/discover/search?q=term&limit=10` searches public accounts, public published posts, and public communities.
- Private accounts and follower-only/private posts are excluded; post authors must be active public accounts; hidden/removed posts are excluded.
- The current implementation is bounded basic database search, not a production search index or recommendation engine. Ranking, cursor pagination, personalization, and abuse-aware ranking remain open. Mobile search UI is connected to the basic search endpoint; account results now open public profiles and expose follow actions.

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
- `PATCH /v1/messaging/conversations/:conversationId/messages/:messageId` edits a non-empty message only when the caller is a conversation member and the original sender; edits update `editedAt`.
- `DELETE /v1/messaging/conversations/:conversationId/messages/:messageId` soft-deletes only the caller's own message; deleted messages are excluded from conversation previews and message history.
- Group creation and direct chat UI are implemented; message attachments, typing/presence, push notifications, message encryption beyond transport/storage protections, call UI/WebRTC media transport, and TURN infrastructure remain unimplemented. Signaling relay alone does not establish a working audio/video call.

## Marketplace API baseline

- `POST /v1/marketplace/items` creates a digital listing from a ready media asset owned by the seller.
- `GET /v1/marketplace/items` returns active listings with cursor pagination and basic text search.
- `POST /v1/marketplace/items/:id/purchase` atomically debits buyer RZC, credits seller RZC, writes double-entry ledger records, and creates a paid order with idempotency protection.
- `GET /v1/marketplace/orders` lists the signed-in user's purchases and sales.
- `GET /v1/marketplace/orders/:id/download` returns a short-lived signed download URL only to the buyer of a paid order.
- Marketplace checkout uses internal RZC only. Since no verified RZC funding/payment provider is configured, users cannot currently top up RZC through the app.

## Wallet API baseline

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


## Social graph and safety mobile integration (2026-12-22)

- Added bilingual report actions to the mobile feed for posts, comment sheets for comments, and discovery account results for user accounts.
- Added a moderator report queue screen linked from the moderation area. Moderators/admins can claim a report and select a target-compatible action (hide/remove/restore post, hide/remove comment, suspend account, or dismiss report).
- Added unit coverage for published-comment report creation, hidden-comment rejection, existing-account reports, and missing-account rejection. API CI passed for commit `f8e8ce9`.
- Flutter CI passed for the report entry points and moderation queue UI through commit `3f2d511`.
- Connected discovery results to the follow graph: public profiles can be opened, followed/unfollowed, and show follower/following/post counts. Added follow request listing and accept/reject controls for private profiles.
- Follow/profile mobile changes are committed; the newest public-profile CI run is still pending. Follow request and follow-action commits have passed Flutter CI.
- Discovery now excludes the signed-in user's own account from people results so the follow action cannot be offered for the current user. The newest API workflow for this adjustment is pending.
- Added persistent account blocking with an indexed PostgreSQL relation and migration. Blocking removes follow relationships in both directions; blocked relationships prevent profile discovery and new follows. Added authenticated block/unblock/list endpoints, bilingual discovery action, and blocked-account management in profile settings. API CI passed for account-blocking service/tests (run `51155180531`, commit `9287f64`); Flutter CI passed for the block-management screen and discovery action (runs `51155234239` and `51155308972`). The follow-up change now also excludes blocked accounts from feed and discovery post results; the follow-up API CI passed for commit `4e57309` (run `51267314466`).
- Remaining social work: finish CI verification and enforce blocks across direct messaging, communities and media URLs, mute controls, notification delivery for follow events, full profile post timelines, and end-to-end privacy tests across every content surface.


## Account recovery and expanded social mobile flows (2026-12-22)

- Added mobile request-password-reset and reset-password API methods using the existing email-token endpoints.
- Added bilingual recovery UI from the sign-in screen: request a reset token, enter the token, set a new password, then return to sign-in. The backend continues to use a generic request response to avoid revealing whether an email belongs to an account.
- Added public profile pages from discovery with follow/unfollow state and post/follower/following counts.
- Added follower and following list screens, plus a private-account follow-request inbox with accept/reject actions.
- The profile implementation initially failed Flutter analysis due to one redundant local declaration; that was corrected in commit `05651da`, whose Flutter CI passed.
- Flutter CI passed for password recovery and follower/following list screens. The community administration mobile screen passed Flutter CI for commit `75bcf03`. The latest API discovery change excluding the signed-in account passed API CI.
- Password recovery delivery still depends on production SMTP configuration; no production email provider is provisioned here.

## Remaining work

- Production deployment, managed database, production object storage, DNS/TLS, secrets management, SMTP delivery validation, backup/restore and observability.
- Mobile UI: camera capture, media editing tools, live updates outside an open chat, and voice/video call media UI.
- Communities: events, invitations, member bans, owner transfer and granular community moderation settings.
- Discovery: production full-text index, ranking, cursor pagination and personalized recommendations.
- Creator Studio: editing tools, post scheduling and revenue analytics.
- Wallet/payments: RZC funding/top-up, verified payment provider integration, RAIZA CASH deposits/withdrawals and creator settlements, refunds and compliance controls.
- Marketplace: payment-provider checkout, refunds, disputes, reviews, platform fee policy and analytics.
- Memberships: database-backed subscription lifecycle, authenticated current-membership endpoint, public four-tier catalog, and mobile wallet membership display are now implemented. Paid checkout, plan pricing, provider verification/webhooks, renewals, cancellation UI and full entitlement enforcement remain disabled until commercial terms and an approved payment provider are configured.
- Age assurance: independent verification provider integration. Self-declaration is not high-assurance verification.
- Moderation: AI classification for hate, violence, sexual content and misinformation; appeals, advanced abuse detection and extended audit trails. Report submission and a moderator report queue are connected in mobile; current automated heuristics only flag likely spam for human review.
- Live streaming infrastructure and voice/video call media transport, TURN relay and full call UI. The current WebSocket signaling relay does not carry audio/video.
- MFA/passkeys, account export/deletion, accessibility, performance/load testing, security review and end-to-end tests against PostgreSQL and MinIO, including real uploads from Android devices.

## Release gate

Do not generate a release APK until all required product areas are implemented, integrated into the mobile app, and pass unit, integration, security, localization, performance, and stability checks. No placeholder or simulated flows should be presented as production-ready.

## Community comments and threaded replies (2026-12-22)

- Added a dedicated `CommunityComment` model with parent-child replies, author ownership, publication status, and indexes for post timelines and reply lookup.
- Added a PostgreSQL migration with cascading foreign keys to the community post, author, and parent comment.
- Added authenticated endpoints to create/list comments for a community post and delete a comment.
- Only ACTIVE community members may comment. Replies must target a published comment on the same post. Private-community access is checked before comment operations.
- Comment authors may delete their own comments; active community owners, admins, and moderators may moderate comments. Hidden/removed parent comments cannot receive replies.
- Added unit tests for member-only commenting, reply-parent validation, and author deletion.
- Fixed the TypeScript enum-array narrowing error in community post deletion authorization that had caused the previous API CI runs to fail. The new commit still requires CI verification.

- The Flutter community discussion screen now opens a bilingual comments/replies view from each discussion post, supports posting top-level comments and replies, and refreshes the comment list. The mobile API client includes list/create/delete community-comment methods. Mobile CI for the newest UI commit is still running.

## Message editing and deletion (2026-12-22)

- Added authenticated API routes and service operations for editing and soft-deleting a sender's own message.
- Added Flutter API client methods and a long-press action sheet on the current user's messages for edit/delete, with bilingual labels and confirmation before deletion.
- API service tests cover successful edits/deletes, attempts to modify another sender's message, non-member access, and whitespace-only edits. Latest test/build workflow must pass before marking this unit verified.
- Message attachments, delivery/read receipts UI, typing/presence, push notifications, end-to-end encryption, and real WebRTC/TURN calls remain separate release requirements.


## Membership catalog and subscription status (2026-12-23)

- Added `MembershipSubscription` persistence with FREE, PLUS, PRO_VIP and BUSINESS tiers, lifecycle states, start/end dates, provider metadata and indexed lookup.
- Added authenticated `GET /memberships/me` and public `GET /memberships/plans` endpoints. The current tier defaults to FREE and only a currently valid ACTIVE subscription is recognized.
- Added bilingual mobile API methods and a membership section in the wallet screen showing the current tier and available plans.
- No prices have been invented. Paid checkout and entitlements remain disabled: there is no configured payment provider, verified payment webhook or agreed pricing/terms. A pending or unverified payment cannot grant paid access.
- Prisma validation and initial membership API tests passed in CI; the latest combined community privacy changes and mobile wallet UI are still undergoing CI verification.


## Cross-surface block enforcement (2026-12-23)

- Community listing/detail and discussion reads now hide relationships blocked in either direction; member and join-request lists filter blocked accounts; a blocked community owner relationship makes the community unavailable.
- Signed media read URLs and every HLS playback request now check the block relationship before issuing or streaming media.
- Added API tests for blocked community access, filtered discussion results and blocked media access. API build and tests passed for the combined profile-timeline/privacy commit `4e57309` (run `51267314466`).
