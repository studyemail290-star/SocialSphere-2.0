import React, { useState } from 'react';
import { Eye, Image as ImageIcon, Loader2, Plus, X } from 'lucide-react';
import {
  createStory,
  formatRelativeTime,
  markStoryViewed,
  SAMPLE_MEDIA_GALLERY,
  uploadMedia,
} from '../lib/socialApi.ts';
import type { Profile, Story } from '../types/social.ts';
import { Avatar } from './Avatar.tsx';

interface StoriesBarProps {
  profile: Profile;
  stories: Story[];
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function StoriesBar({ profile, stories, onNotify }: StoriesBarProps) {
  const [creating, setCreating] = useState(false);
  const [activeStory, setActiveStory] = useState<Story | null>(null);
  const [caption, setCaption] = useState('');
  const [mediaUrl, setMediaUrl] = useState(SAMPLE_MEDIA_GALLERY[0].url);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const activeStories = stories.filter((s) => !s.expiresAt || s.expiresAt.toMillis() > Date.now());

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadMedia(file);
      if (uploaded.mediaType !== 'image') {
        onNotify('error', 'Stories support image files.');
        return;
      }
      setMediaUrl(uploaded.url);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Story upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleCreateStory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createStory({ profile, mediaUrl, caption });
      setCaption('');
      setCreating(false);
      onNotify('success', 'Story published for 24 hours.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to publish story');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenStory = (story: Story) => {
    setActiveStory(story);
    markStoryViewed(story.id, profile.uid);
  };

  return (
    <>
      <div className="bg-[#11141D] border border-white/10 rounded-2xl p-4">
        <div className="flex items-center gap-4 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="flex flex-col items-center gap-1.5 shrink-0 group cursor-pointer"
          >
            <div className="w-16 h-16 rounded-full border-2 border-dashed border-indigo-500/60 bg-indigo-500/10 flex items-center justify-center group-hover:bg-indigo-500/20 transition-colors">
              <Plus className="w-6 h-6 text-indigo-400" />
            </div>
            <span className="text-xs text-slate-300 font-medium max-w-[68px] truncate">Your Story</span>
          </button>

          {activeStories.map((story) => (
            <button
              key={story.id}
              type="button"
              onClick={() => handleOpenStory(story)}
              className="flex flex-col items-center gap-1.5 shrink-0 group cursor-pointer"
            >
              <div className="p-0.5 rounded-full bg-gradient-to-tr from-indigo-500 via-blue-500 to-sky-400">
                <div className="p-0.5 rounded-full bg-[#11141D]">
                  <Avatar src={story.authorAvatarUrl} name={story.authorDisplayName} size="lg" className="!w-14 !h-14" />
                </div>
              </div>
              <span className="text-xs text-slate-300 max-w-[68px] truncate">@{story.authorUsername}</span>
            </button>
          ))}

          {activeStories.length === 0 && (
            <div className="text-xs text-slate-500 pl-2">
              Share a 24-hour visual story with your followers.
            </div>
          )}
        </div>
      </div>

      {/* Create Story Modal */}
      {creating && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateStory}
            className="bg-[#11141D] border border-white/10 rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold font-display text-white">Create 24h Story</h3>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="aspect-[9/14] max-h-72 w-full rounded-xl overflow-hidden bg-slate-900 border border-white/10 relative">
              {mediaUrl && (
                <img
                  src={mediaUrl}
                  alt="Story preview"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              )}
              <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/80 via-black/40 to-transparent">
                <p className="text-sm text-white font-medium">{caption || 'Story preview caption...'}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 cursor-pointer">
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4 text-indigo-400" />}
                Upload Photo
                <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
              </label>
              {SAMPLE_MEDIA_GALLERY.map((item) => (
                <button
                  key={item.url}
                  type="button"
                  onClick={() => setMediaUrl(item.url)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs border transition-colors cursor-pointer ${
                    mediaUrl === item.url
                      ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300'
                      : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <input
              type="text"
              maxLength={280}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Add a short caption..."
              className="w-full bg-[#090B10] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-sm text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || uploading}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Publishing...' : 'Publish Story'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Story Viewer Modal */}
      {activeStory && (
        <div
          onClick={() => setActiveStory(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-sm w-full aspect-[9/16] max-h-[85vh] rounded-2xl overflow-hidden bg-slate-950 border border-white/15"
          >
            {activeStory.mediaUrl && (
              <img
                src={activeStory.mediaUrl}
                alt={activeStory.caption || 'Story'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            )}
            <div className="absolute inset-x-0 top-0 p-4 bg-gradient-to-b from-black/80 to-transparent flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Avatar src={activeStory.authorAvatarUrl} name={activeStory.authorDisplayName} size="sm" />
                <div>
                  <div className="text-sm font-semibold text-white">{activeStory.authorDisplayName}</div>
                  <div className="text-xs text-slate-300">
                    @{activeStory.authorUsername} · {formatRelativeTime(activeStory.createdAt)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveStory(null)}
                className="p-1.5 rounded-full bg-black/40 text-white hover:bg-black/60 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-black/90 via-black/50 to-transparent space-y-2">
              {activeStory.caption && <p className="text-sm text-white leading-relaxed">{activeStory.caption}</p>}
              <div className="flex items-center gap-1.5 text-xs text-slate-300 font-mono-num">
                <Eye className="w-3.5 h-3.5" />
                <span>{activeStory.viewsCount} views</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
