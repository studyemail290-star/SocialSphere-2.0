import React, { useEffect, useState } from 'react';
import { Loader2, LogOut, Save, Shield } from 'lucide-react';
import { logOut } from '../lib/firebase.ts';
import { updateMySettings } from '../lib/socialApi.ts';
import type { Profile, UserSettings } from '../types/social.ts';

interface SettingsViewProps {
  profile: Profile;
  settings: UserSettings | null;
  onSettingsUpdated: (next: UserSettings) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function SettingsView({
  profile,
  settings,
  onSettingsUpdated,
  onNotify,
}: SettingsViewProps) {
  const [isPrivate, setIsPrivate] = useState(settings?.isPrivate ?? false);
  const [allowMessagesFrom, setAllowMessagesFrom] = useState<'everyone' | 'following'>(
    settings?.allowMessagesFrom ?? 'everyone',
  );
  const [emailNotifications, setEmailNotifications] = useState(settings?.emailNotifications ?? true);
  const [pushNotifications, setPushNotifications] = useState(settings?.pushNotifications ?? true);
  const [autoplayVideos, setAutoplayVideos] = useState(settings?.autoplayVideos ?? true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings) {
      setIsPrivate(settings.isPrivate);
      setAllowMessagesFrom(settings.allowMessagesFrom);
      setEmailNotifications(settings.emailNotifications);
      setPushNotifications(settings.pushNotifications);
      setAutoplayVideos(settings.autoplayVideos);
    }
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateMySettings({
        isPrivate,
        allowMessagesFrom,
        emailNotifications,
        pushNotifications,
        autoplayVideos,
      });
      onSettingsUpdated({
        uid: profile.uid,
        isPrivate,
        allowMessagesFrom,
        emailNotifications,
        pushNotifications,
        autoplayVideos,
        updatedAt: settings?.updatedAt ?? null,
      });
      onNotify('success', 'Account settings saved.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold font-display text-white">Account & Privacy Settings</h2>
        <p className="text-xs text-slate-400">Signed in as @{profile.username}</p>
      </div>

      <form onSubmit={handleSave} className="bg-[#11141D] border border-white/10 rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <div className="text-sm font-medium text-white">Private Account</div>
            <div className="text-xs text-slate-400">Limit visibility of new interactions</div>
          </div>
          <input
            type="checkbox"
            checked={isPrivate}
            onChange={(e) => setIsPrivate(e.target.checked)}
            className="w-4 h-4 accent-indigo-500 cursor-pointer"
          />
        </div>

        <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <div className="text-sm font-medium text-white">Direct Messages</div>
            <div className="text-xs text-slate-400">Choose who can message you directly</div>
          </div>
          <select
            value={allowMessagesFrom}
            onChange={(e) => setAllowMessagesFrom(e.target.value as 'everyone' | 'following')}
            className="bg-[#090B10] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
          >
            <option value="everyone">Everyone</option>
            <option value="following">People I follow</option>
          </select>
        </div>

        <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <div className="text-sm font-medium text-white">Push & Live Notifications</div>
            <div className="text-xs text-slate-400">Receive alerts for likes, comments, and messages</div>
          </div>
          <input
            type="checkbox"
            checked={pushNotifications}
            onChange={(e) => setPushNotifications(e.target.checked)}
            className="w-4 h-4 accent-indigo-500 cursor-pointer"
          />
        </div>

        <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <div className="text-sm font-medium text-white">Email Activity Summaries</div>
            <div className="text-xs text-slate-400">Weekly digest of creator highlights</div>
          </div>
          <input
            type="checkbox"
            checked={emailNotifications}
            onChange={(e) => setEmailNotifications(e.target.checked)}
            className="w-4 h-4 accent-indigo-500 cursor-pointer"
          />
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-white">Autoplay Short Videos</div>
            <div className="text-xs text-slate-400">Automatically play 9:16 reels when opening Videos</div>
          </div>
          <input
            type="checkbox"
            checked={autoplayVideos}
            onChange={(e) => setAutoplayVideos(e.target.checked)}
            className="w-4 h-4 accent-indigo-500 cursor-pointer"
          />
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-white/10">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Shield className="w-4 h-4 text-indigo-400" />
            <span>Protected by strict owner-only database rules</span>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save Settings
          </button>
        </div>
      </form>

      <div className="bg-[#11141D] border border-white/10 rounded-2xl p-5 flex items-center justify-between">
        <div>
          <div className="text-sm font-semibold text-white">Sign out of SocialSphere</div>
          <div className="text-xs text-slate-400">End your current session on this browser</div>
        </div>
        <button
          type="button"
          onClick={() => logOut()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-semibold cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>
    </div>
  );
}
