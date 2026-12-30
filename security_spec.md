# Obsidian Firestore Security Specification

## Data Invariants
1. Every document lives strictly under `/users/{uid}` and is readable/writable only when `request.auth != null && request.auth.uid == uid`.
2. Users cannot read or enumerate other users' profiles, emails, playlists, listening histories, follows, notifications, or 2027 resolutions.
3. All document IDs are hardened via `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
4. Every string and list has an explicit upper `.size()` bound to prevent storage/payload exhaustion.
5. `uid`, `createdAt`, `year`, and `source`/`trackId` remain immutable after creation.
6. Client writes enforce exact key allowlists on `create` (`hasAll` + `hasOnly`) and action-based `affectedKeys().hasOnly(...)` on `update`.
7. Audio parameters are strictly bounded (`eqBands.size() == 10`, `playbackRate` in `0.5..2.0`, `reverbMix` and `volume` in `0..1`).
8. Creation/update timestamps are verified against `request.time`.

## Adversarial Test Payloads ("Dirty Dozen")
1. **Cross-user read**: Auth as `uid_b`, `get /users/uid_a` -> `PERMISSION_DENIED`.
2. **Unauthenticated read/write**: `request.auth == null`, `get /users/uid_a/playlists/p1` -> `PERMISSION_DENIED`.
3. **UID spoofing on create**: Create `/users/uid_a` with `uid: "uid_b"` -> `PERMISSION_DENIED`.
4. **Shadow/ghost field injection**: Create `/users/uid_a` with extra `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Poisoned ID**: Create `/users/uid_a/playlists/bad$id/../../../x` -> `PERMISSION_DENIED`.
6. **Oversized playlist array**: Update playlist with `tracks` length `101` -> `PERMISSION_DENIED`.
7. **Out-of-range playbackRate**: Set `playbackRate: 9.0` on `audioSettings/default` -> `PERMISSION_DENIED`.
8. **Malformed EQ array**: Set `eqBands: [0, 0]` (length 2 instead of 10) -> `PERMISSION_DENIED`.
9. **Client-forged createdAt**: Create resolution with `createdAt: Timestamp(2020-01-01)` instead of `request.time` -> `PERMISSION_DENIED`.
10. **Immutable year mutation**: Update resolution `year: 2030` -> `PERMISSION_DENIED`.
11. **Invalid theme enum**: Update user profile with `theme: "rainbow-neon"` -> `PERMISSION_DENIED`.
12. **PII collection list scraping**: Auth as `uid_b`, `list /users/uid_a/notifications` -> `PERMISSION_DENIED`.
