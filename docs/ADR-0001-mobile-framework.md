# ADR-0001: Mobile application framework

- **Status:** Accepted
- **Decision date:** 2026-12-21

## Context

RAIZA PRO needs a mobile application that launches on Android first while keeping a practical path to iOS. Arabic RTL and English LTR are required from the first release. The approved futuristic brand identity must remain stable.

## Decision

Use **Flutter** for the primary mobile application. Prioritize Android for the first runnable build and keep platform-specific code isolated so iOS support can be added without redesigning the product.

## Consequences

- Shared Dart and Flutter code will serve Android and iOS.
- Localization and text direction must be tested in both Arabic and English.
- The app will use a feature-oriented structure under `lib/features` and shared foundations under `lib/core`.
- Flutter web is not assumed to replace a dedicated web product; the web strategy remains a separate architecture decision.
- Backend, database, media infrastructure, and deployment technologies remain open until separately evaluated and approved.
- The brand's approved logo, palette, composition, and visual character are product constraints; code changes must not alter them without explicit owner approval.

## Initial implementation scope

Create a minimal Flutter application foundation with centralized theme tokens, Arabic/English locale switching, and a navigation shell. This scaffold is not a claim that social, video, messaging, wallet, or live features are complete.
