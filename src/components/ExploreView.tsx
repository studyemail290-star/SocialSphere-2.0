import { useMemo, useState } from 'react';
import { Hash, Search, UserCheck, UserPlus, X } from 'lucide-react';
import { toggleFollowUser } from '../lib/socialApi.ts';
import type { Hashtag, Post, Profile, ShortVideo } from '../types/social.ts';
import { Avatar } from './Avatar.tsx';
import { PostCard } from './PostCard.tsx';

interface ExploreViewProps {
  currentUser: Profile;
  profiles: Profile[];
  posts: Post[];
  videos: ShortVideo[];
  hashtags: Hashtag[];
  followingSet: Set<string>;
  bookmarkedIds: Set<string>;
  activeHashtag: string | null;
  onClearHashtag: () => void;
  onSelectHashtag: (tag: string) => void;
  onOpenProfile: (uid: string) => void;
  onOpenVideos: () => void;
  onBookmarkChanged: (id: string, saved: boolean) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function ExploreView({
  currentUser,
  profiles,
  posts,
  videos,
  hashtags,
  followingSet,
  bookmarkedIds,
  activeHashtag,
  onClearHashtag,
  onSelectHashtag,
  onOpenProfile,
  onOpenVideos,
  onBookmarkChanged,
  onNotify,
}: ExploreViewProps) {
  const [queryText, setQueryText] = useState('');

  const normalizedQuery = queryText.trim().toLowerCase();

  const matchingProfiles = useMemo(() => {
    const others = profiles.filter((p) => p.uid !== currentUser.uid);
    if (!normalizedQuery) return others.slice(0, 6);
    return others.filter(
      (p) =>
        p.username.toLowerCase().includes(normalizedQuery) ||
        p.displayName.toLowerCase().includes(normalizedQuery) ||
        p.bio.toLowerCase().includes(normalizedQuery),
    );
  }, [profiles, currentUser.uid, normalizedQuery]);

  const matchingPosts = useMemo(() => {
    let filtered = posts;
    if (activeHashtag) {
      filtered = filtered.filter((p) => p.hashtags.includes(activeHashtag));
    }
    if (normalizedQuery) {
      const tagNeedle = normalizedQuery.startsWith('#') ? normalizedQuery.slice(1) : normalizedQuery;
      filtered = filtered.filter(
        (p) =>
          p.content.toLowerCase().includes(normalizedQuery) ||
          p.authorUsername.toLowerCase().includes(normalizedQuery) ||
          p.hashtags.some((h) => h.includes(tagNeedle)),
      );
    }
    return filtered;
  }, [posts, activeHashtag, normalizedQuery]);

  const matchingVideos = useMemo(() => {
    if (!normalizedQuery && !activeHashtag) return videos.slice(0, 6);
    return videos.filter((v) => {
      if (activeHashtag && !v.hashtags.includes(activeHashtag)) return false;
      if (!normalizedQuery) return true;
      return (
        v.caption.toLowerCase().includes(normalizedQuery) ||
        v.authorUsername.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [videos, activeHashtag, normalizedQuery]);

  const handleFollow = async (targetUid: string) => {
    try {
      await toggleFollowUser(currentUser, targetUid);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Follow action failed');
    }
  };

  return (
    <div className="space-y-6">
      {/* Search Bar */}
      <div className="bg-[#11141D] border border-white/10 rounded-2xl p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search creators, posts, videos, or #hashtags..."
            className="w-full bg-[#090B10] border border-white/10 rounded-xl pl-10 pr-10 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
          />
          {queryText && (
            <button
              type="button"
              onClick={() => setQueryText('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Trending Hashtags */}
        {hashtags.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <span className="text-xs text-slate-400 shrink-0">Trending:</span>
            {hashtags.slice(0, 8).map((h) => (
              <button
                key={h.tag}
                type="button"
                onClick={() => (activeHashtag === h.tag ? onClearHashtag() : onSelectHashtag(h.tag))}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium shrink-0 transition-colors cursor-pointer ${
                  activeHashtag === h.tag
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Hash className="w-3 h-3" />
                {h.tag}
                <span className="text-[11px] opacity-70 font-mono-num">({h.usageCount})</span>
              </button>
            ))}
          </div>
        )}

        {activeHashtag && (
          <div className="flex items-center justify-between pt-1 text-xs">
            <span className="text-indigo-300">
              Filtering by <span className="font-semibold">#{activeHashtag}</span>
            </span>
            <button
              type="button"
              onClick={onClearHashtag}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              Clear filter
            </button>
          </div>
        )}
      </div>

      {/* Recommended Creators */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold font-display text-white">Recommended Creators</h3>
        {matchingProfiles.length === 0 ? (
          <div className="bg-[#11141D] border border-white/10 rounded-2xl p-6 text-xs text-slate-400">
            No matching creators found.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {matchingProfiles.map((p) => {
              const following = followingSet.has(p.uid);
              return (
                <div
                  key={p.uid}
                  className="bg-[#11141D] border border-white/10 rounded-2xl p-4 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProfile(p.uid)}
                    className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                  >
                    <Avatar src={p.avatarUrl} name={p.displayName} size="md" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">{p.displayName}</div>
                      <div className="text-xs text-slate-400 truncate">
                        @{p.username} · <span className="font-mono-num">{p.followersCount}</span> followers
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFollow(p.uid)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 inline-flex items-center gap-1 cursor-pointer ${
                      following
                        ? 'bg-white/10 text-slate-200 hover:bg-white/15'
                        : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                    }`}
                  >
                    {following ? (
                      <>
                        <UserCheck className="w-3.5 h-3.5" /> Following
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" /> Follow
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Matching Videos Preview */}
      {matchingVideos.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold font-display text-white">Trending Short Videos</h3>
            <button
              type="button"
              onClick={onOpenVideos}
              className="text-xs text-indigo-400 hover:text-indigo-300 cursor-pointer"
            >
              Open Video Player
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {matchingVideos.map((v) => (
              <div
                key={v.id}
                onClick={onOpenVideos}
                className="aspect-[9/14] rounded-xl overflow-hidden bg-black border border-white/10 relative cursor-pointer group"
              >
                <video src={v.videoUrl} muted playsInline className="w-full h-full object-cover" />
                <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/85 to-transparent">
                  <div className="text-xs font-medium text-white truncate">@{v.authorUsername}</div>
                  <div className="text-[11px] text-slate-300 font-mono-num">{v.viewsCount} views</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Matching Posts */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold font-display text-white">Explore Posts</h3>
        {matchingPosts.length === 0 ? (
          <div className="bg-[#11141D] border border-white/10 rounded-2xl p-8 text-center text-sm text-slate-400">
            No posts match your search yet.
          </div>
        ) : (
          <div className="space-y-4">
            {matchingPosts.map((post) => (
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
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
