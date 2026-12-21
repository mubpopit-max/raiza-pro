# ADR-0002: Backend architecture

- Status: Accepted
- Date: 2026-12-21

## Decision

RAIZA PRO uses NestJS (TypeScript) for its API, PostgreSQL as the system of record, Prisma as the database access layer, Redis for caching/rate-limit/queues, WebSocket gateways for real-time features, and S3-compatible object storage for media.

The Flutter mobile application remains an API client. Business rules and authorization live on the server; the client must never be trusted to calculate wallet balances, grant memberships, moderate content, or decide recommendation eligibility.

## Security principles

- Passwords are stored only as Argon2id hashes.
- Access tokens are short-lived; refresh sessions are revocable and rotated.
- Secrets are supplied through deployment environment variables and never committed.
- Validate all input at API boundaries and use explicit DTOs.
- Enforce authorization on every protected operation.
- Keep financial ledgers append-only and reconcile balances; never treat RZC as cash.
- Apply age-aware content controls and moderation before broad distribution.

## Deployment note

Local development may use Docker Compose. Production infrastructure, provider selection, data residency, payment rails, and operational secrets must be configured separately before launch.
