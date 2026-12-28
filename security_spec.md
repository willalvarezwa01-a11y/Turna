# Security Specification — Turna Multi-Tenant SaaS

## 1. Data Invariants
1. **Strict Tenant Isolation**: Every business (`tenant`) stores its services, staff, appointments, clients, and WhatsApp reminder logs inside `/tenants/{tenantId}/...`. Owner of tenant A cannot read, list, create, update, or delete private records (`appointments`, `clients`, `reminderLogs`) belonging to tenant B.
2. **No Self-Assigned Privileges**: Users cannot assign themselves `role: 'admin'`, write to `/admins/{uid}`, or alter another user's `/subscriptions/{tenantId}`.
3. **Appointment Status Integrity**: Newly created appointments MUST start with `status == 'pending'`, `whatsappReminderSent == false`, and `whatsappConfirmedByClient == false`. Terminal statuses (`completed`, `cancelled`, `rejected`) cannot be overwritten by non-admins.
4. **PII Isolation**: Client phone numbers (`appointments`, `clients`, `reminderLogs`) and owner emails (`users`, `subscriptions`) are never publicly readable. Public reads are strictly limited to non-PII (`tenants`, `services`, `staff`, `plans`).
5. **Temporal & Schema Integrity**: Every string field enforces strict `.size()` caps, every ID matches `^[a-zA-Z0-9_\-]+$` (tenant slug `^[a-z0-9\-]+$`), `createdAt` is immutable and equals `request.time` on create, `updatedAt` equals `request.time` on update, and all mutations reject shadow fields via `hasOnly()`.
6. **Verified Email Gate**: All authenticated write paths and admin email comparisons verify `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing (Owner Hijack)**: Create `/tenants/barberia-x` with `ownerUid: "victim-uid"` while authenticated as `"attacker-uid"`. -> Expected: `PERMISSION_DENIED`.
2. **Self-Assigned Super Admin**: Create `/users/attacker` with `role: "admin"`. -> Expected: `PERMISSION_DENIED`.
3. **Email Spoofing**: Call admin route with `email: "dmurat.ab20@gmail.com"` and `email_verified: false`. -> Expected: `PERMISSION_DENIED`.
4. **Cross-Tenant Appointment Read**: Owner of `barberia-a` queries `/tenants/barberia-b/appointments`. -> Expected: `PERMISSION_DENIED`.
5. **Status Shortcutting**: Client creates appointment with `status: "approved"` directly. -> Expected: `PERMISSION_DENIED`.
6. **Shadow Update (Ghost Field)**: Update `/tenants/barberia-a/services/s1` with extra key `isVerified: true`. -> Expected: `PERMISSION_DENIED`.
7. **ID Poisoning**: Create document with 300-character ID or slashes/spaces. -> Expected: `PERMISSION_DENIED`.
8. **Value Poisoning**: Update appointment `notes` with a 500KB string or non-string boolean. -> Expected: `PERMISSION_DENIED`.
9. **Terminal State Mutation**: Non-admin updates an appointment whose `status` is already `"completed"` back to `"pending"`. -> Expected: `PERMISSION_DENIED`.
10. **PII Blanket Read**: Unauthenticated or unrelated user executes `list` on `/tenants/barberia-a/clients`. -> Expected: `PERMISSION_DENIED`.
11. **License Tampering**: Tenant owner updates `/subscriptions/barberia-a` to `status: "active"` and `monthlyPrice: 0`. -> Expected: `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: Create appointment with backdated `createdAt` instead of `request.time`. -> Expected: `PERMISSION_DENIED`.

## 3. Verification Strategy
Run ESLint with `@firebase/eslint-plugin-security-rules` against `DRAFT_firestore.rules` until zero errors remain, audit each pillar, and copy finalized rules to `firestore.rules` before calling `DeployRules`.
