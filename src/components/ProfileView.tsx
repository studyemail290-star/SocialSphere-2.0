import React, { useState } from 'react';
import {
  Bookmark,
  Camera,
  Edit3,
  Film,
  Grid,
  Globe,
  Loader2,
  MessageCircle,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  DEFAULT_COVER_IMAGE,
  toggleFollowUser,
  updateMyProfile,
  uploadMedia,
} from '../lib/socialApi.ts';
import type { Follow, Post, Profile, ShortVideo } from '../types/social.ts';
import { Avatar } from './Avatar.tsx';
import { PostCard } from './PostCard.tsx';

interface ProfileViewProps {
  profile: Profile;
  currentUser: Profile;
  posts: Post[];
  videos: ShortVideo[];
  savedPosts: Post[];
  follows: Follow[];
  profilesMap: Record<string, Profile>;
  isFollowing: boolean;
  bookmarkedIds: Set<string>;
  onOpenProfile: (uid: string) => void;
  onMessageUser: (uid: string) => void;
  onSelectHashtag: (tag: string) => void;
  onBookmarkChanged: (id: string, saved: boolean) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function ProfileView({
  profile,
  currentUser,
  posts,
  videos,
  savedPosts,
  follows,
  profilesMap,
  isFollowing,
  bookmarkedIds,
  onOpenProfile,
  onMessageUser,
  onSelectHashtag,
  onBookmarkChanged,
  onNotify,
}: ProfileViewProps) {
  const [tab, setTab] = useState<'posts' | 'videos' | 'saved'>('posts');
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio);
  const [website, setWebsite] = useState(profile.website);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl);
  const [coverUrl, setCoverUrl] = useState(profile.coverUrl || DEFAULT_COVER_IMAGE);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<'avatar' | 'cover' | null>(null);
  const [connectionsModal, setConnectionsModal] = useState<'followers' | 'following' | null>(null);

  const isMe = profile.uid === currentUser.uid;
  const userPosts = posts.filter((p) => p.authorUid === profile.uid);
  const userVideos = videos.filter((v) => v.authorUid === profile.uid);

  const followersList = follows
    .filter((f) => f.followingUid === profile.uid)
    .map((f) => profilesMap[f.followerUid])
    .filter(Boolean);
  const followingList = follows
    .filter((f) => f.followerUid === profile.uid)
    .map((f) => profilesMap[f.followingUid])
    .filter(Boolean);

  const handleUploadAsset = async (e: React.ChangeEvent<HTMLInputElement>, target: 'avatar' | 'cover') => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingField(target);
    try {
      const uploaded = await uploadMedia(file);
      if (uploaded.mediaType !== 'image') {
        throw new Error('Please upload an image file.');
      }
      if (target === 'avatar') setAvatarUrl(uploaded.url);
      else setCoverUrl(uploaded.url);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadingField(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateMyProfile({ displayName, bio, avatarUrl, coverUrl, website });
      setEditing(false);
      onNotify('success', 'Profile updated.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handleFollow = async () => {
    try {
      await toggleFollowUser(currentUser, profile.uid);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Follow action failed');
    }
  };

  return (
    <div className="space-y-6">
      {/* Cover & Identity Header */}
      <div className="bg-[#11141D] border border-white/10 rounded-2xl overflow-hidden">
        <div className="h-44 sm:h-56 bg-slate-900 relative">
          <img
            src={profile.coverUrl || DEFAULT_COVER_IMAGE}
            alt="Profile cover"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#11141D] via-transparent to-transparent" />
        </div>

        <div className="px-6 pb-6 -mt-12 relative z-10 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <Avatar
              src={profile.avatarUrl}
              name={profile.displayName}
              size="xl"
              className="ring-4 ring-[#11141D] rounded-full"
            />

            <div className="flex items-center gap-2.5">
              {isMe ? (
                <button
                  type="button"
                  onClick={() => {
                    setDisplayName(profile.displayName);
                    setBio(profile.bio);
                    setWebsite(profile.website);
                    setAvatarUrl(profile.avatarUrl);
                    setCoverUrl(profile.coverUrl || DEFAULT_COVER_IMAGE);
                    setEditing(true);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Profile
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleFollow}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                      isFollowing
                        ? 'bg-white/10 hover:bg-white/15 text-white'
                        : 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white'
                    }`}
                  >
                    {isFollowing ? (
                      <>
                        <UserCheck className="w-3.5 h-3.5" /> Following
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" /> Follow
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onMessageUser(profile.uid)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Message
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold font-display text-white">{profile.displayName}</h1>
            <p className="text-sm text-slate-400">@{profile.username}</p>
            {profile.bio && <p className="text-sm text-slate-200 max-w-2xl pt-1 leading-relaxed">{profile.bio}</p>}
            {profile.website && (
              <a
                href={profile.website.startsWith('http') ? profile.website : `https://${profile.website}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-indigo-400 hover:text-indigo-300 pt-1"
              >
                <Globe className="w-3.5 h-3.5" />
                {profile.website}
              </a>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-2 border-t border-white/10 text-sm">
            <div>
              <span className="font-bold font-mono-num text-white">{userPosts.length}</span>{' '}
              <span className="text-slate-400">Posts</span>
            </div>
            <div>
              <span className="font-bold font-mono-num text-white">{userVideos.length}</span>{' '}
              <span className="text-slate-400">Videos</span>
            </div>
            <button
              type="button"
              onClick={() => setConnectionsModal('followers')}
              className="hover:text-indigo-300 transition-colors cursor-pointer"
            >
              <span className="font-bold font-mono-num text-white">{profile.followersCount}</span>{' '}
              <span className="text-slate-400">Followers</span>
            </button>
            <button
              type="button"
              onClick={() => setConnectionsModal('following')}
              className="hover:text-indigo-300 transition-colors cursor-pointer"
            >
              <span className="font-bold font-mono-num text-white">{profile.followingCount}</span>{' '}
              <span className="text-slate-400">Following</span>
            </button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-white/10 pb-3">
        <button
          type="button"
          onClick={() => setTab('posts')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
            tab === 'posts' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <Grid className="w-3.5 h-3.5" /> Posts
        </button>
        <button
          type="button"
          onClick={() => setTab('videos')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
            tab === 'videos' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <Film className="w-3.5 h-3.5" /> Videos
        </button>
        {isMe && (
          <button
            type="button"
            onClick={() => setTab('saved')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
              tab === 'saved' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" /> Saved ({savedPosts.length})
          </button>
        )}
      </div>

      {/* Tab Content */}
      {tab === 'posts' && (
        <div className="space-y-4">
          {userPosts.length === 0 ? (
            <div className="bg-[#11141D] border border-white/10 rounded-2xl p-10 text-center text-sm text-slate-400">
              No posts shared yet.
            </div>
          ) : (
            userPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUser={currentUser}
                isBookmarked={bookmarkedIds.has(post.id)}
                onOpenProfile={onOpenProfile}
                onSelectHashtag={onSelectHashtag}
                onBookmarkChanged={onBookmarkChanged}
                onNotify={onNotify}
              />
            ))
          )}
        </div>
      )}

      {tab === 'videos' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {userVideos.length === 0 ? (
            <div className="col-span-full bg-[#11141D] border border-white/10 rounded-2xl p-10 text-center text-sm text-slate-400">
              No short videos uploaded yet.
            </div>
          ) : (
            userVideos.map((v) => (
              <div
                key={v.id}
                className="aspect-[9/16] rounded-xl overflow-hidden bg-black border border-white/10 relative"
              >
                <video src={v.videoUrl} controls playsInline className="w-full h-full object-cover" />
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'saved' && isMe && (
        <div className="space-y-4">
          {savedPosts.length === 0 ? (
            <div className="bg-[#11141D] border border-white/10 rounded-2xl p-10 text-center text-sm text-slate-400">
              Posts you bookmark appear here.
            </div>
          ) : (
            savedPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUser={currentUser}
                isBookmarked={true}
                onOpenProfile={onOpenProfile}
                onSelectHashtag={onSelectHashtag}
                onBookmarkChanged={onBookmarkChanged}
                onNotify={onNotify}
              />
            ))
          )}
        </div>
      )}

      {/* Edit Profile Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveProfile}
            className="bg-[#11141D] border border-white/10 rounded-2xl max-w-md w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold font-display text-white">Edit Profile</h3>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center gap-4">
              <Avatar src={avatarUrl} name={displayName} size="lg" />
              <div className="flex flex-col gap-2">
                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 cursor-pointer">
                  {uploadingField === 'avatar' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                  Upload Avatar
                  <input type="file" accept="image/*" onChange={(e) => handleUploadAsset(e, 'avatar')} className="hidden" />
                </label>
                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 cursor-pointer">
                  {uploadingField === 'cover' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                  Upload Cover Banner
                  <input type="file" accept="image/*" onChange={(e) => handleUploadAsset(e, 'cover')} className="hidden" />
                </label>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Display Name</label>
              <input
                type="text"
                required
                maxLength={60}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full bg-[#090B10] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Bio</label>
              <textarea
                rows={3}
                maxLength={280}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full bg-[#090B10] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500 resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Website</label>
              <input
                type="text"
                maxLength={200}
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="https://yoursite.com"
                className="w-full bg-[#090B10] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="px-4 py-2 rounded-xl bg-white/5 text-sm text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Followers / Following Modal */}
      {connectionsModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#11141D] border border-white/10 rounded-2xl max-w-sm w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold font-display text-white capitalize">
                {connectionsModal}
              </h3>
              <button
                type="button"
                onClick={() => setConnectionsModal(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto space-y-2">
              {(connectionsModal === 'followers' ? followersList : followingList).length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">No users in this list yet.</p>
              ) : (
                (connectionsModal === 'followers' ? followersList : followingList).map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => {
                      setConnectionsModal(null);
                      onOpenProfile(u.uid);
                    }}
                    className="w-full p-2.5 rounded-xl hover:bg-white/5 flex items-center gap-3 text-left cursor-pointer"
                  >
                    <Avatar src={u.avatarUrl} name={u.displayName} size="sm" />
                    <div>
                      <div className="text-sm font-medium text-white">{u.displayName}</div>
                      <div className="text-xs text-slate-400">@{u.username}</div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
