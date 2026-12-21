# RAIZA PRO API

NestJS API workspace. The server is authoritative for identity, permissions, content policy, and financial records.

## Local setup

1. Install Node.js 22+ and Docker Compose.
2. Copy `.env.example` to `.env`.
3. Set two independent cryptographically random JWT secrets, each at least 32 characters.
4. Configure SMTP host, sender, and credentials. Account verification and password recovery require working email delivery.
5. Install dependencies: `npm install`.
6. Generate Prisma client: `npm run prisma:generate`.
7. Ensure MinIO is running and S3_ENDPOINT, S3_PUBLIC_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY, and S3_SECRET_KEY are correct.
8. Apply migrations: `npx prisma migrate deploy` (or `npm run prisma:migrate:dev -- --name identity_core` in local development if creating a new migration).
9. Start the API: `npm run start:dev`.

A local PostgreSQL, Redis, and MinIO object store are available through `docker compose -f ../../docker-compose.dev.yml up -d`. The MinIO console is exposed on port 9001; its development-only credentials are declared in the compose file. Redis is provisioned but not yet wired into API features. For mobile-device testing, set S3_PUBLIC_ENDPOINT to an address reachable from the device (for example, the development machine's LAN IP); the API uses S3_ENDPOINT internally.

## Implemented in this foundation

- NestJS bootstrap, Helmet security headers, CORS allowlist, strict DTO validation, and global request throttling.
- PostgreSQL/Prisma models and initial SQL migration for users, refresh sessions, verification tokens, and password-reset tokens.
- Argon2id password hashing.
- Email verification links with hashed, expiring, one-use tokens.
- Login restricted to active, verified accounts.
- Short-lived access JWTs and refresh-token rotation with server-side hashed session records.
- Logout revokes the refresh session; password reset/change revokes all refresh sessions.
- Password reset requests return a non-enumerating response.
- Protected profile read/update and password-change endpoints, plus active-session listing and per-session revocation with basic device metadata.
- Protected requests re-check account status in PostgreSQL.
- Authenticated post, feed, comment, reply, like/unlike, and owner-authorized deletion endpoints.
- S3-compatible media upload initiation using short-lived presigned PUT URLs; private MinIO bucket creation; upload completion checks object size, declared MIME type, and file signature before marking media ready; short-lived read URLs enforce owner/public-post access.
- Follow graph with accepted follows for public accounts, pending follow requests for private accounts, request acceptance/rejection, connection lists, and private-profile visibility checks.
- Feed and post access enforce follower-only visibility for restricted accounts and FOLLOWERS posts.
- User reports for posts, comments, and accounts; moderator/admin review queue; transactional hide/remove/restore post actions, hide/remove comment actions, account suspension with immediate session revocation, and moderation audit records.
- Startup rejects missing, short, or reused JWT secrets.

## API routes

- `POST /v1/auth/register`
- `POST /v1/auth/verify-email`
- `POST /v1/auth/resend-verification`
- `POST /v1/auth/login`
- `POST /v1/auth/refresh`
- `POST /v1/auth/logout`
- `POST /v1/auth/request-password-reset`
- `POST /v1/auth/reset-password`
- `GET /v1/me` (Bearer access token)
- `GET /v1/me/sessions` (Bearer access token)
- `DELETE /v1/me/sessions/:sessionId` (Bearer access token)
- `PATCH /v1/me` (Bearer access token)
- `PATCH /v1/me/password` (Bearer access token)
- `POST /v1/posts` (Bearer access token)
- `GET /v1/posts/feed` (Bearer access token; limit 1–30 and optional cursor)
- `GET /v1/posts/:postId` (Bearer access token)
- `DELETE /v1/posts/:postId` (author only)
- `POST /v1/posts/:postId/comments` (Bearer access token)
- `GET /v1/posts/:postId/comments` (Bearer access token)
- `DELETE /v1/comments/:commentId` (comment author or post author)
- `POST /v1/posts/:postId/like` (toggle like)
- `POST /v1/media/uploads` (Bearer access token; JPEG/PNG/WebP images up to 25 MiB and MP4/WebM videos up to 250 MiB)
- `POST /v1/media/:assetId/complete` (verify uploaded object before it can be attached to a post)
- `GET /v1/media/:assetId/read-url` (short-lived signed read URL)
- `GET /v1/users/:userId` (profile; private accounts are hidden from non-followers)
- `POST /v1/users/:userId/follow` and `DELETE /v1/users/:userId/follow`
- `GET /v1/users/:userId/follow-status`
- `GET /v1/users/:userId/followers` and `GET /v1/users/:userId/following`
- `GET /v1/me/follow-requests`
- `POST /v1/me/follow-requests/:followerId/accept` and `DELETE /v1/me/follow-requests/:followerId`

## Not complete / deployment requirements

- SMTP provider and sender-domain verification must be configured and tested in the deployment environment.
- The mobile deep-link/web pages for verification and password reset are not implemented yet.
- Session/device management UI, MFA/passkeys, account deletion/export, age assurance, public profile privacy enforcement, audit log, and abuse detection remain future work.
- Current media validation checks object size, declared content type, and file signature; it does not transcode video, generate thumbnails, extract duration/dimensions, virus-scan files, or perform moderation. Those pipeline stages remain future work.
- Production S3-compatible storage, public endpoint routing, bucket lifecycle/cleanup, Redis queues/cache, real-time gateways, and production observability must be configured separately.
- No production database has been provisioned or migrated by this repository change.
- Do not expose SMTP credentials or JWT secrets in this public repository.
