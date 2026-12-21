# RAIZA PRO

**RAIZA PRO** is a global social, creator, live-streaming, messaging, and commerce platform originating in Sudan.

> **Brand promise:** Beyond Connection — أبعد من التواصل.

## Confirmed product principles

- Public project repository for transparent development; never commit passwords, API keys, signing keys, private user data, or production secrets.
- Android-first development with **Flutter**; prepare the mobile architecture for iOS and future web experiences.
- Arabic and English from the first release, with architecture ready for additional languages.
- Preserve the owner-approved futuristic visual identity. The approved logo, palette, composition, and visual character must not be changed without explicit owner approval.
- Free membership includes all essential platform capabilities. Paid memberships add optional benefits and do not lock core participation behind a paywall.
- One unified user account with optional Creator and Business modes.
- Hybrid discovery: personalized recommendations plus user-controlled feeds and discovery options.
- One unified internal virtual currency (**RAIZA COIN / RZC**) kept separate from creators' cash earnings (**RAIZA CASH**).
- General-audience content with age-based classification and appropriate safety controls.
- The advertising product is deferred to a later development phase.

## Product areas

1. Home video feed
2. Discovery and search
3. Profiles, follows, and communities
4. Creator Studio
5. Wallet and creator earnings
6. Live streaming
7. Messenger
8. Market
9. Ads platform (future phase)

## Repository structure

- `apps/mobile/` — Flutter mobile application (Android first).
- `docs/` — product foundation and architecture decisions.
- `apps/api/` — NestJS backend with PostgreSQL/Prisma identity foundation; Redis is provisioned for local development but not yet integrated.
- `docs/` — product foundation and architecture decisions.

## Development status

**Current status — foundation under active development.** Flutter mobile scaffold and NestJS identity foundation are in the repository. Account verification, password recovery, protected profile endpoints, and database migration sources have been added, but the CI build is still being validated and external SMTP/database services are not deployed. This is not a production-ready social platform. Video, discovery, live, messaging, wallet, market, moderation, administration, and release systems remain to be implemented and tested.
