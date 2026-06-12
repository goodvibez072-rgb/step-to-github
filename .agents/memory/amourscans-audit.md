---
name: AmourScans comprehensive audit fixes
description: All security bugs and enhancements applied during the full-codebase audit
---

# AmourScans Audit — Applied Fixes

## Critical Security Fixes
- **processCurrencyChange TOCTOU** (`server/storage.ts`): balance read was outside the SQLite transaction. Fixed by reading balance inside the transaction so concurrent requests can't both succeed with a stale balance.
- **Comment delete ownership bug** (`server/routes.ts`): used `getUserComment(userId)` which returns the user's most recent comment, not the comment being deleted. Fixed by adding `getCommentById(id)` and using `targetComment.userId === user.id`.
- **Duplicate Stripe webhook** (`server/routes.ts`): second `POST /api/webhooks/stripe` handler was dead code (index.ts handler fires first, raw body only available there). Removed duplicate; replaced with explanatory comment.

## Security Hardening
- **Stripe API version**: `"2024-11-20.acacia"` → `"2025-09-30.clover"` in both `server/index.ts` and `server/routes.ts`
- **Error handler crash** (`server/index.ts`): `throw err` after `res.status().json()` caused Node.js unhandled exception. Fixed with `if (!res.headersSent)` guard.
- **Email log masking** (`server/routes.ts` signup): replaced `console.log(..., email, ...)` with `email ? "PROVIDED" : null` to avoid leaking PII to logs.
- **Backup name injection** (`server/routes.ts`): sanitised with `/[^a-zA-Z0-9_-]/g` and max 64 chars before passing to `child_process.spawn`.
- **parseInt safety** (activity logs, RSS): wrapped unguarded `parseInt(req.query.limit)` with `isNaN` checks and upper bound (200) for RSS.
- **CSRF token clearance on logout** (`client/src/hooks/useAuth.ts`): calls `clearCsrfToken()` in `onSuccess` so the next mutation fetches a fresh token.

## New Infrastructure
- **`getCommentById`**: added to `IStorage` interface and `DatabaseStorage` implementation.
- **Stripe subscription events** merged into `server/index.ts` webhook: `invoice.payment_succeeded`, `customer.subscription.deleted`, `customer.subscription.updated` — these were dead code in the duplicate routes.ts handler.
- **`testMode` session field**: added to `express-session` `SessionData` declaration in `replitAuth.ts`.
- **`clearCsrfToken` export** (`client/src/lib/queryClient.ts`): thin export wrapping `invalidateCsrfCache()`.
- **AdminBattlePass route**: lazy-imported and routed at `/admin/battle-pass` in `client/src/App.tsx`.

---

## Phase 2 Deep Audit (June 11, 2026)

### Phase 1 — Upload Pipeline Fixes
- **Sharp same-file JPEG collision** (`server/utils/imageOptimizer.ts`): `optimizeImage` output `basename.jpg` equalled `inputPath` when both were in the same directory. Fixed by routing all Sharp processing through `os.tmpdir()/<uuid>/` staging dirs; files atomically `renamed` to `outputDir` only after Sharp closes all handles. Applied to both `optimizeImage` and `convertToModernFormats`.
- **Upload dirs missing 0o755 + `uploads/manga/` never created**: Replaced all scattered lazy-mkdir calls with a single consolidated initialization loop at top of `registerRoutes`. All 6 dirs created with `{ recursive: true, mode: 0o755 }` before any multer instance is constructed.
- **Invalid MIME `image/jpg`**: Removed from profile picture multer fileFilter; browsers always send `image/jpeg`.

### Phase 3 — RBAC / Comment Edit Fixes
- **Comment edit O(n) full-table scan**: Replaced `getUserComment(userId)` + `getCommentsBySeriesId("")` fallback with a direct `getCommentById(id)` + ownership check. Old path fetched all comments site-wide.

### Phase 3 — CSRF Logout Fix
- **Logout didn't clear CSRF cookie**: Added `res.clearCookie("psifi.x-csrf-token", { httpOnly: true, sameSite: "lax", path: "/", secure: ... })` right after clearing `auth.sid`. Without this the CSRF token persisted post-logout.

### Phase 2 — Analytics isNaN Guards + Purchases Cap
- **3 endpoints without isNaN guards**: `GET /api/ads/analytics/top-performers`, `GET /api/admin/monetization/purchases`, `GET /api/admin/monetization/top-packages`. All now use `!isNaN(val) && val > 0 && val <= 200` pattern.
- **Purchases default was 1000**: Changed default limit to 200, hard-capped at 200.

### Phase 5 — Janitor Protocol
- Deleted `/home/runner/workspace/amurscans/` (11MB stale nested clone).
- Deleted `/home/runner/workspace/zipFile.zip` (13MB stale archive).
- Kept `/home/runner/workspace/campus/` (project knowledge base docs — intentional).
- `better-sqlite3` native binary rebuilt: `cd node_modules/better-sqlite3 && npm run install` (requires Python in PATH via `installProgrammingLanguage`).
