import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, authFetch, db, handleFirestoreError, OperationType } from './firebase.ts';
import type {
  Bookmark,
  Comment,
  CommentReply,
  Conversation,
  Follow,
  Hashtag,
  Message,
  NotificationItem,
  Post,
  Profile,
  ShortVideo,
  Story,
  UserSettings,
} from '../types/social.ts';

export const DEFAULT_COVER_IMAGE = '/src/assets/images/socialsphere_cover_banner_1797516590572.jpg';

export const SAMPLE_MEDIA_GALLERY = [
  {
    label: 'Urban Night Street',
    url: '/src/assets/images/explore_urban_night_1797516590664.jpg',
    mediaType: 'image' as const,
  },
  {
    label: 'Alpine Blue Hour',
    url: '/src/assets/images/explore_alpine_morning_1797516591049.jpg',
    mediaType: 'image' as const,
  },
  {
    label: 'Studio Refraction',
    url: '/src/assets/images/socialsphere_cover_banner_1797516590572.jpg',
    mediaType: 'image' as const,
  },
];

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '');
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

export function sanitizeUsername(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
}

export function extractHashtags(text: string): string[] {
  const matches = text.match(/#([a-zA-Z0-9_]{1,64})/g) ?? [];
  const unique = new Set<string>();
  for (const raw of matches) {
    const clean = raw.slice(1).toLowerCase();
    if (/^[a-z0-9_]{1,64}$/.test(clean)) {
      unique.add(clean);
    }
    if (unique.size >= 10) break;
  }
  return Array.from(unique);
}

export function formatRelativeTime(ts: Timestamp | null | undefined): string {
  if (!ts) return 'just now';
  const diffMs = Date.now() - ts.toMillis();
  const sec = Math.max(0, Math.floor(diffMs / 1000));
  if (sec < 60) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d`;
  return ts.toDate().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function getConversationId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

export async function uploadMedia(
  file: File,
): Promise<{ url: string; mediaType: 'image' | 'video'; size: number; provider: string }> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await authFetch('/api/upload', {
    method: 'POST',
    body: formData,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Media upload failed');
  }
  return data;
}

// ---------------------------------------------------------------------------
// Account & Profile
// ---------------------------------------------------------------------------

export async function getProfile(uid: string): Promise<Profile | null> {
  const path = `profiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'profiles', uid));
    return snap.exists() ? (snap.data() as Profile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function getUserSettings(uid: string): Promise<UserSettings | null> {
  const path = `user_settings/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'user_settings', uid));
    return snap.exists() ? (snap.data() as UserSettings) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function isUsernameAvailable(username: string): Promise<boolean> {
  const clean = sanitizeUsername(username);
  if (clean.length < 3) return false;
  try {
    const snap = await getDoc(doc(db, 'usernames', clean));
    return !snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `usernames/${clean}`);
  }
}

export async function createCompleteAccount(params: {
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
}): Promise<Profile> {
  const user = auth.currentUser;
  if (!user) throw new Error('Not authenticated');

  const cleanUsername = sanitizeUsername(params.username);
  if (cleanUsername.length < 3) {
    throw new Error('Username must be at least 3 characters (letters, numbers, underscores).');
  }

  const available = await isUsernameAvailable(cleanUsername);
  if (!available) {
    throw new Error(`@${cleanUsername} is already taken. Please choose another handle.`);
  }

  const displayName = params.displayName.trim().slice(0, 60) || cleanUsername;
  const bio = params.bio.trim().slice(0, 280);
  const avatarUrl = params.avatarUrl.trim().slice(0, 500);
  const email = user.email || `${user.uid}@socialsphere.local`;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', user.uid), {
      uid: user.uid,
      email,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'user_settings', user.uid), {
      uid: user.uid,
      isPrivate: false,
      allowMessagesFrom: 'everyone',
      emailNotifications: true,
      pushNotifications: true,
      autoplayVideos: true,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'usernames', cleanUsername), {
      uid: user.uid,
      username: cleanUsername,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'profiles', user.uid), {
      uid: user.uid,
      username: cleanUsername,
      displayName,
      bio,
      avatarUrl,
      coverUrl: DEFAULT_COVER_IMAGE,
      website: '',
      isPublic: true,
      followersCount: 0,
      followingCount: 0,
      postsCount: 0,
      videosCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    const created = await getProfile(user.uid);
    if (!created) throw new Error('Profile creation failed.');
    return created;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `profiles/${user.uid}`);
  }
}

export async function updateMyProfile(updates: {
  displayName: string;
  bio: string;
  avatarUrl: string;
  coverUrl: string;
  website: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Not authenticated');
  const path = `profiles/${user.uid}`;
  try {
    await updateDoc(doc(db, 'profiles', user.uid), {
      displayName: updates.displayName.trim().slice(0, 60),
      bio: updates.bio.trim().slice(0, 280),
      avatarUrl: updates.avatarUrl.trim().slice(0, 500),
      coverUrl: updates.coverUrl.trim().slice(0, 500),
      website: updates.website.trim().slice(0, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateMySettings(updates: {
  isPrivate: boolean;
  allowMessagesFrom: 'everyone' | 'following';
  emailNotifications: boolean;
  pushNotifications: boolean;
  autoplayVideos: boolean;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Not authenticated');
  const path = `user_settings/${user.uid}`;
  try {
    await updateDoc(doc(db, 'user_settings', user.uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchAllProfiles(): Promise<Profile[]> {
  try {
    const q = query(collection(db, 'profiles'), where('isPublic', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Profile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'profiles');
  }
}

// ---------------------------------------------------------------------------
// Notifications helper
// ---------------------------------------------------------------------------

async function queueNotification(
  batch: ReturnType<typeof writeBatch>,
  params: {
    recipientUid: string;
    actor: Profile;
    type: NotificationItem['type'];
    targetId: string;
    previewText: string;
  },
): Promise<void> {
  if (!params.recipientUid || params.recipientUid === params.actor.uid) return;
  const notifId = generateId();
  batch.set(doc(db, 'notifications', notifId), {
    id: notifId,
    recipientUid: params.recipientUid,
    actorUid: params.actor.uid,
    actorUsername: params.actor.username,
    actorDisplayName: params.actor.displayName,
    actorAvatarUrl: params.actor.avatarUrl || '',
    type: params.type,
    targetId: params.targetId.slice(0, 260),
    previewText: params.previewText.slice(0, 200),
    isRead: false,
    createdAt: serverTimestamp(),
  });
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { isRead: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function markAllNotificationsRead(notifications: NotificationItem[]): Promise<void> {
  const unread = notifications.filter((n) => !n.isRead).slice(0, 50);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const item of unread) {
      batch.update(doc(db, 'notifications', item.id), { isRead: true });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'notifications');
  }
}

// ---------------------------------------------------------------------------
// Hashtags
// ---------------------------------------------------------------------------

async function upsertHashtagsInBatch(
  batch: ReturnType<typeof writeBatch>,
  tags: string[],
): Promise<void> {
  for (const tag of tags) {
    const tagRef = doc(db, 'hashtags', tag);
    const snap = await getDoc(tagRef);
    if (snap.exists()) {
      batch.update(tagRef, {
        usageCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(tagRef, {
        tag,
        usageCount: 1,
        isPublic: true,
        updatedAt: serverTimestamp(),
      });
    }
  }
}

export async function fetchTrendingHashtags(): Promise<Hashtag[]> {
  try {
    const q = query(collection(db, 'hashtags'), where('isPublic', '==', true), limit(25));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Hashtag)
      .sort((a, b) => b.usageCount - a.usageCount);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'hashtags');
  }
}

// ---------------------------------------------------------------------------
// Posts, Likes, Comments & Replies
// ---------------------------------------------------------------------------

export async function createPost(params: {
  profile: Profile;
  content: string;
  mediaUrl?: string;
  mediaType?: 'none' | 'image' | 'video';
}): Promise<string> {
  const postId = generateId();
  const content = params.content.trim().slice(0, 2000);
  const hashtags = extractHashtags(content);
  const mediaUrl = (params.mediaUrl ?? '').trim().slice(0, 500);
  const mediaType = mediaUrl ? (params.mediaType ?? 'image') : 'none';

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'posts', postId), {
      id: postId,
      authorUid: params.profile.uid,
      authorUsername: params.profile.username,
      authorDisplayName: params.profile.displayName,
      authorAvatarUrl: params.profile.avatarUrl || '',
      content,
      mediaUrl,
      mediaType,
      hashtags,
      isPublic: true,
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'profiles', params.profile.uid), {
      postsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await upsertHashtagsInBatch(batch, hashtags);
    await batch.commit();
    return postId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `posts/${postId}`);
  }
}

export async function editPost(postId: string, content: string): Promise<void> {
  const cleanContent = content.trim().slice(0, 2000);
  const hashtags = extractHashtags(cleanContent);
  try {
    await updateDoc(doc(db, 'posts', postId), {
      content: cleanContent,
      hashtags,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
  }
}

export async function deletePost(post: Post): Promise<void> {
  const user = auth.currentUser;
  if (!user || user.uid !== post.authorUid) throw new Error('Not authorized');
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'posts', post.id));
    batch.update(doc(db, 'profiles', user.uid), {
      postsCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `posts/${post.id}`);
  }
}

export async function hasUserLikedPost(postId: string, uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'posts', postId, 'likes', uid));
    return snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `posts/${postId}/likes/${uid}`);
  }
}

export async function togglePostLike(post: Post, actor: Profile): Promise<boolean> {
  const likeRef = doc(db, 'posts', post.id, 'likes', actor.uid);
  const postRef = doc(db, 'posts', post.id);
  try {
    const likeSnap = await getDoc(likeRef);
    const batch = writeBatch(db);
    if (likeSnap.exists()) {
      batch.delete(likeRef);
      batch.update(postRef, { likesCount: increment(-1) });
      await batch.commit();
      return false;
    } else {
      batch.set(likeRef, { uid: actor.uid, createdAt: serverTimestamp() });
      batch.update(postRef, { likesCount: increment(1) });
      await queueNotification(batch, {
        recipientUid: post.authorUid,
        actor,
        type: 'like',
        targetId: post.id,
        previewText: post.content || 'liked your post',
      });
      await batch.commit();
      return true;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `posts/${post.id}/likes/${actor.uid}`);
  }
}

export async function incrementPostShare(postId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'posts', postId), { sharesCount: increment(1) });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
  }
}

export async function fetchPostComments(postId: string): Promise<Comment[]> {
  try {
    const q = query(
      collection(db, 'posts', postId, 'comments'),
      where('parentId', '==', postId),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Comment)
      .sort((a, b) => (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `posts/${postId}/comments`);
  }
}

export async function addPostComment(post: Post, actor: Profile, content: string): Promise<Comment> {
  const commentId = generateId();
  const clean = content.trim().slice(0, 1000);
  if (!clean) throw new Error('Comment cannot be empty.');
  try {
    const batch = writeBatch(db);
    const commentData = {
      id: commentId,
      parentId: post.id,
      authorUid: actor.uid,
      authorUsername: actor.username,
      authorDisplayName: actor.displayName,
      authorAvatarUrl: actor.avatarUrl || '',
      content: clean,
      repliesCount: 0,
      createdAt: serverTimestamp(),
    };
    batch.set(doc(db, 'posts', post.id, 'comments', commentId), commentData);
    batch.update(doc(db, 'posts', post.id), { commentsCount: increment(1) });
    await queueNotification(batch, {
      recipientUid: post.authorUid,
      actor,
      type: 'comment',
      targetId: post.id,
      previewText: clean,
    });
    await batch.commit();
    return {
      ...commentData,
      createdAt: Timestamp.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `posts/${post.id}/comments/${commentId}`);
  }
}

export async function fetchCommentReplies(postId: string, commentId: string): Promise<CommentReply[]> {
  try {
    const q = query(
      collection(db, 'posts', postId, 'comments', commentId, 'replies'),
      where('commentId', '==', commentId),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as CommentReply)
      .sort((a, b) => (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `posts/${postId}/comments/${commentId}/replies`);
  }
}

export async function addCommentReply(
  postId: string,
  comment: Comment,
  actor: Profile,
  content: string,
): Promise<CommentReply> {
  const replyId = generateId();
  const clean = content.trim().slice(0, 1000);
  if (!clean) throw new Error('Reply cannot be empty.');
  try {
    const batch = writeBatch(db);
    const replyData = {
      id: replyId,
      commentId: comment.id,
      postId,
      authorUid: actor.uid,
      authorUsername: actor.username,
      authorDisplayName: actor.displayName,
      authorAvatarUrl: actor.avatarUrl || '',
      content: clean,
      createdAt: serverTimestamp(),
    };
    batch.set(doc(db, 'posts', postId, 'comments', comment.id, 'replies', replyId), replyData);
    batch.update(doc(db, 'posts', postId, 'comments', comment.id), {
      repliesCount: increment(1),
    });
    await queueNotification(batch, {
      recipientUid: comment.authorUid,
      actor,
      type: 'reply',
      targetId: postId,
      previewText: clean,
    });
    await batch.commit();
    return {
      ...replyData,
      createdAt: Timestamp.now(),
    };
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `posts/${postId}/comments/${comment.id}/replies/${replyId}`,
    );
  }
}

// ---------------------------------------------------------------------------
// Short Videos (TikTok-style)
// ---------------------------------------------------------------------------

export async function createShortVideo(params: {
  profile: Profile;
  videoUrl: string;
  caption: string;
}): Promise<string> {
  const videoId = generateId();
  const caption = params.caption.trim().slice(0, 1000);
  const hashtags = extractHashtags(caption);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'videos', videoId), {
      id: videoId,
      authorUid: params.profile.uid,
      authorUsername: params.profile.username,
      authorDisplayName: params.profile.displayName,
      authorAvatarUrl: params.profile.avatarUrl || '',
      videoUrl: params.videoUrl.trim().slice(0, 500),
      caption,
      hashtags,
      isPublic: true,
      viewsCount: 0,
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'profiles', params.profile.uid), {
      videosCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await upsertHashtagsInBatch(batch, hashtags);
    await batch.commit();
    return videoId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `videos/${videoId}`);
  }
}

export async function deleteShortVideo(video: ShortVideo): Promise<void> {
  const user = auth.currentUser;
  if (!user || user.uid !== video.authorUid) throw new Error('Not authorized');
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'videos', video.id));
    batch.update(doc(db, 'profiles', user.uid), {
      videosCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `videos/${video.id}`);
  }
}

export async function incrementVideoView(videoId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'videos', videoId), { viewsCount: increment(1) });
  } catch {
    // View counter failures should never break playback
  }
}

export async function hasUserLikedVideo(videoId: string, uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'videos', videoId, 'likes', uid));
    return snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `videos/${videoId}/likes/${uid}`);
  }
}

export async function toggleVideoLike(video: ShortVideo, actor: Profile): Promise<boolean> {
  const likeRef = doc(db, 'videos', video.id, 'likes', actor.uid);
  const videoRef = doc(db, 'videos', video.id);
  try {
    const snap = await getDoc(likeRef);
    const batch = writeBatch(db);
    if (snap.exists()) {
      batch.delete(likeRef);
      batch.update(videoRef, { likesCount: increment(-1) });
      await batch.commit();
      return false;
    } else {
      batch.set(likeRef, { uid: actor.uid, createdAt: serverTimestamp() });
      batch.update(videoRef, { likesCount: increment(1) });
      await queueNotification(batch, {
        recipientUid: video.authorUid,
        actor,
        type: 'like',
        targetId: video.id,
        previewText: video.caption || 'liked your short video',
      });
      await batch.commit();
      return true;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `videos/${video.id}/likes/${actor.uid}`);
  }
}

export async function fetchVideoComments(videoId: string): Promise<Comment[]> {
  try {
    const q = query(
      collection(db, 'videos', videoId, 'comments'),
      where('parentId', '==', videoId),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Comment)
      .sort((a, b) => (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `videos/${videoId}/comments`);
  }
}

export async function addVideoComment(
  video: ShortVideo,
  actor: Profile,
  content: string,
): Promise<Comment> {
  const commentId = generateId();
  const clean = content.trim().slice(0, 1000);
  if (!clean) throw new Error('Comment cannot be empty.');
  try {
    const batch = writeBatch(db);
    const data = {
      id: commentId,
      parentId: video.id,
      authorUid: actor.uid,
      authorUsername: actor.username,
      authorDisplayName: actor.displayName,
      authorAvatarUrl: actor.avatarUrl || '',
      content: clean,
      repliesCount: 0,
      createdAt: serverTimestamp(),
    };
    batch.set(doc(db, 'videos', video.id, 'comments', commentId), data);
    batch.update(doc(db, 'videos', video.id), { commentsCount: increment(1) });
    await queueNotification(batch, {
      recipientUid: video.authorUid,
      actor,
      type: 'comment',
      targetId: video.id,
      previewText: clean,
    });
    await batch.commit();
    return { ...data, createdAt: Timestamp.now() };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `videos/${video.id}/comments/${commentId}`);
  }
}

// ---------------------------------------------------------------------------
// Follows & Bookmarks & Stories & Reports
// ---------------------------------------------------------------------------

export async function fetchAllFollows(): Promise<Follow[]> {
  try {
    const q = query(collection(db, 'follows'), where('isPublic', '==', true), limit(250));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Follow);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'follows');
  }
}

export async function toggleFollowUser(actor: Profile, targetUid: string): Promise<boolean> {
  if (actor.uid === targetUid) throw new Error('You cannot follow yourself.');
  const followId = `${actor.uid}_${targetUid}`;
  const followRef = doc(db, 'follows', followId);
  const myProfileRef = doc(db, 'profiles', actor.uid);
  const targetProfileRef = doc(db, 'profiles', targetUid);

  try {
    const snap = await getDoc(followRef);
    const batch = writeBatch(db);
    if (snap.exists()) {
      batch.delete(followRef);
      batch.update(myProfileRef, { followingCount: increment(-1) });
      batch.update(targetProfileRef, { followersCount: increment(-1) });
      await batch.commit();
      return false;
    } else {
      batch.set(followRef, {
        followerUid: actor.uid,
        followingUid: targetUid,
        isPublic: true,
        createdAt: serverTimestamp(),
      });
      batch.update(myProfileRef, { followingCount: increment(1) });
      batch.update(targetProfileRef, { followersCount: increment(1) });
      await queueNotification(batch, {
        recipientUid: targetUid,
        actor,
        type: 'follow',
        targetId: actor.uid,
        previewText: 'started following you',
      });
      await batch.commit();
      return true;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `follows/${followId}`);
  }
}

export async function toggleBookmark(
  uid: string,
  targetId: string,
  targetType: 'post' | 'video',
): Promise<boolean> {
  const bookmarkId = `${uid}_${targetId}`;
  const ref = doc(db, 'bookmarks', bookmarkId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await deleteDoc(ref);
      return false;
    } else {
      await setDoc(ref, {
        uid,
        targetId,
        targetType,
        createdAt: serverTimestamp(),
      });
      return true;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `bookmarks/${bookmarkId}`);
  }
}

export async function createStory(params: {
  profile: Profile;
  mediaUrl: string;
  caption: string;
}): Promise<string> {
  const storyId = generateId();
  const expiresAt = Timestamp.fromDate(new Date(Date.now() + 24 * 60 * 60 * 1000));
  try {
    await setDoc(doc(db, 'stories', storyId), {
      id: storyId,
      authorUid: params.profile.uid,
      authorUsername: params.profile.username,
      authorDisplayName: params.profile.displayName,
      authorAvatarUrl: params.profile.avatarUrl || '',
      mediaUrl: params.mediaUrl.trim().slice(0, 500),
      caption: params.caption.trim().slice(0, 280),
      isPublic: true,
      viewsCount: 0,
      createdAt: serverTimestamp(),
      expiresAt,
    });
    return storyId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `stories/${storyId}`);
  }
}

export async function markStoryViewed(storyId: string, uid: string): Promise<void> {
  const viewRef = doc(db, 'stories', storyId, 'views', uid);
  const storyRef = doc(db, 'stories', storyId);
  try {
    const snap = await getDoc(viewRef);
    if (snap.exists()) return;
    const batch = writeBatch(db);
    batch.set(viewRef, { uid, viewedAt: serverTimestamp() });
    batch.update(storyRef, { viewsCount: increment(1) });
    await batch.commit();
  } catch {
    // Non-blocking story view receipt
  }
}

export async function submitReport(params: {
  targetId: string;
  targetType: 'post' | 'video' | 'user';
  reason: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Not authenticated');
  const reportId = generateId();
  try {
    await setDoc(doc(db, 'reports', reportId), {
      id: reportId,
      reporterUid: user.uid,
      targetId: params.targetId,
      targetType: params.targetType,
      reason: params.reason.trim().slice(0, 500),
      status: 'pending',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${reportId}`);
  }
}

// ---------------------------------------------------------------------------
// Conversations & Real-time Direct Messages
// ---------------------------------------------------------------------------

export async function startOrGetConversation(myUid: string, otherUid: string): Promise<string> {
  const convId = getConversationId(myUid, otherUid);
  const convRef = doc(db, 'conversations', convId);
  try {
    const snap = await getDoc(convRef);
    if (!snap.exists()) {
      await setDoc(convRef, {
        id: convId,
        memberUids: [myUid, otherUid].sort(),
        lastMessageText: '',
        lastSenderUid: myUid,
        lastMessageAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      });
    }
    return convId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${convId}`);
  }
}

export async function sendDirectMessage(params: {
  actor: Profile;
  recipientUid: string;
  content: string;
}): Promise<{ conversationId: string; messageId: string }> {
  const clean = params.content.trim().slice(0, 2000);
  if (!clean) throw new Error('Message cannot be empty.');
  const convId = getConversationId(params.actor.uid, params.recipientUid);
  const convRef = doc(db, 'conversations', convId);
  const messageId = generateId();
  const msgRef = doc(db, 'conversations', convId, 'messages', messageId);

  try {
    const convSnap = await getDoc(convRef);
    const batch = writeBatch(db);
    if (!convSnap.exists()) {
      batch.set(convRef, {
        id: convId,
        memberUids: [params.actor.uid, params.recipientUid].sort(),
        lastMessageText: clean.slice(0, 500),
        lastSenderUid: params.actor.uid,
        lastMessageAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      });
    } else {
      batch.update(convRef, {
        lastMessageText: clean.slice(0, 500),
        lastSenderUid: params.actor.uid,
        lastMessageAt: serverTimestamp(),
      });
    }

    batch.set(msgRef, {
      id: messageId,
      conversationId: convId,
      senderUid: params.actor.uid,
      recipientUid: params.recipientUid,
      content: clean,
      isRead: false,
      createdAt: serverTimestamp(),
    });

    await queueNotification(batch, {
      recipientUid: params.recipientUid,
      actor: params.actor,
      type: 'message',
      targetId: convId,
      previewText: clean.slice(0, 140),
    });

    await batch.commit();
    return { conversationId: convId, messageId };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `conversations/${convId}/messages/${messageId}`);
  }
}

export async function markMessagesRead(convId: string, messages: Message[], myUid: string): Promise<void> {
  const unread = messages.filter((m) => m.recipientUid === myUid && !m.isRead).slice(0, 50);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const m of unread) {
      batch.update(doc(db, 'conversations', convId, 'messages', m.id), { isRead: true });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}/messages`);
  }
}

export async function fetchConversationMessages(convId: string): Promise<Message[]> {
  try {
    const q = query(
      collection(db, 'conversations', convId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Message);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `conversations/${convId}/messages`);
  }
}
