# Product Foundation

## Confirmed decisions

| Area | Decision |
|---|---|
| Product | RAIZA PRO, a platform intended to compete broadly with major social platforms |
| Content policy | General-audience platform with age-based content classification |
| Priority | Excellence across all major product areas |
| Account model | One unified account with optional Creator and Business modes |
| Discovery | Hybrid recommendations with user controls |
| Creator monetization | Ads, gifts, subscriptions, paid content, brand partnerships, and extensible future sources |
| Internal currency | One unified internal currency: RAIZA COIN (RZC) |
| Creator payouts | Separate cash-earnings ledger (RAIZA CASH); not conflated with RZC |
| Membership | Free tier retains all core functions; paid tiers provide optional extras |
| Brand direction | Futuristic technology identity |
| Visual system | Approved design is the fixed reference; do not change without explicit owner approval |
| Languages | Arabic and English at first release; architecture ready for more languages |
| Ads product | Deferred to a future development phase |

## Required financial boundaries

- RZC is an internal platform balance, not automatically a public cryptocurrency or cash equivalent.
- RAIZA CASH records creator cash earnings and payout liabilities separately.
- Every wallet movement must be ledger-based, auditable, idempotent, and protected against double spending.
- Conversion, redemption, payout eligibility, fees, refunds, and regional availability require explicit product, legal, and payment-provider review before implementation.

## Safety, privacy, and trust requirements

- Age classification and age-appropriate content controls.
- Reporting, blocking, moderation queues, appeals, and enforcement audit trails.
- Privacy-by-design and data minimization.
- Strong authentication, authorization, rate limits, abuse detection, and secure session handling.
- No secrets or personal data in this public repository.
- Public source code does not mean public access to private user data or internal operational credentials.

## Visual acceptance rule

The approved futuristic RAIZA PRO identity is a product constraint. Engineers may improve responsiveness, accessibility, performance, and implementation quality, but must not change the approved logo, palette, composition, or visual character without the owner's explicit approval.

## Open architecture decision

Select and record the implementation stack before creating app and service code. Evaluate:
- Android, iOS, and web support
- Arabic RTL and English LTR
- Vertical video playback and media upload
- Real-time chat and live interaction
- Secure financial ledger
- Cost, maintainability, and developer workflow
