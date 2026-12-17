# SocialSphere 2.0 Security Specification

## 1. Data Invariants
1. **PII Isolation**: Private user account data (`users/{uid}`) and settings (`user_settings/{uid}`) are readable and writable exclusively by the owning authenticated user (`request.auth.uid == uid`). Public creator profiles (`profiles/{uid}`) store zero PII (no emails, phone numbers, or addresses).
2. **Unique Username Integrity**: Claiming a username in `usernames/{username}` requires `!exists(...)` at creation and `uid == request.auth.uid` so no user can overwrite another user's handle.
3. **Author Ownership & Immutability**: Posts, short videos, comments, replies, and stories must match `authorUid == request.auth.uid` on creation, preserve `authorUid` and `createdAt` across all updates, and restrict edits/deletes strictly to the author.
4. **Atomic Counter Synchronization**: Incrementing/decrementing `likesCount`, `commentsCount`, `repliesCount`, `followersCount`, and `followingCount` must occur atomically in a single `writeBatch` alongside the corresponding `likes`, `comments`, `replies`, or `follows` document write (enforced with `existsAfter` / `!existsAfter`).
5. **Private Messaging & Notifications**: Conversations and messages are accessible solely to the two `memberUids` listed on the parent conversation document. Notifications are readable and markable as read solely by `recipientUid`. Bookmarks are readable and writable solely by `uid`.
6. **Temporal Integrity & Input Bounds**: Every `createdAt` and `updatedAt` timestamp must equal `request.time`. Every document ID must match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and every string and array field enforces strict `.size()` bounds.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on Profile**: `{ uid, username: "alice", ..., isAdmin: true }` -> Blocked by `keys().hasOnly(...)` in `isValidProfile`.
2. **Email Spoofing / Unverified Token Write**: `request.auth.token.email_verified == false` attempting `posts` create -> Blocked by `isVerifiedUser()`.
3. **Cross-User PII Read**: Authenticated User B reading `users/userA` or `user_settings/userA` -> Blocked by `isOwner(uid)`.
4. **Author Impersonation on Post**: User B creating `posts/p1` with `authorUid: "userA"` -> Blocked by `incoming().authorUid == request.auth.uid`.
5. **Unbacked Like Count Inflation**: User B updating `posts/p1` `likesCount` by `+10` or without creating `posts/p1/likes/userB` -> Blocked by `existsAfter` and `incoming().likesCount == existing().likesCount + 1`.
6. **Orphaned Comment Creation**: User creating `posts/nonexistent/comments/c1` -> Blocked by `exists(/databases/.../posts/$(postId))`.
7. **Unauthorized Post Edit**: User B updating `posts/p1` `content` owned by User A -> Blocked by `existing().authorUid == request.auth.uid`.
8. **Path ID Poisoning**: Creating `posts/` with a 500-character document ID containing `$` or `/` -> Blocked by `isValidId(postId)`.
9. **Client Timestamp Forgery**: Creating a post with `createdAt` set to a past or future client timestamp instead of `request.time` -> Blocked by `incoming().createdAt == request.time`.
10. **Conversation Eavesdropping**: User C listing or reading `conversations/userA_userB/messages` -> Blocked by Master Gate `get()` on `conversations/$(conversationId)` checking `request.auth.uid in memberUids`.
11. **Bookmark Scraping**: User B listing `bookmarks` where `uid == "userA"` -> Blocked by `allow list: if isSignedIn() && resource.data.uid == request.auth.uid`.
12. **Self-Notification / Actor Spoofing**: User A creating a notification with `actorUid: "userB"` -> Blocked by `incoming().actorUid == request.auth.uid`.
