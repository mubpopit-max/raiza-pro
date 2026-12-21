# RAIZA PRO API

NestJS API workspace. The server is authoritative for identity, permissions, content policy, and financial records.

## Local setup

1. Install Node.js 22+ and PostgreSQL.
2. Copy `.env.example` to `.env`.
3. Set two independent cryptographically random JWT secrets, each at least 32 characters.
4. Configure SMTP host, sender, and credentials. Account verification and password recovery require working email delivery.
5. Install dependencies: `npm install`.
6. Generate Prisma client: `npm run prisma:generate`.
7. Apply migrations: `npx prisma migrate deploy` (or `npm run prisma:migrate:dev -- --name identity_core` in local development if creating a new migration).
8. Start the API: `npm run start:dev`.

A local PostgreSQL and Redis pair is available through `docker compose -f ../../docker-compose.dev.yml up -d`. Redis is provisioned but not yet wired into API features.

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
- `GET /v1/me` (Bearer access token)\n- `GET /v1/me/sessions` (Bearer access token)\n- `DELETE /v1/me/sessions/:sessionId` (Bearer access token)
- `PATCH /v1/me` (Bearer access token)
- `PATCH /v1/me/password` (Bearer access token)

## Not complete / deployment requirements

- SMTP provider and sender-domain verification must be configured and tested in the deployment environment.
- The mobile deep-link/web pages for verification and password reset are not implemented yet.
- Session/device management UI, MFA/passkeys, account deletion/export, age assurance, public profile privacy enforcement, audit log, and abuse detection remain future work.
- Redis queues/cache, object storage, media pipeline, real-time gateways, and production observability are not wired yet.
- No production database has been provisioned or migrated by this repository change.
- Do not expose SMTP credentials or JWT secrets in this public repository.
