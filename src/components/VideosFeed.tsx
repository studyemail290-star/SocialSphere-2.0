import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  Eye,
  Film,
  Heart,
  Loader2,
  Maximize2,
  MessageCircle,
  Pause,
  Play,
  Plus,
  Send,
  Share2,
  Trash2,
  UserCheck,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  addVideoComment,
  createShortVideo,
  deleteShortVideo,
  fetchVideoComments,
  formatRelativeTime,
  hasUserLikedVideo,
  incrementVideoView,
  toggleBookmark,
  toggleFollowUser,
  toggleVideoLike,
  uploadMedia,
} from '../lib/socialApi.ts';
import type { Comment, Profile, ShortVideo } from '../types/social.ts';
import { Avatar } from './Avatar.tsx';

interface VideosFeedProps {
  videos: ShortVideo[];
  currentUser: Profile;
  followingSet: Set<string>;
  bookmarkedIds: Set<string>;
  autoplayDefault?: boolean;
  onOpenProfile: (uid: string) => void;
  onBookmarkChanged: (id: string, saved: boolean) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function VideosFeed({
  videos,
  currentUser,
  followingSet,
  bookmarkedIds,
  autoplayDefault = true,
  onOpenProfile,
  onBookmarkChanged,
  onNotify,
}: VideosFeedProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(!autoplayDefault);
  const [likedMap, setLikedMap] = useState<Record<string, boolean>>({});
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentInput, setCommentInput] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playerWrapperRef = useRef<HTMLDivElement | null>(null);
  const trackedViewsRef = useRef<Set<string>>(new Set());

  const activeVideo = videos[activeIndex] ?? null;

  useEffect(() => {
    if (activeIndex >= videos.length && videos.length > 0) {
      setActiveIndex(0);
    }
  }, [videos.length, activeIndex]);

  useEffect(() => {
    if (!activeVideo) return;
    if (!trackedViewsRef.current.has(activeVideo.id)) {
      trackedViewsRef.current.add(activeVideo.id);
      incrementVideoView(activeVideo.id);
    }
    hasUserLikedVideo(activeVideo.id, currentUser.uid)
      .then((liked) => setLikedMap((prev) => ({ ...prev, [activeVideo.id]: liked })))
      .catch(() => {});

    if (commentsOpen) {
      fetchVideoComments(activeVideo.id).then(setComments).catch(() => {});
    }
  }, [activeVideo?.id, currentUser.uid, commentsOpen]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (paused) {
      el.pause();
    } else {
      el.play().catch(() => {});
    }
  }, [paused, activeVideo?.id]);

  const handleTogglePlay = () => {
    setPaused((p) => !p);
  };

  const handleFullscreen = () => {
    const container = playerWrapperRef.current;
    if (!container) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      container.requestFullscreen?.().catch(() => {});
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoFile) {
      onNotify('error', 'Select an MP4, WEBM, or MOV video file first.');
      return;
    }
    setUploading(true);
    try {
      const uploaded = await uploadMedia(videoFile);
      if (uploaded.mediaType !== 'video') {
        throw new Error('Please choose a valid video file.');
      }
      await createShortVideo({
        profile: currentUser,
        videoUrl: uploaded.url,
        caption,
      });
      setVideoFile(null);
      setCaption('');
      setUploadOpen(false);
      setActiveIndex(0);
      onNotify('success', 'Short video published!');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Video upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleLike = async () => {
    if (!activeVideo) return;
    const prev = Boolean(likedMap[activeVideo.id]);
    setLikedMap((m) => ({ ...m, [activeVideo.id]: !prev }));
    try {
      await toggleVideoLike(activeVideo, currentUser);
    } catch (err) {
      setLikedMap((m) => ({ ...m, [activeVideo.id]: prev }));
      onNotify('error', err instanceof Error ? err.message : 'Failed to like video');
    }
  };

  const handleFollow = async () => {
    if (!activeVideo || activeVideo.authorUid === currentUser.uid) return;
    try {
      await toggleFollowUser(currentUser, activeVideo.authorUid);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Follow action failed');
    }
  };

  const handleBookmark = async () => {
    if (!activeVideo) return;
    const currentlySaved = bookmarkedIds.has(activeVideo.id);
    onBookmarkChanged(activeVideo.id, !currentlySaved);
    try {
      await toggleBookmark(currentUser.uid, activeVideo.id, 'video');
      onNotify('success', !currentlySaved ? 'Video saved.' : 'Removed from saved videos.');
    } catch {
      onBookmarkChanged(activeVideo.id, currentlySaved);
    }
  };

  const handleShare = async () => {
    if (!activeVideo) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/?video=${activeVideo.id}`);
      onNotify('success', 'Video link copied.');
    } catch {
      onNotify('info', 'Share link ready.');
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVideo || !commentInput.trim()) return;
    try {
      const created = await addVideoComment(activeVideo, currentUser, commentInput);
      setComments((prev) => [...prev, created]);
      setCommentInput('');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to comment');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold font-display text-white">Short Videos</h2>
          <p className="text-xs text-slate-400">Vertical 9:16 creator reels</p>
        </div>
        <button
          type="button"
          onClick={() => setUploadOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Upload Video
        </button>
      </div>

      {videos.length === 0 ? (
        <div className="bg-[#11141D] border border-white/10 rounded-2xl p-12 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center mx-auto">
            <Film className="w-7 h-7" />
          </div>
          <div className="space-y-1 max-w-sm mx-auto">
            <h3 className="text-lg font-semibold text-white font-display">No short videos yet</h3>
            <p className="text-sm text-slate-400">
              Upload your first vertical 9:16 MP4 or WebM clip to launch the SocialSphere video stream.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold text-white cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Upload First Video
          </button>
        </div>
      ) : activeVideo ? (
        <div className="flex flex-col lg:flex-row items-center justify-center gap-5">
          {/* 9:16 Video Player */}
          <div
            ref={playerWrapperRef}
            className="relative w-full max-w-[380px] aspect-[9/16] max-h-[78vh] rounded-2xl overflow-hidden bg-black border border-white/15 shadow-2xl"
          >
            <video
              ref={videoRef}
              key={activeVideo.id}
              src={activeVideo.videoUrl}
              loop
              muted={muted}
              autoPlay={autoplayDefault}
              playsInline
              onClick={handleTogglePlay}
              className="w-full h-full object-cover cursor-pointer"
            />

            {/* Top Player Controls */}
            <div className="absolute top-3 inset-x-3 flex items-center justify-between pointer-events-none">
              <span className="px-2.5 py-1 rounded-lg bg-black/55 backdrop-blur-sm text-xs font-mono-num text-white flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5" />
                {activeVideo.viewsCount}
              </span>
              <div className="flex items-center gap-2 pointer-events-auto">
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label={muted ? 'Unmute' : 'Mute'}
                  className="p-2 rounded-full bg-black/55 hover:bg-black/75 text-white cursor-pointer"
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={handleFullscreen}
                  aria-label="Fullscreen"
                  className="p-2 rounded-full bg-black/55 hover:bg-black/75 text-white cursor-pointer"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Center Pause Icon */}
            {paused && (
              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label="Play video"
                className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-black/55 backdrop-blur-sm text-white flex items-center justify-center cursor-pointer"
              >
                <Play className="w-6 h-6 fill-white ml-0.5" />
              </button>
            )}

            {/* Bottom Info Scrim */}
            <div className="absolute inset-x-0 bottom-0 p-4 pr-16 bg-gradient-to-t from-black/90 via-black/45 to-transparent space-y-2">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenProfile(activeVideo.authorUid)}
                  className="flex items-center gap-2 cursor-pointer"
                >
                  <Avatar src={activeVideo.authorAvatarUrl} name={activeVideo.authorDisplayName} size="sm" />
                  <span className="text-sm font-semibold text-white">@{activeVideo.authorUsername}</span>
                </button>
                {activeVideo.authorUid !== currentUser.uid && (
                  <button
                    type="button"
                    onClick={handleFollow}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer ${
                      followingSet.has(activeVideo.authorUid)
                        ? 'bg-white/15 text-white'
                        : 'bg-indigo-600 text-white hover:bg-indigo-500'
                    }`}
                  >
                    {followingSet.has(activeVideo.authorUid) ? (
                      <>
                        <UserCheck className="w-3 h-3" /> Following
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-3 h-3" /> Follow
                      </>
                    )}
                  </button>
                )}
              </div>
              {activeVideo.caption && (
                <p className="text-xs text-slate-200 leading-relaxed line-clamp-3">{activeVideo.caption}</p>
              )}
              <div className="text-[11px] text-slate-400">{formatRelativeTime(activeVideo.createdAt)}</div>
            </div>

            {/* Right Action Rail */}
            <div className="absolute right-3 bottom-5 flex flex-col items-center gap-3.5">
              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={paused ? 'Play' : 'Pause'}
                className="w-10 h-10 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer"
              >
                {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={handleLike}
                className="flex flex-col items-center gap-1 text-white cursor-pointer"
              >
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center ${
                    likedMap[activeVideo.id] ? 'bg-rose-500/25 text-rose-400' : 'bg-black/55 hover:bg-black/75'
                  }`}
                >
                  <Heart className={`w-5 h-5 ${likedMap[activeVideo.id] ? 'fill-rose-400' : ''}`} />
                </div>
                <span className="text-[11px] font-mono-num">{activeVideo.likesCount}</span>
              </button>

              <button
                type="button"
                onClick={() => setCommentsOpen((v) => !v)}
                className="flex flex-col items-center gap-1 text-white cursor-pointer"
              >
                <div className="w-10 h-10 rounded-full bg-black/55 hover:bg-black/75 flex items-center justify-center">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-mono-num">{activeVideo.commentsCount}</span>
              </button>

              <button
                type="button"
                onClick={handleBookmark}
                className="flex flex-col items-center gap-1 text-white cursor-pointer"
              >
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center ${
                    bookmarkedIds.has(activeVideo.id)
                      ? 'bg-indigo-500/25 text-indigo-400'
                      : 'bg-black/55 hover:bg-black/75'
                  }`}
                >
                  <Bookmark className={`w-5 h-5 ${bookmarkedIds.has(activeVideo.id) ? 'fill-indigo-400' : ''}`} />
                </div>
              </button>

              <button
                type="button"
                onClick={handleShare}
                className="w-10 h-10 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
              </button>

              {activeVideo.authorUid === currentUser.uid && (
                <button
                  type="button"
                  onClick={() => deleteShortVideo(activeVideo).then(() => onNotify('success', 'Video deleted.'))}
                  className="w-10 h-10 rounded-full bg-black/55 hover:bg-rose-600/60 text-rose-300 flex items-center justify-center cursor-pointer"
                  title="Delete video"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Navigation + Comments Side Panel */}
          <div className="flex flex-col gap-4 w-full max-w-sm">
            <div className="bg-[#11141D] border border-white/10 rounded-2xl p-4 flex items-center justify-between">
              <span className="text-xs text-slate-400 font-mono-num">
                Video {activeIndex + 1} of {videos.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={activeIndex === 0}
                  onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-30 text-white cursor-pointer"
                >
                  <ChevronUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={activeIndex >= videos.length - 1}
                  onClick={() => setActiveIndex((i) => Math.min(videos.length - 1, i + 1))}
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-30 text-white cursor-pointer"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            </div>

            {commentsOpen && (
              <div className="bg-[#11141D] border border-white/10 rounded-2xl p-4 space-y-3 max-h-[420px] flex flex-col">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-white">Comments</h4>
                  <button
                    type="button"
                    onClick={() => setCommentsOpen(false)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
                  {comments.length === 0 ? (
                    <p className="text-xs text-slate-500">No comments yet.</p>
                  ) : (
                    comments.map((c) => (
                      <div key={c.id} className="bg-[#090B10] border border-white/5 rounded-xl p-2.5 space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-white">@{c.authorUsername}</span>
                          <span className="text-slate-500">{formatRelativeTime(c.createdAt)}</span>
                        </div>
                        <p className="text-xs text-slate-300">{c.content}</p>
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={handleAddComment} className="flex items-center gap-2 pt-2 border-t border-white/10">
                  <input
                    type="text"
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    placeholder="Add a comment..."
                    className="flex-1 bg-[#090B10] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="submit"
                    disabled={!commentInput.trim()}
                    className="p-2 rounded-xl bg-indigo-600 text-white disabled:opacity-40 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Upload Video Modal */}
      {uploadOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleUploadSubmit}
            className="bg-[#11141D] border border-white/10 rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold font-display text-white">Upload Short Video</h3>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <label className="block border-2 border-dashed border-white/15 hover:border-indigo-500/60 rounded-xl p-6 text-center cursor-pointer transition-colors">
              <Film className="w-8 h-8 text-indigo-400 mx-auto mb-2" />
              <div className="text-sm font-medium text-white">
                {videoFile ? videoFile.name : 'Choose MP4, WEBM, or MOV file'}
              </div>
              <div className="text-xs text-slate-400 mt-1">Vertical 9:16 recommended · Max 50MB</div>
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                onChange={(e) => setVideoFile(e.target.files?.[0] ?? null)}
                className="hidden"
              />
            </label>

            <textarea
              rows={3}
              maxLength={1000}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write a caption and add #hashtags..."
              className="w-full bg-[#090B10] border border-white/10 rounded-xl p-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 resize-none"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="px-4 py-2 rounded-xl bg-white/5 text-sm text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploading || !videoFile}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-sm font-semibold text-white disabled:opacity-50 cursor-pointer"
              >
                {uploading && <Loader2 className="w-4 h-4 animate-spin" />}
                {uploading ? 'Uploading...' : 'Publish Reel'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
