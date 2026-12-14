# Planlog Firestore Security Specification

## 1. Data Invariants
1. **Owner-Only PII Isolation**: `/users/{userId}` contains user email and profile metadata and is strictly readable and writable only when `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. **Parent Existence (Master Gate)**: A `MeetingFolder` at `/users/{userId}/folders/{folderId}` cannot be created unless the parent `/users/{userId}` document exists and belongs to `request.auth.uid`.
3. **Referential Integrity on Saved Plans**: A `SavedPlan` at `/users/{userId}/plans/{planId}` cannot be created or moved unless the referenced `folderId` exists at `/users/{userId}/folders/{folderId}` and is owned by `request.auth.uid`.
4. **Immutable Ownership & Timestamps**: `uid` / `ownerId` and `createdAt` can never change after document creation. `createdAt` and `updatedAt` must always equal `request.time`.
5. **Bounded Arrays & Strings**: `memberNames` is bounded to `<= 30` items, `stages` is bounded to `1..10` items, folder `name` is `1..40` chars, `questTitle` is `1..60` chars, and all IDs match `^[a-zA-Z0-9_\\-]+$` (`<= 128` chars).

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Reading `/users/u1/folders/f1` without `request.auth` -> Denied.
2. **Cross-User PII Read**: User `u2` reading `/users/u1` -> Denied.
3. **Unverified Email Spoof**: User `u1` with `email_verified: false` creating `/users/u1/folders/f1` -> Denied.
4. **Identity Spoofing on Create**: User `u2` creating `/users/u2/folders/f1` with `ownerId: "u1"` -> Denied.
5. **Orphaned Plan (Missing Folder)**: User `u1` creating `/users/u1/plans/p1` with non-existent `folderId: "missing"` -> Denied.
6. **Shadow Field Injection**: User `u1` creating a folder with an extra field `isAdmin: true` -> Denied (`hasOnly`).
7. **ID Poisoning**: Creating `/users/u1/folders/${'a'.repeat(500)}` or invalid characters `bad/id` -> Denied (`isValidId`).
8. **Immutable Field Tampering**: Updating `createdAt` or `ownerId` on an existing `SavedPlan` -> Denied.
9. **Client Timestamp Forgery**: Creating a folder with `createdAt: Timestamp(2020-01-01)` instead of `request.time` -> Denied.
10. **Oversized Array Exhaustion**: Creating a `SavedPlan` with `stages` having 11 items or `memberNames` having 50 items -> Denied.
11. **Invalid Type Poisoning**: Updating `partySize` to `"4"` (string) or `name` to `123` (number) -> Denied (`isValidSavedPlan` / `isValidMeetingFolder`).
12. **Unscoped List Query**: User `u2` listing `/users/u1/plans` or `/users/u1/folders` -> Denied (`isOwner(userId)` + `existing().ownerId == request.auth.uid`).
