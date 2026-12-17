import React, { useEffect, useRef, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { Check, CheckCheck, MessageSquarePlus, Send, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { getSocket } from '../lib/socket.ts';
import {
  formatRelativeTime,
  markMessagesRead,
  sendDirectMessage,
  startOrGetConversation,
} from '../lib/socialApi.ts';
import type { Conversation, Message, Profile } from '../types/social.ts';
import { Avatar } from './Avatar.tsx';

interface MessagesViewProps {
  currentUser: Profile;
  profilesMap: Record<string, Profile>;
  conversations: Conversation[];
  onlineUids: Set<string>;
  initialRecipientUid?: string | null;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function MessagesView({
  currentUser,
  profilesMap,
  conversations,
  onlineUids,
  initialRecipientUid,
  onNotify,
}: MessagesViewProps) {
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [typingByConv, setTypingByConv] = useState<Record<string, boolean>>({});
  const [newChatOpen, setNewChatOpen] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (initialRecipientUid && initialRecipientUid !== currentUser.uid) {
      startOrGetConversation(currentUser.uid, initialRecipientUid)
        .then((id) => setSelectedConvId(id))
        .catch(() => {});
    } else if (!selectedConvId && conversations.length > 0) {
      setSelectedConvId(conversations[0].id);
    }
  }, [initialRecipientUid, conversations, currentUser.uid, selectedConvId]);

  useEffect(() => {
    if (!selectedConvId) {
      setMessages([]);
      return;
    }

    const q = query(
      collection(db, 'conversations', selectedConvId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(100),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Message);
        setMessages(list);
        const hasUnread = list.some((m) => m.recipientUid === currentUser.uid && !m.isRead);
        if (hasUnread) {
          markMessagesRead(selectedConvId, list, currentUser.uid).catch(() => {});
          const otherUid = selectedConvId.split('_').find((u) => u !== currentUser.uid);
          if (otherUid) {
            getSocket()?.emit('message:read', { conversationId: selectedConvId, senderUid: otherUid });
          }
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${selectedConvId}/messages`),
    );

    return () => unsub();
  }, [selectedConvId, currentUser.uid]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const handleTyping = (payload: { conversationId: string; uid: string; isTyping: boolean }) => {
      if (payload.uid === currentUser.uid) return;
      setTypingByConv((prev) => ({ ...prev, [payload.conversationId]: payload.isTyping }));
    };

    socket.on('typing:update', handleTyping);
    return () => {
      socket.off('typing:update', handleTyping);
    };
  }, [currentUser.uid]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const activeConversation = conversations.find((c) => c.id === selectedConvId) ?? null;
  const activeOtherUid = activeConversation?.memberUids.find((u) => u !== currentUser.uid) ?? null;
  const activeOtherProfile = activeOtherUid ? profilesMap[activeOtherUid] : null;

  const handleTypingChange = (val: string) => {
    setDraft(val);
    if (!selectedConvId || !activeOtherUid) return;
    const socket = getSocket();
    socket?.emit('typing:start', { conversationId: selectedConvId, recipientUid: activeOtherUid });

    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      socket?.emit('typing:stop', { conversationId: selectedConvId, recipientUid: activeOtherUid });
    }, 1500);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOtherUid || !draft.trim()) return;
    const content = draft.trim();
    setDraft('');
    try {
      const { conversationId, messageId } = await sendDirectMessage({
        actor: currentUser,
        recipientUid: activeOtherUid,
        content,
      });
      const socket = getSocket();
      socket?.emit('typing:stop', { conversationId, recipientUid: activeOtherUid });
      socket?.emit('message:send', {
        conversationId,
        recipientUid: activeOtherUid,
        messageId,
        content,
      });
      socket?.emit('notification:ping', { recipientUid: activeOtherUid, type: 'message' });
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to send message');
    }
  };

  const otherCreators = Object.values(profilesMap).filter((p) => p.uid !== currentUser.uid);

  return (
    <div className="bg-[#11141D] border border-white/10 rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-[290px_1fr] h-[calc(100vh-140px)] min-h-[520px]">
      {/* Conversation List */}
      <div className="border-b md:border-b-0 md:border-r border-white/10 flex flex-col">
        <div className="p-4 border-b border-white/10 flex items-center justify-between">
          <h2 className="text-base font-bold font-display text-white">Messages</h2>
          <button
            type="button"
            onClick={() => setNewChatOpen(true)}
            className="p-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 cursor-pointer"
            title="New message"
          >
            <MessageSquarePlus className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-white/5">
          {conversations.length === 0 ? (
            <div className="p-6 text-center space-y-3">
              <p className="text-xs text-slate-400">No conversations yet.</p>
              <button
                type="button"
                onClick={() => setNewChatOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 text-xs font-semibold text-white cursor-pointer"
              >
                Start a Chat
              </button>
            </div>
          ) : (
            conversations.map((conv) => {
              const otherUid = conv.memberUids.find((u) => u !== currentUser.uid) ?? '';
              const other = profilesMap[otherUid];
              const isSelected = conv.id === selectedConvId;
              const isOnline = onlineUids.has(otherUid);

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setSelectedConvId(conv.id)}
                  className={`w-full p-3.5 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    isSelected ? 'bg-indigo-600/15' : 'hover:bg-white/5'
                  }`}
                >
                  <Avatar
                    src={other?.avatarUrl}
                    name={other?.displayName ?? 'Creator'}
                    size="md"
                    isOnline={isOnline}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white truncate">
                        {other?.displayName ?? 'Creator'}
                      </span>
                      <span className="text-[11px] text-slate-500 shrink-0">
                        {formatRelativeTime(conv.lastMessageAt)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 truncate mt-0.5">
                      {typingByConv[conv.id]
                        ? 'Typing...'
                        : conv.lastMessageText || 'Say hello...'}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Active Chat Thread */}
      <div className="flex flex-col min-h-0">
        {activeOtherProfile ? (
          <>
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Avatar
                  src={activeOtherProfile.avatarUrl}
                  name={activeOtherProfile.displayName}
                  size="sm"
                  isOnline={onlineUids.has(activeOtherProfile.uid)}
                />
                <div>
                  <div className="text-sm font-semibold text-white">{activeOtherProfile.displayName}</div>
                  <div className="text-xs text-slate-400">
                    @{activeOtherProfile.username} · {onlineUids.has(activeOtherProfile.uid) ? 'Online' : 'Offline'}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.map((m) => {
                const mine = m.senderUid === currentUser.uid;
                return (
                  <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-sm space-y-1 ${
                        mine
                          ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white'
                          : 'bg-[#191E2B] text-slate-100 border border-white/10'
                      }`}
                    >
                      <p className="break-words leading-relaxed">{m.content}</p>
                      <div
                        className={`flex items-center justify-end gap-1 text-[10px] ${
                          mine ? 'text-indigo-100/80' : 'text-slate-400'
                        }`}
                      >
                        <span>{formatRelativeTime(m.createdAt)}</span>
                        {mine &&
                          (m.isRead ? <CheckCheck className="w-3 h-3" /> : <Check className="w-3 h-3" />)}
                      </div>
                    </div>
                  </div>
                );
              })}

              {selectedConvId && typingByConv[selectedConvId] && (
                <div className="text-xs text-slate-400 italic pl-1">
                  {activeOtherProfile.displayName} is typing...
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            <form onSubmit={handleSend} className="p-3.5 border-t border-white/10 flex items-center gap-2.5">
              <input
                type="text"
                maxLength={2000}
                value={draft}
                onChange={(e) => handleTypingChange(e.target.value)}
                placeholder={`Message @${activeOtherProfile.username}...`}
                className="flex-1 bg-[#090B10] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-medium text-sm flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                Send
              </button>
            </form>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <MessageSquarePlus className="w-10 h-10 text-indigo-400" />
            <h3 className="text-base font-semibold text-white">Select or start a conversation</h3>
            <p className="text-xs text-slate-400 max-w-xs">
              Real-time messaging with instant delivery, online presence, typing indicators, and read receipts.
            </p>
          </div>
        )}
      </div>

      {/* New Chat Creator Picker */}
      {newChatOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#11141D] border border-white/10 rounded-2xl max-w-sm w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold font-display text-white">New Conversation</h3>
              <button
                type="button"
                onClick={() => setNewChatOpen(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto space-y-2">
              {otherCreators.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  No other registered creators yet. Invite someone to register and chat!
                </p>
              ) : (
                otherCreators.map((p) => (
                  <button
                    key={p.uid}
                    type="button"
                    onClick={async () => {
                      const id = await startOrGetConversation(currentUser.uid, p.uid);
                      setSelectedConvId(id);
                      setNewChatOpen(false);
                    }}
                    className="w-full p-2.5 rounded-xl hover:bg-white/5 flex items-center gap-3 text-left cursor-pointer"
                  >
                    <Avatar src={p.avatarUrl} name={p.displayName} size="sm" isOnline={onlineUids.has(p.uid)} />
                    <div>
                      <div className="text-sm font-medium text-white">{p.displayName}</div>
                      <div className="text-xs text-slate-400">@{p.username}</div>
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
