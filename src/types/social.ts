import type { Timestamp } from 'firebase/firestore';

export type NavTab = 'home' | 'explore' | 'videos' | 'messages' | 'notifications' | 'profile' | 'settings';

export interface Profile {
  uid: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  coverUrl: string;
  website: string;
  isPublic: boolean;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  videosCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UserSettings {
  uid: string;
  isPrivate: boolean;
  allowMessagesFrom: 'everyone' | 'following';
  emailNotifications: boolean;
  pushNotifications: boolean;
  autoplayVideos: boolean;
  updatedAt: Timestamp | null;
}

export interface Post {
  id: string;
  authorUid: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatarUrl: string;
  content: string;
  mediaUrl: string;
  mediaType: 'none' | 'image' | 'video';
  hashtags: string[];
  isPublic: boolean;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Comment {
  id: string;
  parentId: string;
  authorUid: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatarUrl: string;
  content: string;
  repliesCount: number;
  createdAt: Timestamp | null;
}

export interface CommentReply {
  id: string;
  commentId: string;
  postId: string;
  authorUid: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatarUrl: string;
  content: string;
  createdAt: Timestamp | null;
}

export interface ShortVideo {
  id: string;
  authorUid: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatarUrl: string;
  videoUrl: string;
  caption: string;
  hashtags: string[];
  isPublic: boolean;
  viewsCount: number;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Follow {
  followerUid: string;
  followingUid: string;
  isPublic: boolean;
  createdAt: Timestamp | null;
}

export interface Bookmark {
  uid: string;
  targetId: string;
  targetType: 'post' | 'video';
  createdAt: Timestamp | null;
}

export interface Hashtag {
  tag: string;
  usageCount: number;
  isPublic: boolean;
  updatedAt: Timestamp | null;
}

export interface Story {
  id: string;
  authorUid: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatarUrl: string;
  mediaUrl: string;
  caption: string;
  isPublic: boolean;
  viewsCount: number;
  createdAt: Timestamp | null;
  expiresAt: Timestamp | null;
}

export interface Conversation {
  id: string;
  memberUids: string[];
  lastMessageText: string;
  lastSenderUid: string;
  lastMessageAt: Timestamp | null;
  createdAt: Timestamp | null;
}

export interface Message {
  id: string;
  conversationId: string;
  senderUid: string;
  recipientUid: string;
  content: string;
  isRead: boolean;
  createdAt: Timestamp | null;
}

export interface NotificationItem {
  id: string;
  recipientUid: string;
  actorUid: string;
  actorUsername: string;
  actorDisplayName: string;
  actorAvatarUrl: string;
  type: 'like' | 'comment' | 'reply' | 'follow' | 'message' | 'mention';
  targetId: string;
  previewText: string;
  isRead: boolean;
  createdAt: Timestamp | null;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}
