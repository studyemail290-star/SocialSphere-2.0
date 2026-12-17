import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  Bell,
  Compass,
  Film,
  Home,
  Image as ImageIcon,
  Loader2,
  LogOut,
  MessageCircle,
  Search,
  Send,
  Settings,
  User as UserIcon,
  UserPlus,
  UserCheck,
  Video,
  X,
} from 'lucide-react';
import { auth, db, handleFirestoreError, logOut, OperationType } from './lib/firebase.ts';
import { connectSocket, disconnectSocket } from './lib/socket.ts';
import {
  createPost,
  getProfile,
  getUserSettings,
  SAMPLE_MEDIA_GALLERY,
  toggleFollowUser,
  uploadMedia,
} from './lib/socialApi.ts';
import type {
  Bookmark,
  Conversation,
  Follow,
  Hashtag,
  NavTab,
  NotificationItem,
  Post,
  Profile,
  ShortVideo,
  Story,
  ToastMessage,
  UserSettings,
} from './types/social.ts';
import { AuthGate } from './components/AuthGate.tsx';
import { Avatar } from './components/Avatar.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { ExploreView } from './components/ExploreView.tsx';
import { MessagesView } from './components/MessagesView.tsx';
import { NotificationsView } from './components/NotificationsView.tsx';
import { PostCard } from './components/PostCard.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { StoriesBar } from './components/StoriesBar.tsx';
import { VideosFeed } from './components/VideosFeed.tsx';

function SocialSphereApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [currentProfile, setCurrentProfile] = useState<Profile | null>(null);
  const [userSettings, setUserSettings] = useState<UserSettings | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [feedFilter, setFeedFilter] = useState<'explore' | 'following'>('explore');
  const [viewedProfileUid, setViewedProfileUid] = useState<string | null>(null);
  const [chatRecipientUid, setChatRecipientUid] = useState<string | null>(null);
  const [activeHashtag, setActiveHashtag] = useState<string | null>(null);

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [videos, setVideos] = useState<ShortVideo[]>([]);
  const [stories, setStories] = useState<Story[]>([]);
  const [follows, setFollows] = useState<Follow[]>([]);
  const [hashtags, setHashtags] = useState<Hashtag[]>([]);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [onlineUids, setOnlineUids] = useState<Set<string>>(new Set());

  // Composer state
  const [composerText, setComposerText] = useState('');
  const [composerMediaUrl, setComposerMediaUrl] = useState('');
  const [composerMediaType, setComposerMediaType] = useState<'none' | 'image' | 'video'>('none');
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [publishingPost, setPublishingPost] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  // Auth readiness gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setCurrentProfile(null);
        setUserSettings(null);
        setAuthReady(true);
        disconnectSocket();
        return;
      }

      if (!user.emailVerified) {
        setCurrentProfile(null);
        setAuthReady(true);
        return;
      }

      setProfileLoading(true);
      try {
        const [prof, settings] = await Promise.all([
          getProfile(user.uid),
          getUserSettings(user.uid),
        ]);
        setCurrentProfile(prof);
        setUserSettings(settings);
      } catch {
        setCurrentProfile(null);
      } finally {
        setProfileLoading(false);
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  // Real-time Socket.IO connection
  useEffect(() => {
    if (!firebaseUser || !currentProfile) return;
    let active = true;

    connectSocket().then((socket) => {
      if (!socket || !active) return;

      socket.on('presence:list', (uids: string[]) => {
        setOnlineUids(new Set(uids));
      });
      socket.on('presence:update', ({ uid, online }: { uid: string; online: boolean }) => {
        setOnlineUids((prev) => {
          const next = new Set(prev);
          if (online) next.add(uid);
          else next.delete(uid);
          return next;
        });
      });
    });

    return () => {
      active = false;
      disconnectSocket();
    };
  }, [firebaseUser, currentProfile]);

  // Firestore real-time subscriptions (strictly scoped & bounded)
  useEffect(() => {
    if (!authReady || !firebaseUser || !currentProfile) return;
    const uid = firebaseUser.uid;

    const unsubProfiles = onSnapshot(
      query(collection(db, 'profiles'), where('isPublic', '==', true), limit(50)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Profile);
        setProfiles(list);
        const me = list.find((p) => p.uid === uid);
        if (me) setCurrentProfile(me);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'profiles'),
    );

    const unsubPosts = onSnapshot(
      query(collection(db, 'posts'), where('isPublic', '==', true), limit(60)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as Post)
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setPosts(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'posts'),
    );

    const unsubVideos = onSnapshot(
      query(collection(db, 'videos'), where('isPublic', '==', true), limit(40)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as ShortVideo)
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setVideos(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'videos'),
    );

    const unsubStories = onSnapshot(
      query(collection(db, 'stories'), where('isPublic', '==', true), limit(30)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as Story)
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setStories(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'stories'),
    );

    const unsubFollows = onSnapshot(
      query(collection(db, 'follows'), where('isPublic', '==', true), limit(250)),
      (snap) => {
        setFollows(snap.docs.map((d) => d.data() as Follow));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'follows'),
    );

    const unsubHashtags = onSnapshot(
      query(collection(db, 'hashtags'), where('isPublic', '==', true), limit(25)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as Hashtag)
          .sort((a, b) => b.usageCount - a.usageCount);
        setHashtags(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'hashtags'),
    );

    const unsubBookmarks = onSnapshot(
      query(collection(db, 'bookmarks'), where('uid', '==', uid), limit(100)),
      (snap) => {
        setBookmarks(snap.docs.map((d) => d.data() as Bookmark));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'bookmarks'),
    );

    const unsubNotifications = onSnapshot(
      query(collection(db, 'notifications'), where('recipientUid', '==', uid), limit(60)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as NotificationItem)
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setNotifications(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications'),
    );

    const unsubConversations = onSnapshot(
      query(collection(db, 'conversations'), where('memberUids', 'array-contains', uid), limit(40)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as Conversation)
          .sort((a, b) => (b.lastMessageAt?.toMillis() ?? 0) - (a.lastMessageAt?.toMillis() ?? 0));
        setConversations(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'conversations'),
    );

    return () => {
      unsubProfiles();
      unsubPosts();
      unsubVideos();
      unsubStories();
      unsubFollows();
      unsubHashtags();
      unsubBookmarks();
      unsubNotifications();
      unsubConversations();
    };
  }, [authReady, firebaseUser?.uid, Boolean(currentProfile)]);

  const profilesMap = useMemo(() => {
    const map: Record<string, Profile> = {};
    for (const p of profiles) map[p.uid] = p;
    if (currentProfile) map[currentProfile.uid] = currentProfile;
    return map;
  }, [profiles, currentProfile]);

  const followingSet = useMemo(() => {
    const set = new Set<string>();
    if (!currentProfile) return set;
    for (const f of follows) {
      if (f.followerUid === currentProfile.uid) set.add(f.followingUid);
    }
    return set;
  }, [follows, currentProfile]);

  const bookmarkedIds = useMemo(() => {
    return new Set(bookmarks.map((b) => b.targetId));
  }, [bookmarks]);

  const savedPosts = useMemo(() => {
    return posts.filter((p) => bookmarkedIds.has(p.id));
  }, [posts, bookmarkedIds]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications],
  );

  const visibleFeedPosts = useMemo(() => {
    if (feedFilter === 'following' && currentProfile) {
      return posts.filter((p) => p.authorUid === currentProfile.uid || followingSet.has(p.authorUid));
    }
    return posts;
  }, [posts, feedFilter, currentProfile, followingSet]);

  const suggestedCreators = useMemo(() => {
    if (!currentProfile) return [];
    const needle = quickSearch.trim().toLowerCase();
    return profiles
      .filter((p) => p.uid !== currentProfile.uid)
      .filter((p) =>
        needle
          ? p.username.toLowerCase().includes(needle) || p.displayName.toLowerCase().includes(needle)
          : true,
      )
      .slice(0, 5);
  }, [profiles, currentProfile, quickSearch]);

  const handleComposerMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingMedia(true);
    try {
      const uploaded = await uploadMedia(file);
      setComposerMediaUrl(uploaded.url);
      setComposerMediaType(uploaded.mediaType);
      notify('success', 'Media attached.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProfile) return;
    if (!composerText.trim() && !composerMediaUrl) return;
    setPublishingPost(true);
    try {
      await createPost({
        profile: currentProfile,
        content: composerText,
        mediaUrl: composerMediaUrl,
        mediaType: composerMediaType,
      });
      setComposerText('');
      setComposerMediaUrl('');
      setComposerMediaType('none');
      notify('success', 'Post published to feed.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not publish post');
    } finally {
      setPublishingPost(false);
    }
  };

  const handleOpenProfile = (uid: string) => {
    setViewedProfileUid(uid);
    setActiveTab('profile');
  };

  const handleOpenMessages = (uid: string) => {
    setChatRecipientUid(uid);
    setActiveTab('messages');
  };

  const handleSelectHashtag = (tag: string) => {
    setActiveHashtag(tag);
    setActiveTab('explore');
  };

  const handleBookmarkChanged = (targetId: string, saved: boolean) => {
    if (!currentProfile) return;
    setBookmarks((prev) => {
      if (saved) {
        if (prev.some((b) => b.targetId === targetId)) return prev;
        return [...prev, { uid: currentProfile.uid, targetId, targetType: 'post', createdAt: null }];
      }
      return prev.filter((b) => b.targetId !== targetId);
    });
  };

  if (!authReady || profileLoading) {
    return (
      <div className="min-h-screen bg-[#090B10] flex flex-col items-center justify-center gap-3 text-slate-300">
        <Loader2 className="w-7 h-7 animate-spin text-indigo-500" />
        <p className="text-sm font-medium">Loading SocialSphere 2.0...</p>
      </div>
    );
  }

  const needsVerification = Boolean(firebaseUser && !firebaseUser.emailVerified);
  if (!firebaseUser || needsVerification || !currentProfile) {
    return (
      <AuthGate
        firebaseUser={firebaseUser}
        needsVerification={needsVerification}
        onProfileCreated={(prof) => setCurrentProfile(prof)}
      />
    );
  }

  const viewedProfile = (viewedProfileUid ? profilesMap[viewedProfileUid] : null) ?? currentProfile;

  const navItems: { id: NavTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'home', label: 'Feed', icon: <Home className="w-5 h-5" /> },
    { id: 'explore', label: 'Explore', icon: <Compass className="w-5 h-5" /> },
    { id: 'videos', label: 'Videos', icon: <Film className="w-5 h-5" /> },
    { id: 'messages', label: 'Messages', icon: <MessageCircle className="w-5 h-5" /> },
    {
      id: 'notifications',
      label: 'Alerts',
      icon: <Bell className="w-5 h-5" />,
      badge: unreadNotificationsCount,
    },
    {
      id: 'profile',
      label: 'Profile',
      icon: <UserIcon className="w-5 h-5" />,
    },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-screen bg-[#090B10] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 border-r border-white/10 bg-[#0D1018] sticky top-0 h-screen p-5 justify-between">
        <div className="space-y-7">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 flex items-center justify-center font-bold text-white font-display">
              S
            </div>
            <div>
              <div className="text-lg font-bold font-display text-white leading-none">
                SocialSphere
              </div>
              <div className="text-[11px] text-slate-400 mt-1">Connect · Create · Discover</div>
            </div>
          </button>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const isActive =
                activeTab === item.id && (item.id !== 'profile' || viewedProfile.uid === currentProfile.uid);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'profile') setViewedProfileUid(currentProfile.uid);
                    setActiveTab(item.id);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-gradient-to-r from-indigo-600/20 to-blue-600/10 text-white border border-indigo-500/30'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    {item.icon}
                    {item.label}
                  </span>
                  {item.badge && item.badge > 0 ? (
                    <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[11px] font-mono-num">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 border-t border-white/10 space-y-3">
          <button
            type="button"
            onClick={() => handleOpenProfile(currentProfile.uid)}
            className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-white/5 text-left cursor-pointer"
          >
            <Avatar src={currentProfile.avatarUrl} name={currentProfile.displayName} size="sm" isOnline={true} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-white truncate">{currentProfile.displayName}</div>
              <div className="text-xs text-slate-400 truncate">@{currentProfile.username}</div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => logOut()}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content + Right Sidebar */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        {/* Mobile Top Bar (compact <= 56px) */}
        <header className="lg:hidden sticky top-0 z-30 h-14 px-4 bg-[#090B10]/90 backdrop-blur-md border-b border-white/10 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="text-lg font-bold font-display text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            SocialSphere <span className="text-indigo-400">2.0</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              aria-label="Notifications"
              className="relative p-2 rounded-xl text-slate-300 hover:bg-white/5 cursor-pointer"
            >
              <Bell className="w-5 h-5" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-indigo-500" />
              )}
            </button>
            <button
              type="button"
              onClick={() => handleOpenProfile(currentProfile.uid)}
              className="cursor-pointer"
            >
              <Avatar src={currentProfile.avatarUrl} name={currentProfile.displayName} size="xs" />
            </button>
          </div>
        </header>

        <div className="flex-1 max-w-[1160px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-1 xl:grid-cols-[1fr_310px] gap-7 items-start">
          {/* Primary Viewport */}
          <main className="min-w-0 space-y-6">
            {activeTab === 'home' && (
              <>
                <StoriesBar profile={currentProfile} stories={stories} onNotify={notify} />

                {/* Post Composer */}
                <form
                  onSubmit={handleCreatePost}
                  className="bg-[#11141D] border border-white/10 rounded-2xl p-5 space-y-4"
                >
                  <div className="flex items-start gap-3">
                    <Avatar src={currentProfile.avatarUrl} name={currentProfile.displayName} size="md" />
                    <textarea
                      rows={3}
                      maxLength={2000}
                      value={composerText}
                      onChange={(e) => setComposerText(e.target.value)}
                      placeholder="Share an update, photo, clip, or #hashtag..."
                      className="flex-1 bg-transparent text-[15px] text-white placeholder:text-slate-500 focus:outline-none resize-none pt-1"
                    />
                  </div>

                  {composerMediaUrl && (
                    <div className="relative rounded-xl overflow-hidden bg-black border border-white/10">
                      {composerMediaType === 'video' ? (
                        <video src={composerMediaUrl} controls className="w-full max-h-72 object-contain" />
                      ) : (
                        <img
                          src={composerMediaUrl}
                          alt="Attachment preview"
                          referrerPolicy="no-referrer"
                          className="w-full max-h-72 object-cover"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setComposerMediaUrl('');
                          setComposerMediaType('none');
                        }}
                        className="absolute top-2.5 right-2.5 p-1.5 rounded-full bg-black/70 text-white hover:bg-black cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
                    <div className="flex items-center gap-2 flex-wrap">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-300 cursor-pointer">
                        {uploadingMedia ? (
                          <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
                        ) : (
                          <ImageIcon className="w-4 h-4 text-indigo-400" />
                        )}
                        Photo / Video
                        <input
                          type="file"
                          accept="image/*,video/mp4,video/webm,video/quicktime"
                          onChange={handleComposerMediaUpload}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setActiveTab('videos')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-300 cursor-pointer"
                      >
                        <Video className="w-4 h-4 text-blue-400" />
                        9:16 Reel
                      </button>
                      {!composerMediaUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setComposerMediaUrl(SAMPLE_MEDIA_GALLERY[0].url);
                            setComposerMediaType('image');
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                        >
                          Attach Studio Photo
                        </button>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={publishingPost || uploadingMedia || (!composerText.trim() && !composerMediaUrl)}
                      className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
                    >
                      {publishingPost ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                      Publish
                    </button>
                  </div>
                </form>

                {/* Feed Segmented Switch */}
                <div className="flex items-center justify-between">
                  <div className="inline-flex items-center gap-1 p-1 bg-[#11141D] border border-white/10 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setFeedFilter('explore')}
                      className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        feedFilter === 'explore' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Explore Feed
                    </button>
                    <button
                      type="button"
                      onClick={() => setFeedFilter('following')}
                      className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        feedFilter === 'following' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Following
                    </button>
                  </div>
                  <span className="text-xs text-slate-500 font-mono-num">{visibleFeedPosts.length} posts</span>
                </div>

                {/* Feed List */}
                <div className="space-y-4">
                  {visibleFeedPosts.length === 0 ? (
                    <div className="bg-[#11141D] border border-white/10 rounded-2xl p-12 text-center space-y-2">
                      <h3 className="text-base font-semibold text-white font-display">
                        {feedFilter === 'following' ? 'Your following feed is quiet' : 'No posts yet'}
                      </h3>
                      <p className="text-xs text-slate-400 max-w-sm mx-auto">
                        {feedFilter === 'following'
                          ? 'Follow creators in Explore or publish your own post above.'
                          : 'Share the first post on SocialSphere 2.0 using the composer above.'}
                      </p>
                    </div>
                  ) : (
                    visibleFeedPosts.map((post) => (
                      <PostCard
                        key={post.id}
                        post={post}
                        currentUser={currentProfile}
                        isBookmarked={bookmarkedIds.has(post.id)}
                        onOpenProfile={handleOpenProfile}
                        onSelectHashtag={handleSelectHashtag}
                        onBookmarkChanged={handleBookmarkChanged}
                        onNotify={notify}
                      />
                    ))
                  )}
                </div>
              </>
            )}

            {activeTab === 'explore' && (
              <ExploreView
                currentUser={currentProfile}
                profiles={profiles}
                posts={posts}
                videos={videos}
                hashtags={hashtags}
                followingSet={followingSet}
                bookmarkedIds={bookmarkedIds}
                activeHashtag={activeHashtag}
                onClearHashtag={() => setActiveHashtag(null)}
                onSelectHashtag={handleSelectHashtag}
                onOpenProfile={handleOpenProfile}
                onOpenVideos={() => setActiveTab('videos')}
                onBookmarkChanged={handleBookmarkChanged}
                onNotify={notify}
              />
            )}

            {activeTab === 'videos' && (
              <VideosFeed
                videos={videos}
                currentUser={currentProfile}
                followingSet={followingSet}
                bookmarkedIds={bookmarkedIds}
                autoplayDefault={userSettings?.autoplayVideos ?? true}
                onOpenProfile={handleOpenProfile}
                onBookmarkChanged={handleBookmarkChanged}
                onNotify={notify}
              />
            )}

            {activeTab === 'messages' && (
              <MessagesView
                currentUser={currentProfile}
                profilesMap={profilesMap}
                conversations={conversations}
                onlineUids={onlineUids}
                initialRecipientUid={chatRecipientUid}
                onNotify={notify}
              />
            )}

            {activeTab === 'notifications' && (
              <NotificationsView
                notifications={notifications}
                onOpenProfile={handleOpenProfile}
                onOpenMessages={handleOpenMessages}
              />
            )}

            {activeTab === 'profile' && (
              <ProfileView
                profile={viewedProfile}
                currentUser={currentProfile}
                posts={posts}
                videos={videos}
                savedPosts={savedPosts}
                follows={follows}
                profilesMap={profilesMap}
                isFollowing={followingSet.has(viewedProfile.uid)}
                bookmarkedIds={bookmarkedIds}
                onOpenProfile={handleOpenProfile}
                onMessageUser={handleOpenMessages}
                onSelectHashtag={handleSelectHashtag}
                onBookmarkChanged={handleBookmarkChanged}
                onNotify={notify}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsView
                profile={currentProfile}
                settings={userSettings}
                onSettingsUpdated={setUserSettings}
                onNotify={notify}
              />
            )}
          </main>

          {/* Desktop Right Discovery Sidebar */}
          <aside className="hidden xl:block sticky top-6 space-y-5">
            <div className="bg-[#11141D] border border-white/10 rounded-2xl p-4 space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') setActiveTab('explore');
                  }}
                  placeholder="Find creators..."
                  className="w-full bg-[#090B10] border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <h3 className="text-xs font-semibold text-slate-300">Suggested Creators</h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('explore')}
                  className="text-xs text-indigo-400 hover:text-indigo-300 cursor-pointer"
                >
                  See all
                </button>
              </div>

              <div className="space-y-3">
                {suggestedCreators.length === 0 ? (
                  <p className="text-xs text-slate-500">More creators will appear as accounts register.</p>
                ) : (
                  suggestedCreators.map((p) => {
                    const following = followingSet.has(p.uid);
                    return (
                      <div key={p.uid} className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenProfile(p.uid)}
                          className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                        >
                          <Avatar
                            src={p.avatarUrl}
                            name={p.displayName}
                            size="sm"
                            isOnline={onlineUids.has(p.uid)}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate">{p.displayName}</div>
                            <div className="text-[11px] text-slate-400 truncate">@{p.username}</div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            toggleFollowUser(currentProfile, p.uid).catch((err) =>
                              notify('error', err instanceof Error ? err.message : 'Follow failed'),
                            )
                          }
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 flex items-center gap-1 cursor-pointer ${
                            following
                              ? 'bg-white/10 text-slate-300'
                              : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                          }`}
                        >
                          {following ? <UserCheck className="w-3 h-3" /> : <UserPlus className="w-3 h-3" />}
                          {following ? 'Following' : 'Follow'}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {hashtags.length > 0 && (
              <div className="bg-[#11141D] border border-white/10 rounded-2xl p-4 space-y-3">
                <h3 className="text-xs font-semibold text-slate-300">Trending Hashtags</h3>
                <div className="space-y-2">
                  {hashtags.slice(0, 6).map((h) => (
                    <button
                      key={h.tag}
                      type="button"
                      onClick={() => handleSelectHashtag(h.tag)}
                      className="w-full flex items-center justify-between text-left hover:bg-white/5 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
                    >
                      <span className="text-xs font-medium text-indigo-300">#{h.tag}</span>
                      <span className="text-[11px] text-slate-500 font-mono-num">{h.usageCount} posts</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>

      {/* Mobile Bottom Navigation Bar (compact 60px <= 15% mobile height) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-[60px] bg-[#0D1018]/95 backdrop-blur-md border-t border-white/10 grid grid-cols-5 items-center">
        {[
          { id: 'home' as NavTab, label: 'Feed', icon: <Home className="w-5 h-5" /> },
          { id: 'explore' as NavTab, label: 'Explore', icon: <Compass className="w-5 h-5" /> },
          { id: 'videos' as NavTab, label: 'Videos', icon: <Film className="w-5 h-5" /> },
          { id: 'messages' as NavTab, label: 'Chat', icon: <MessageCircle className="w-5 h-5" /> },
          { id: 'settings' as NavTab, label: 'Settings', icon: <Settings className="w-5 h-5" /> },
        ].map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                active ? 'text-indigo-400' : 'text-slate-400'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast Stack */}
      <div className="fixed bottom-20 lg:bottom-6 right-4 z-50 space-y-2 max-w-xs w-full pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto px-4 py-3 rounded-xl border text-xs font-medium shadow-xl backdrop-blur-md ${
              t.type === 'error'
                ? 'bg-rose-950/90 border-rose-500/40 text-rose-200'
                : t.type === 'success'
                  ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-200'
                  : 'bg-[#171B26]/95 border-white/15 text-slate-100'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SocialSphereApp />
    </ErrorBoundary>
  );
}
