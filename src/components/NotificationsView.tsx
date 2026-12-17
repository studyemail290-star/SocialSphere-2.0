import { Bell, CheckCheck, Heart, MessageCircle, Reply, UserPlus } from 'lucide-react';
import {
  formatRelativeTime,
  markAllNotificationsRead,
  markNotificationRead,
} from '../lib/socialApi.ts';
import type { NotificationItem } from '../types/social.ts';
import { Avatar } from './Avatar.tsx';

interface NotificationsViewProps {
  notifications: NotificationItem[];
  onOpenProfile: (uid: string) => void;
  onOpenMessages: (uid: string) => void;
}

export function NotificationsView({
  notifications,
  onOpenProfile,
  onOpenMessages,
}: NotificationsViewProps) {
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const getIcon = (type: NotificationItem['type']) => {
    switch (type) {
      case 'like':
        return <Heart className="w-4 h-4 text-rose-400 fill-rose-400" />;
      case 'comment':
        return <MessageCircle className="w-4 h-4 text-indigo-400" />;
      case 'reply':
        return <Reply className="w-4 h-4 text-blue-400" />;
      case 'follow':
        return <UserPlus className="w-4 h-4 text-emerald-400" />;
      default:
        return <Bell className="w-4 h-4 text-indigo-400" />;
    }
  };

  const getLabel = (n: NotificationItem) => {
    switch (n.type) {
      case 'like':
        return 'liked your post';
      case 'comment':
        return 'commented on your post';
      case 'reply':
        return 'replied to your comment';
      case 'follow':
        return 'started following you';
      case 'message':
        return 'sent you a message';
      default:
        return 'mentioned you';
    }
  };

  const handleClick = (item: NotificationItem) => {
    if (!item.isRead) {
      markNotificationRead(item.id).catch(() => {});
    }
    if (item.type === 'message') {
      onOpenMessages(item.actorUid);
    } else {
      onOpenProfile(item.actorUid);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold font-display text-white">Notifications</h2>
          <p className="text-xs text-slate-400 font-mono-num">{unreadCount} unread</p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => markAllNotificationsRead(notifications)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 cursor-pointer"
          >
            <CheckCheck className="w-4 h-4 text-indigo-400" />
            Mark all read
          </button>
        )}
      </div>

      <div className="bg-[#11141D] border border-white/10 rounded-2xl divide-y divide-white/5 overflow-hidden">
        {notifications.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Bell className="w-8 h-8 text-slate-500 mx-auto" />
            <p className="text-sm text-slate-400">You are all caught up.</p>
          </div>
        ) : (
          notifications.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => handleClick(n)}
              className={`w-full p-4 flex items-start gap-3.5 text-left transition-colors cursor-pointer ${
                n.isRead ? 'hover:bg-white/5' : 'bg-indigo-600/10 hover:bg-indigo-600/15'
              }`}
            >
              <Avatar src={n.actorAvatarUrl} name={n.actorDisplayName} size="md" />
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm text-slate-200">
                    <span className="font-semibold text-white">{n.actorDisplayName}</span>{' '}
                    <span className="text-slate-400">{getLabel(n)}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {getIcon(n.type)}
                    <span className="text-xs text-slate-500">{formatRelativeTime(n.createdAt)}</span>
                  </div>
                </div>
                {n.previewText && (
                  <p className="text-xs text-slate-400 truncate">{n.previewText}</p>
                )}
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
