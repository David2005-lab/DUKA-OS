# Security Specification — Duka OS Enterprise Cloud Backup, Live License Lock & Multi-Device Sync

## 1. Data Invariants

1. **Ownership & PII Isolation (`/userAccounts/{userId}`)**:
   - Every `userAccounts/{userId}` document contains PII (`email`, `phone`, `shopName`) and can ONLY be read (`get`) or modified by the verified owner (`request.auth.uid == userId`) or a verified administrator (`isAdmin()`).
   - Listing `userAccounts` is strictly forbidden to regular users; ONLY a verified administrator (`isAdmin()`) may execute `list` queries on `/userAccounts`.
   - `uid`, `email`, and `createdAt` are immutable after document creation (`uid` must equal `userId` and `request.auth.uid`).

2. **Master Gate & Structural Integrity (`/userAccounts/{userId}/backupModules/{moduleId}`)**:
   - A `BackupModule` document cannot exist without its parent `/userAccounts/{userId}` document.
   - `items` is strictly bounded (`items.size() <= 500`) and `config` is bounded (`config.keys().size() <= 40`).

3. **Zero-PII Live License Status (`/licenseStatuses/{keyHash}`) & Admin Registry (`/issuedLicenses/{licenseId}`)**:
   - `/issuedLicenses/{licenseId}` holds PII (`clientEmail`, `customerPhone`) and remains strictly `isAdmin()`-only.
   - `/licenseStatuses/{keyHash}` contains ZERO PII (no email, phone, or client name) and is keyed by the unguessable 64-character SHA-256 hash of the activation key (`^[a-fA-F0-9]{64}$`).
   - Non-admin terminals may only execute single-document `get` on their exact `keyHash`; `list` queries on `/licenseStatuses` are strictly restricted to `isAdmin()`.
   - Only `isAdmin()` may create, update, or revoke `/licenseStatuses/{keyHash}`.

4. **Multi-Device Shared Shop Master Gate (`/shops/{shopId}` & subcollections)**:
   - `/shops/{shopId}` is owned by `ownerUid == request.auth.uid` (verified email required).
   - Staff members (`/shops/{shopId}/members/{memberId}`) can ONLY join if `memberId == request.auth.uid` AND either:
     (a) they are the shop owner (`role == 'Owner'`, `inviteId == 'owner'`), OR
     (b) they reference an active `/shops/{shopId}/invites/{inviteId}` whose `invitedEmail == request.auth.token.email` and `role` matches the invite's `role` (no self-escalation to Owner/Manager).
   - Real-time data modules (`/shops/{shopId}/modules/{moduleId}`) enforce the Master Gate: only verified existing members in `/shops/{shopId}/members/$(request.auth.uid)` or the shop owner may read or sync modules. Removing a member revokes module access synchronously.
   - CollectionGroup `invites` queries are restricted to `resource.data.invitedEmail == request.auth.token.email`.

5. **Verified Authentication & Temporal Integrity**:
   - All authenticated writes require `request.auth != null && request.auth.token.email_verified == true`.
   - `createdAt` on create and `updatedAt` on create/update must strictly equal `request.time`.

---

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Target Collection | Attack Vector | Expected Result |
|---|-------------------|---------------|-----------------|
| 1 | `/userAccounts/{userId}` | **Identity Spoofing (Create)**: User A sends `{ uid: "userB", ... }` under `/userAccounts/userA` or writes under `/userAccounts/userB`. | `PERMISSION_DENIED` |
| 2 | `/userAccounts/{userId}` | **Shadow Field Injection**: Owner includes `{ ..., isAdmin: true }` or `{ ..., ghostField: 1 }` on create or update. | `PERMISSION_DENIED` |
| 3 | `/userAccounts/{userId}` | **Unverified Email Spoofing**: Attacker signs in with token where `email == 'fredrickdavid149@gmail.com'` and `email_verified == false` and tries to list `/userAccounts`. | `PERMISSION_DENIED` |
| 4 | `/userAccounts/{userId}` | **Cross-User PII Read**: User B attempts `getDoc('/userAccounts/userA')`. | `PERMISSION_DENIED` |
| 5 | `/licenseStatuses` | **License Hash Scraping**: Non-admin authenticated user attempts `getDocs('/licenseStatuses')`. | `PERMISSION_DENIED` |
| 6 | `/licenseStatuses/{keyHash}` | **Unauthorized Un-Revoke**: Customer terminal tries to update `revoked: false` on `/licenseStatuses/{keyHash}`. | `PERMISSION_DENIED` |
| 7 | `/shops/{shopId}/members/{memberId}` | **Role Self-Escalation**: Cashier invited as `'Cashier'` submits `{ role: 'Owner', inviteId: 'inv-1' }`. | `PERMISSION_DENIED` |
| 8 | `/shops/{shopId}/invites/{inviteId}` | **Cross-Shop Invite Forgery**: Non-owner User B creates an invite inside User A's shop. | `PERMISSION_DENIED` |
| 9 | `/shops/{shopId}/modules/{moduleId}` | **Orphaned / Non-Member Sync**: Removed or uninvited user reads or writes `/shops/shop-1/modules/products`. | `PERMISSION_DENIED` |
| 10 | `/shops/{shopId}/modules/{moduleId}` | **Denial-of-Wallet Array Overflow**: Shop member submits `items` array with 501+ items or non-map elements. | `PERMISSION_DENIED` |
| 11 | `/issuedLicenses/{licenseId}` | **Value Poisoning on Update**: Caller updates `tier` with integer `999` or non-admin creates record. | `PERMISSION_DENIED` |
| 12 | `/admins/{adminId}` | **Self-Assigned Admin Role**: Non-admin User A tries to create `/admins/userA`. | `PERMISSION_DENIED` |
