import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Check,
  CornerDownRight,
  Edit3,
  Flag,
  Heart,
  ImageOff,
  MessageCircle,
  MoreHorizontal,
  Send,
  Share2,
  Trash2,
} from 'lucide-react';
import {
  addCommentReply,
  addPostComment,
  deletePost,
  editPost,
  fetchCommentReplies,
  fetchPostComments,
  formatRelativeTime,
  hasUserLikedPost,
  incrementPostShare,
  submitReport,
  toggleBookmark,
  togglePostLike,
} from '../lib/socialApi.ts';
import type { Comment, CommentReply, Post, Profile } from '../types/social.ts';
import { Avatar } from './Avatar.tsx';

interface PostCardProps {
  post: Post;
  currentUser: Profile;
  isBookmarked: boolean;
  onOpenProfile: (uid: string) => void;
  onSelectHashtag: (tag: string) => void;
  onBookmarkChanged: (postId: string, bookmarked: boolean) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function PostCard({
  post,
  currentUser,
  isBookmarked,
  onOpenProfile,
  onSelectHashtag,
  onBookmarkChanged,
  onNotify,
}: PostCardProps) {
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(post.likesCount);
  const [commentCount, setCommentCount] = useState(post.commentsCount);
  const [shareCount, setShareCount] = useState(post.sharesCount);
  const [bookmarked, setBookmarked] = useState(isBookmarked);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentInput, setCommentInput] = useState('');
  const [replyTarget, setReplyTarget] = useState<Comment | null>(null);
  const [repliesByComment, setRepliesByComment] = useState<Record<string, CommentReply[]>>({});
  const [replyInput, setReplyInput] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState(post.content);
  const [mediaError, setMediaError] = useState(false);

  const isAuthor = post.authorUid === currentUser.uid;

  useEffect(() => {
    setLikeCount(post.likesCount);
    setCommentCount(post.commentsCount);
    setShareCount(post.sharesCount);
  }, [post.likesCount, post.commentsCount, post.sharesCount]);

  useEffect(() => {
    setBookmarked(isBookmarked);
  }, [isBookmarked]);

  useEffect(() => {
    let mounted = true;
    hasUserLikedPost(post.id, currentUser.uid)
      .then((res) => {
        if (mounted) setLiked(res);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [post.id, currentUser.uid]);

  const handleToggleLike = async () => {
    const next = !liked;
    setLiked(next);
    setLikeCount((c) => Math.max(0, c + (next ? 1 : -1)));
    try {
      await togglePostLike(post, currentUser);
    } catch (err) {
      setLiked(!next);
      setLikeCount((c) => Math.max(0, c + (next ? -1 : 1)));
      onNotify('error', err instanceof Error ? err.message : 'Failed to update like');
    }
  };

  const handleToggleBookmark = async () => {
    const next = !bookmarked;
    setBookmarked(next);
    onBookmarkChanged(post.id, next);
    try {
      await toggleBookmark(currentUser.uid, post.id, 'post');
      onNotify('success', next ? 'Saved to bookmarks.' : 'Removed from bookmarks.');
    } catch {
      setBookmarked(!next);
      onBookmarkChanged(post.id, !next);
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/?post=${post.id}`);
      await incrementPostShare(post.id);
      setShareCount((c) => c + 1);
      onNotify('success', 'Post link copied to clipboard.');
    } catch {
      onNotify('info', 'Share link ready.');
    }
  };

  const handleLoadComments = async () => {
    const nextOpen = !showComments;
    setShowComments(nextOpen);
    if (nextOpen) {
      setLoadingComments(true);
      try {
        const list = await fetchPostComments(post.id);
        setComments(list);
      } catch {
        onNotify('error', 'Could not load comments.');
      } finally {
        setLoadingComments(false);
      }
    }
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentInput.trim()) return;
    try {
      const created = await addPostComment(post, currentUser, commentInput);
      setComments((prev) => [...prev, created]);
      setCommentCount((c) => c + 1);
      setCommentInput('');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to comment');
    }
  };

  const handleLoadReplies = async (commentId: string) => {
    try {
      const list = await fetchCommentReplies(post.id, commentId);
      setRepliesByComment((prev) => ({ ...prev, [commentId]: list }));
    } catch {
      onNotify('error', 'Could not load replies.');
    }
  };

  const handleSubmitReply = async (e: React.FormEvent, comment: Comment) => {
    e.preventDefault();
    if (!replyInput.trim()) return;
    try {
      const created = await addCommentReply(post.id, comment, currentUser, replyInput);
      setRepliesByComment((prev) => ({
        ...prev,
        [comment.id]: [...(prev[comment.id] ?? []), created],
      }));
      setComments((prev) =>
        prev.map((c) => (c.id === comment.id ? { ...c, repliesCount: c.repliesCount + 1 } : c)),
      );
      setReplyInput('');
      setReplyTarget(null);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to reply');
    }
  };

  const handleSaveEdit = async () => {
    if (!editContent.trim()) return;
    try {
      await editPost(post.id, editContent);
      setEditing(false);
      onNotify('success', 'Post updated.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update post');
    }
  };

  const handleDelete = async () => {
    try {
      await deletePost(post);
      onNotify('success', 'Post deleted.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to delete post');
    }
  };

  const handleReport = async () => {
    setMenuOpen(false);
    try {
      await submitReport({ targetId: post.id, targetType: 'post', reason: 'Reported from feed' });
      onNotify('success', 'Report submitted for review.');
    } catch {
      onNotify('error', 'Failed to submit report.');
    }
  };

  const renderFormattedContent = (text: string) => {
    const parts = text.split(/(#[a-zA-Z0-9_]+)/g);
    return parts.map((part, idx) =>
      part.startsWith('#') && part.length > 1 ? (
        <button
          key={idx}
          type="button"
          onClick={() => onSelectHashtag(part.slice(1).toLowerCase())}
          className="text-indigo-400 hover:text-indigo-300 font-medium cursor-pointer"
        >
          {part}
        </button>
      ) : (
        <span key={idx}>{part}</span>
      ),
    );
  };

  return (
    <article className="bg-[#11141D] border border-white/10 rounded-2xl p-5 space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={() => onOpenProfile(post.authorUid)}
          className="flex items-center gap-3 text-left group cursor-pointer"
        >
          <Avatar src={post.authorAvatarUrl} name={post.authorDisplayName} size="md" />
          <div>
            <div className="text-sm font-semibold text-white group-hover:text-indigo-300 transition-colors">
              {post.authorDisplayName}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <span>@{post.authorUsername}</span>
              <span aria-hidden="true">·</span>
              <span>{formatRelativeTime(post.createdAt)}</span>
            </div>
          </div>
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Post options"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 mt-1 w-44 bg-[#171B26] border border-white/10 rounded-xl py-1.5 shadow-xl z-20">
              {isAuthor ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(true);
                      setMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs text-slate-200 hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit post
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      handleDelete();
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs text-rose-400 hover:bg-rose-500/10 flex items-center gap-2 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete post
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleReport}
                  className="w-full px-3.5 py-2 text-left text-xs text-amber-300 hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" /> Report post
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Body */}
      {editing ? (
        <div className="space-y-2.5">
          <textarea
            rows={3}
            maxLength={2000}
            value={editContent}
            onChange={(e) => setEditContent(e.target.value)}
            className="w-full bg-[#090B10] border border-white/15 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-indigo-500"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-3 py-1.5 rounded-lg bg-white/5 text-xs text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveEdit}
              className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" /> Save
            </button>
          </div>
        </div>
      ) : (
        post.content && (
          <p className="text-[15px] text-slate-200 leading-relaxed whitespace-pre-wrap break-words">
            {renderFormattedContent(post.content)}
          </p>
        )
      )}

      {/* Media */}
      {post.mediaUrl && post.mediaType !== 'none' && (
        <div className="rounded-xl overflow-hidden bg-[#090B10] border border-white/10">
          {post.mediaType === 'video' ? (
            <video
              src={post.mediaUrl}
              controls
              playsInline
              preload="metadata"
              className="w-full max-h-[480px] object-contain bg-black"
            />
          ) : mediaError ? (
            <div className="h-56 flex flex-col items-center justify-center gap-2 text-slate-500">
              <ImageOff className="w-7 h-7" />
              <span className="text-xs">Media unavailable</span>
            </div>
          ) : (
            <img
              src={post.mediaUrl}
              alt={post.content?.slice(0, 60) || 'Post media'}
              referrerPolicy="no-referrer"
              onError={() => setMediaError(true)}
              className="w-full max-h-[520px] object-cover"
            />
          )}
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center justify-between pt-1 border-t border-white/5">
        <div className="flex items-center gap-2 sm:gap-4">
          <button
            type="button"
            onClick={handleToggleLike}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              liked ? 'text-rose-400 bg-rose-500/10' : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Heart className={`w-4 h-4 ${liked ? 'fill-rose-400' : ''}`} />
            <span className="font-mono-num">{likeCount}</span>
          </button>

          <button
            type="button"
            onClick={handleLoadComments}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            <span className="font-mono-num">{commentCount}</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            <span className="font-mono-num">{shareCount}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleToggleBookmark}
          aria-label={bookmarked ? 'Remove bookmark' : 'Save bookmark'}
          className={`p-2 rounded-lg transition-colors cursor-pointer ${
            bookmarked ? 'text-indigo-400 bg-indigo-500/10' : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <Bookmark className={`w-4 h-4 ${bookmarked ? 'fill-indigo-400' : ''}`} />
        </button>
      </div>

      {/* Comments & Replies */}
      {showComments && (
        <div className="pt-3 border-t border-white/10 space-y-3">
          <form onSubmit={handleSubmitComment} className="flex items-center gap-2">
            <input
              type="text"
              maxLength={1000}
              value={commentInput}
              onChange={(e) => setCommentInput(e.target.value)}
              placeholder="Write a comment..."
              className="flex-1 bg-[#090B10] border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={!commentInput.trim()}
              className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>

          {loadingComments ? (
            <div className="text-xs text-slate-400 py-2">Loading comments...</div>
          ) : comments.length === 0 ? (
            <div className="text-xs text-slate-500 py-1">No comments yet. Start the conversation.</div>
          ) : (
            <div className="space-y-3">
              {comments.map((c) => {
                const replies = repliesByComment[c.id];
                return (
                  <div key={c.id} className="space-y-2">
                    <div className="flex items-start gap-2.5">
                      <Avatar src={c.authorAvatarUrl} name={c.authorDisplayName} size="xs" />
                      <div className="flex-1 bg-[#090B10] border border-white/5 rounded-xl px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenProfile(c.authorUid)}
                            className="text-xs font-semibold text-white hover:text-indigo-300 cursor-pointer"
                          >
                            @{c.authorUsername}
                          </button>
                          <span className="text-[11px] text-slate-500">{formatRelativeTime(c.createdAt)}</span>
                        </div>
                        <p className="text-xs text-slate-200 mt-1 break-words">{c.content}</p>
                        <div className="flex items-center gap-3 mt-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTarget(replyTarget?.id === c.id ? null : c);
                              if (!replies) handleLoadReplies(c.id);
                            }}
                            className="text-[11px] text-slate-400 hover:text-indigo-300 cursor-pointer"
                          >
                            Reply
                          </button>
                          {c.repliesCount > 0 && !replies && (
                            <button
                              type="button"
                              onClick={() => handleLoadReplies(c.id)}
                              className="text-[11px] text-indigo-400 hover:text-indigo-300 cursor-pointer"
                            >
                              View {c.repliesCount} {c.repliesCount === 1 ? 'reply' : 'replies'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {replies && replies.length > 0 && (
                      <div className="pl-8 space-y-2">
                        {replies.map((r) => (
                          <div key={r.id} className="flex items-start gap-2">
                            <CornerDownRight className="w-3.5 h-3.5 text-slate-600 mt-2 shrink-0" />
                            <div className="flex-1 bg-[#090B10]/80 border border-white/5 rounded-xl px-3 py-2">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-slate-200">@{r.authorUsername}</span>
                                <span className="text-[11px] text-slate-500">{formatRelativeTime(r.createdAt)}</span>
                              </div>
                              <p className="text-xs text-slate-300 mt-0.5">{r.content}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {replyTarget?.id === c.id && (
                      <form onSubmit={(e) => handleSubmitReply(e, c)} className="pl-8 flex items-center gap-2">
                        <input
                          type="text"
                          maxLength={1000}
                          value={replyInput}
                          onChange={(e) => setReplyInput(e.target.value)}
                          placeholder={`Reply to @${c.authorUsername}...`}
                          className="flex-1 bg-[#090B10] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                        />
                        <button
                          type="submit"
                          disabled={!replyInput.trim()}
                          className="px-3 py-1.5 rounded-lg bg-indigo-600 text-xs text-white font-medium cursor-pointer disabled:opacity-40"
                        >
                          Reply
                        </button>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
