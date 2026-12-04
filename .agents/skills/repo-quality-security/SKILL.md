---
name: repo-quality-security
description: >-
  Audits code quality, security, multi-tenant isolation, and pre-push repository hygiene
  for Mi Agenda before commits, pushes, or pull requests. Use when reviewing changes,
  checking security, preparing a release/deploy, or validating what is about to be pushed.
---

# Repo Quality & Security Gate (Mi Agenda)

Use this procedure before any commit, push, PR, or deployment.

## 1. Automated Gate (Mandatory)

Run the repository validator:

```bash
just validate
```

This executes `scripts/validate-repo.sh --full`, which verifies:
- No sensitive files staged or tracked (`.env`, `.env.*.local`, `samconfig.toml`, private keys).
- No leaked credentials (AWS keys, GitHub tokens, private keys) or secret logging in `tracing::*`.
- No frontend antipatterns (`console.log`, `debugger`, unsafe UTC date slicing `toISOString().slice(0, 10)` or `new Date("YYYY-MM-DD")`).
- Backend: `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test`.
- Frontend: `npm run build` (`tsc --noEmit && vite build`).

If dependencies changed or `backend/template.yaml` was modified, also run:
```bash
just back-build
```

## 2. Security & Multi-Tenant Checklist

Review every modified file against these invariants:
- **Strict Tenant Isolation**: Every DynamoDB query/get/put/delete for appointments and clients MUST scope `PK` (and `GSI1PK`) by `user_id` (`USER#<user_id>#APPT`, `USER#<user_id>#CLIENT`). Never introduce DynamoDB `Scan`.
- **Authentication**:
  - PINs must be hashed with salted PBKDF2-HMAC-SHA256 (`auth::hash_pin`) and compared in constant time (`subtle::ConstantTimeEq`).
  - Protected endpoints must reject missing, tampered, or expired Bearer tokens with `401`.
  - Login errors must stay generic (`Usuario o PIN incorrecto.`) to avoid username enumeration.
- **CORS**: For production deployments, remind the user to set `AllowedOrigin` in SAM to their exact Cloudflare Pages URL instead of `*`.
- **No Secret Leakage**: Never log PINs, `pin_hash`, `TOKEN_SECRET`, or Authorization headers.

## 3. Product & Code Quality Checklist

- **Appointment Overlap Rule**: Active appointments (`status != cancelled`) for the same user on the same day must have at least 60 minutes separation, enforced in both backend (`models::find_conflicting_appointment`) and frontend (`utils/dates.ts` + `localAdapter.ts`).
- **iOS Safari & Desktop Accessibility**:
  - All `<input>`, `<textarea>`, and `<select>` use at least `text-[17px]`.
  - Primary touch targets are at least `min-h-[48px]`.
  - UI works cleanly on both mobile (`< lg`) and desktop (`lg+`).
- **Adapter Parity**: Any new endpoint in `httpAdapter.ts` must have matching multi-user behavior in `localAdapter.ts`.

## 4. Installing Git Hooks Locally

After initializing Git (`git init`), enable the versioned hooks once:

```bash
just hooks-install
```

- `pre-commit`: blocks sensitive files/secrets and checks `cargo fmt --check` / `npm run typecheck` on touched areas.
- `pre-push`: runs `just validate` in full before allowing a push.
