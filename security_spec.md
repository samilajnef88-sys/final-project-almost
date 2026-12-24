# FRIENDS.EXE Security Specification

## 1. Data Invariants
- `/users/{userId}` and `/users/{userId}/records/{mapId}` are strictly owned by `userId` (`request.auth.uid == userId`). No cross-user reads or writes are permitted except by verified admins.
- `/monsters/{monsterId}` is readable by all players so everyone can play against the curated monster roster, but **create, update, and delete are strictly restricted to verified admins** (`isAdmin()`).
- `/admins/{userId}` is read-only for the matching user (`request.auth.uid == userId`) and **never writable from client SDKs**.
- Every admin check on email strictly mandates `request.auth.token.email_verified == true`.
- Every create/update validates keys strictly (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update), field types, string/list size bounds, ID regex (`^[a-zA-Z0-9_\-]+$`), immutable fields (`uid`, `ownerId`, `createdBy`, `createdAt`), and server timestamps (`request.time`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Non-admin monster upload**: Regular signed-in user tries `setDoc('/monsters/evil', ...)` -> `PERMISSION_DENIED`.
2. **Unverified admin email spoof**: Attacker has `email: "sami.lajnef44@gmail.com"` with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Self-assigned admin marker**: User tries `setDoc('/admins/' + uid, ...)` -> `PERMISSION_DENIED`.
4. **Cross-user profile read**: User A calls `getDoc('/users/' + userB)` -> `PERMISSION_DENIED`.
5. **Cross-user profile write**: User A calls `updateDoc('/users/' + userB, { totalEscapes: 999 })` -> `PERMISSION_DENIED`.
6. **Shadow ghost field on user profile**: User A passes `{ ..., isAdmin: true }` -> `PERMISSION_DENIED`.
7. **Shadow ghost field on monster**: Admin passes `{ ..., backdoor: true }` -> `PERMISSION_DENIED`.
8. **Invalid graphics quality enum**: User passes `{ graphicsQuality: 'ultra_hack' }` -> `PERMISSION_DENIED`.
9. **ID poisoning**: Document ID longer than 128 chars or containing spaces/slashes -> `PERMISSION_DENIED`.
10. **Array bombing**: `soundNames` array with 15 items (`> 10`) or `unlockedLevels` with 20 items (`> 12`) -> `PERMISSION_DENIED`.
11. **Value poisoning / negative escape time**: `bestEscapeSec: -10` or string `"fast"` -> `PERMISSION_DENIED`.
12. **Client-spoofed timestamp**: `updatedAt: new Date('2099-01-01')` instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
