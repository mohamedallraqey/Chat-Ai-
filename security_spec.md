# Security Specification — إطار (Itar)

## 1. Data Invariants
1. **Default Deny**: Every unmatched path is strictly denied (`read, write: if false`).
2. **Owner-Only PII Isolation**: `/users/{userId}` stores `email`, `displayName`, and `photoURL`. Only the authenticated verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) can read or write their profile. Listing `/users` is strictly forbidden.
3. **Master Gate on Subcollections**: `/users/{userId}/videos/{videoId}` and `/users/{userId}/motionProjects/{projectId}` require `exists(/databases/$(database)/documents/users/$(userId))` on create/update/delete and `ownerId == request.auth.uid && ownerId == userId`.
4. **No Shadow Fields**: Create requires exact `hasAll` + `hasOnly`; update requires `affectedKeys().hasOnly(...)` combined with the full `isValid[Entity](incoming())` helper.
5. **Immutable Identity & Temporal Fields**: `uid`, `ownerId`, `taskId`, `id`, `prompt`, `resolution`, `aspectRatio` (on AI videos), and `createdAt` cannot be modified after creation. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
6. **Terminal State Locking**: Once an `AiVideoRecord` reaches `status == 'success'` or `status == 'failed'`, no further updates are permitted (only deletion by the owner is allowed).
7. **Path & Value Size Hardening**: All document IDs must satisfy `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, length 1..128) on single-document operations (`get`, `create`, `update`, `delete`). Every string field has strict `.size()` bounds. No base64 blobs are stored in Firestore.
8. **Secure List Queries**: `allow list` on subcollections explicitly enforces `resource.data.ownerId == request.auth.uid` as well as path ownership `isOwner(userId)`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-User Profile Read (PII Leak)**: User B calls `get /users/userA`. Expected: `PERMISSION_DENIED`.
2. **Unverified Email Write (Email Spoofing)**: User A with `email_verified: false` calls `set /users/userA`. Expected: `PERMISSION_DENIED`.
3. **Shadow Field Injection on Profile Create**: User A creates `/users/userA` with extra field `isAdmin: true`. Expected: `PERMISSION_DENIED`.
4. **Spoofed UID on Profile Create**: User A creates `/users/userA` with `uid: "userB"`. Expected: `PERMISSION_DENIED`.
5. **Client-Forged Timestamp**: User A creates `/users/userA/videos/task1` with `createdAt: Timestamp(2020)`. Expected: `PERMISSION_DENIED`.
6. **Orphaned Video Subcollection Write**: User A creates `/users/userA/videos/task1` before `/users/userA` exists. Expected: `PERMISSION_DENIED`.
7. **Oversized Poisoned Document ID**: User A creates `/users/userA/videos/${'a'.repeat(300)}`. Expected: `PERMISSION_DENIED`.
8. **Invalid Prompt Size / Type**: User A creates `/users/userA/videos/task2` with `prompt: 'x'.repeat(2500)`. Expected: `PERMISSION_DENIED`.
9. **Immutable Field Tampering**: User A updates `/users/userA/videos/task1` changing `prompt` or `ownerId`. Expected: `PERMISSION_DENIED`.
10. **Terminal State Reopen**: User A updates `/users/userA/videos/task1` (already `status: 'success'`) back to `status: 'pending'`. Expected: `PERMISSION_DENIED`.
11. **Value Poisoning on Update**: User A updates `/users/userA` setting `defaultResolution: "8k"`. Expected: `PERMISSION_DENIED`.
12. **Cross-User Subcollection List**: User B queries `list /users/userA/videos`. Expected: `PERMISSION_DENIED`.
