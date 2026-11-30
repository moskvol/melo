# Melo — Expressive Edition: engineering contract

## Scope and architecture
- Existing React + TypeScript + Vite + Supabase project. Preserve data, hash URLs, auth, Realtime, Storage, admin roles and ownership. Bots and mini apps were intentionally retired; do not restore without approval.
- `src/design/tokens.ts`: seed color, semantic Material color roles and tone containers. `src/design/components.tsx`: shared Icon, Button, Loader, navigation, theme controls, motion and focus management. `src/design/expressive.css`: shared component/layout tokens, imported after legacy CSS during migration. Prefer these components over bespoke copies.
- Existing domain modules App.tsx, MeloNext.tsx, Extras.tsx, Security.tsx, Push.tsx, lib.ts retain server contracts. Extract cohesive modules incrementally; don't rewrite working flows for visual changes.
- Internal UI Kit: `?ui-kit=1` in dev or explicitly opted-in preview build. No real user data, no production route by default.

## Design rules
- Material 3 Expressive: color, shape, size, motion and containment support hierarchy and actions. Tonal surfaces, asymmetric selected shapes, clear grouping, compact chat rows; avoid neon, excessive shadows or glass.
- Use semantic foreground/background pairs, not hardcoded white on primary. Generate palettes using pinned official Material Color Utilities. Test contrast >= 4.5:1 for ordinary text. Google Sans Flex for display when available, Roboto Flex for Cyrillic and body, system fallback.
- Material Symbols Rounded; accessible name for icon-only buttons. Selected states use shape/label as well as color. No emoji substitutes for system actions. User emoji/stickers are content.
- Motion: spring for shape/layout, fast fade-through for transitions, ripple for user press, no artificial waits. Respect prefers-reduced-motion and local preference. Stop animations/listeners when unmounted.
- Responsive: 320–2560 CSS px, safe areas, keyboard, 44 px preferred tap target, no horizontal overflow. Compact mobile navigation, desktop rail, independent scroll areas; right details only when enough width. Use keyboard focus and Escape in dialogs.

## Security and performance
- Never use client role flags as authorization. RLS and RPC checks are authoritative; keep owner-only wallet/market operations. No service-role key in the browser or CI logs. Use private signed media URLs, do not cache private requests in SW. No destructive live migrations; review and test in isolated project first.
- Bound query sizes; escape search patterns; cancel stale requests; clean timers/subscriptions. Avoid forced scroll when reading older messages. Lazy-load media; avoid repeated linear scans in chat render. Do not claim virtualization or 60 FPS until measured.
- Respect existing limitations: no working calls or blockchain NFT; no real payments. Never introduce placeholders that claim these work.

## Checks and release
- Run npm ci, npm test, npm run typecheck, npm run build. ESLint only if configured. Verify current lockfile and dependency licenses.
- Run browser tests at 320, 390, 768, 1024, 1440, 2560; verify keyboard, themes, contrast, reduced motion, overflow and screenshots.
- Before production release manually test sign-in/OTP/2FA, two-account chat/Realtime, channels/private access, profiles, media, wallet, push and moderation on staging with authorized test accounts. Document failures/limitations.
- Keep production main untouched until checks are complete. Preview branches and draft PRs must never deploy GitHub Pages; don't merge until approved and tested.
- References: https://m3.material.io/ ; https://design.google/library/expressive-material-design-google-research ; https://github.com/material-foundation/material-color-utilities

## Android — permanent requirements
- Work on `android-edition`; preserve the existing web build, `/melo/` hash routes and Pages workflow. Native uses bundled Vite assets and root base path; never set `server.url` or allow remote WebView navigation.
- App id `space.moskvol.melo`, name Melo, Russian interface, Capacitor 8, SDK 36, min SDK 24, JDK 21. Pin dependencies/lockfile. Never sync Capacitor while Gradle is running.
- Supabase native auth storage must use the Keystore-backed AES-GCM adapter with no plaintext fallback. Disable backups. No private message SW/disk cache. Keep server RLS/MFA/ban/owner enforcement authoritative.
- Native push uses FCM; web push remains separate. Bind tokens to verified live sessions, remove on signout, validate membership/blocks/bans/expiry before dispatch. Never fake google-services.json. Firebase service account exists only in Edge Function secrets.
- Validate every deep link. Back closes overlays before navigation; restore Realtime without duplicating subscriptions, stop background animations/recording, respect system reduced motion and safe/IME insets. Request media and notification permissions on feature use.
- Preserve logo/adaptive/monochrome icons and themed launch. Use existing Expressive components and semantic tokens. No invented calls, bots or mini apps.
- Required: npm ci, npm run typecheck, npm test, npm run test:fcm, npm run build, npm run android:sync, Gradle assembleDebug. Verify native startup/insets/Back/IME/offline/resume on emulator; record actual evidence and exclusions in ANDROID_TEST_REPORT.md. Test auth/chat/admin/push on staging with permitted accounts before release.
- Signing keys/passwords and Firebase configs are gitignored. Release APK/AAB must be explicitly signed; use protected GitHub Secrets. Never auto-merge, deploy Pages, publish a production release or claim physical-device/60 FPS verification without evidence.
