# RAIZA PRO API

NestJS API workspace. This service is the authority for identity, permissions, content rules, and all financial records.

## Local setup

1. Install Node.js 22+ and PostgreSQL.
2. Copy `.env.example` to `.env` and replace both JWT secrets with independent random values of at least 32 bytes.
3. Install dependencies: `npm install`.
4. Generate Prisma client: `npm run prisma:generate`.
5. Apply the initial schema in development: `npm run prisma:migrate:dev -- --name identity_sessions`.
6. Start the API: `npm run start:dev`.

## Current implementation status

- NestJS bootstrap, global DTO validation, Helmet headers, CORS allowlist, and global request throttling are wired.
- PostgreSQL/Prisma schema contains user identities and revocable refresh sessions.
- Registration stores Argon2id password hashes and creates accounts in PENDING_VERIFICATION state.
- Login is blocked until email verification activates the account.
- Refresh tokens are stored as SHA-256 digests and rotated transactionally; logout revokes a session.
- Email delivery and verification-token workflow are not implemented yet. Do not activate accounts manually in production.
- Redis, object storage, media processing, WebSocket features, full access-token guards, audit trails, and production deployment are subsequent tasks.

No production credentials belong in this public repository.
