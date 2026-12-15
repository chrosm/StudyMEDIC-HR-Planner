import React, { useEffect, useRef, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  BellOff,
  BellRing,
  Hash,
  MessageSquare,
  Send,
  SlidersHorizontal,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  ChatChannel,
  ChatMessage,
  GENERATED_ASSETS,
  TeamMemberProfile,
  UserAccount,
} from '../types/hr';
import {
  buildDmChannelId,
  deleteChatMessage,
  openOrCreateDmChannel,
  sendChatMessage,
} from '../services/hrService';
import {
  CHAT_SOUND_PRESETS,
  ChatAlertMode,
  ChatSoundPreset,
  ChatSoundSettings,
  playChatChime,
  unlockChatAudio,
} from '../utils/sound';
import { TeamAvatar } from './TeamAvatar';

export interface PendingChatAlert {
  channelId: string;
  channelTitle: string;
  senderName: string;
  preview: string;
}

interface TeamChatViewProps {
  currentUser: UserAccount;
  directory: TeamMemberProfile[];
  channels: ChatChannel[];
  activeChannelId: string;
  onSelectChannel: (channelId: string) => void;
  unreadByChannel: Record<string, number>;
  soundSettings: ChatSoundSettings;
  onUpdateSoundSettings: (next: ChatSoundSettings) => void;
  pendingAlerts: PendingChatAlert[];
  isRinging: boolean;
  onSilenceInstance: () => void;
  onReplySent: (channelId: string) => void;
}

function formatMessageTime(ts: unknown): string {
  if (!ts || typeof ts !== 'object') return 'Just now';
  const maybe = ts as { toDate?: () => Date };
  if (typeof maybe.toDate !== 'function') return 'Just now';
  return maybe.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function TeamChatView({
  currentUser,
  directory,
  channels,
  activeChannelId,
  onSelectChannel,
  unreadByChannel,
  soundSettings,
  onUpdateSoundSettings,
  pendingAlerts,
  isRinging,
  onSilenceInstance,
  onReplySent,
}: TeamChatViewProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [openingDmUid, setOpeningDmUid] = useState<string | null>(null);
  const [soundOptionsOpen, setSoundOptionsOpen] = useState(false);
  const [chatError, setChatError] = useState<Error | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  if (chatError) {
    throw chatError;
  }

  const teamChannels = channels.filter((c) => c.type === 'team');
  const activeChannel = channels.find((c) => c.channelId === activeChannelId) || teamChannels[0];
  const channelExists = Boolean(activeChannel);

  const myDirectoryEntry = directory.find((m) => m.uid === currentUser.uid);
  const myAvatarUrl =
    myDirectoryEntry?.avatarUrl ||
    (currentUser.role === 'manager'
      ? GENERATED_ASSETS.avatarManager
      : GENERATED_ASSETS.avatarOnboarding);

  const peers = directory.filter((m) => m.active && m.uid !== currentUser.uid);

  const activePendingAlert = activeChannel
    ? pendingAlerts.find((a) => a.channelId === activeChannel.channelId)
    : undefined;

  // Subscribe to messages for the active channel only once the parent channel doc exists
  useEffect(() => {
    if (!channelExists || !activeChannel?.channelId) {
      setMessages([]);
      return;
    }

    const msgQuery = query(
      collection(db, 'chat_channels', activeChannel.channelId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(100)
    );

    const unsub = onSnapshot(
      msgQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessage, 'id'>),
        }));
        setMessages(list);
      },
      (err) => {
        try {
          handleFirestoreError(
            err,
            OperationType.LIST,
            `chat_channels/${activeChannel.channelId}/messages`
          );
        } catch (wrapped) {
          setChatError(wrapped as Error);
        }
      }
    );

    return unsub;
  }, [channelExists, activeChannel?.channelId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeChannel?.channelId]);

  const handleOpenDm = async (peer: TeamMemberProfile) => {
    void unlockChatAudio();
    setOpeningDmUid(peer.uid);
    try {
      const dmId = await openOrCreateDmChannel(currentUser, peer);
      onSelectChannel(dmId);
    } finally {
      setOpeningDmUid(null);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeChannel || !draft.trim() || sending) return;
    void unlockChatAudio();
    const textToSend = draft.trim();
    setDraft('');
    setSending(true);
    try {
      await sendChatMessage(activeChannel.channelId, textToSend, currentUser, myAvatarUrl);
      onReplySent(activeChannel.channelId);
    } finally {
      setSending(false);
    }
  };

  const handleSelectPreset = async (preset: ChatSoundPreset) => {
    await unlockChatAudio();
    onUpdateSoundSettings({ ...soundSettings, preset, enabled: true });
    await playChatChime({ preset, volume: soundSettings.volume, force: true });
  };

  const handleVolumeChange = async (volume: number) => {
    await unlockChatAudio();
    onUpdateSoundSettings({ ...soundSettings, volume });
    await playChatChime({ preset: soundSettings.preset, volume, force: true });
  };

  const handleAlertModeChange = (alertMode: ChatAlertMode) => {
    onUpdateSoundSettings({ ...soundSettings, alertMode });
  };

  const handleIntervalChange = (repeatIntervalMs: number) => {
    onUpdateSoundSettings({ ...soundSettings, repeatIntervalMs });
  };

  const handleTestSound = async () => {
    await unlockChatAudio();
    await playChatChime({
      preset: soundSettings.preset,
      volume: soundSettings.volume,
      force: true,
    });
  };

  const activeHeaderTitle = (() => {
    if (!activeChannel) return 'HR Team Chat';
    if (activeChannel.type === 'team') return activeChannel.title;
    const peerUid = activeChannel.participantUids.find((p) => p !== currentUser.uid);
    const peer = directory.find((m) => m.uid === peerUid);
    return peer ? peer.displayName : activeChannel.title;
  })();

  const activeHeaderSubtitle = (() => {
    if (!activeChannel) return 'Select a channel or colleague to start messaging';
    if (activeChannel.type === 'team') return activeChannel.description;
    const peerUid = activeChannel.participantUids.find((p) => p !== currentUser.uid);
    const peer = directory.find((m) => m.uid === peerUid);
    return peer ? `${peer.jobTitle} · ${peer.department}` : activeChannel.description;
  })();

  const activePresetLabel =
    CHAT_SOUND_PRESETS.find((p) => p.id === soundSettings.preset)?.label || 'Studio Chime';

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Team Chat
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Real-time messaging for HR team channels and direct member coordination.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isRinging && (
            <button
              type="button"
              onClick={onSilenceInstance}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 text-white hover:bg-amber-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BellOff className="w-3.5 h-3.5" />
              <span>Silence Alert</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              void unlockChatAudio();
              onUpdateSoundSettings({
                ...soundSettings,
                enabled: !soundSettings.enabled,
              });
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              soundSettings.enabled
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {soundSettings.enabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            <span>
              {soundSettings.enabled ? `${activePresetLabel} On` : 'Sound Muted'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              void unlockChatAudio();
              setSoundOptionsOpen((prev) => !prev);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              soundOptionsOpen
                ? 'bg-slate-900 border-slate-900 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Sound Options</span>
          </button>
        </div>
      </div>

      {/* Sound Options Panel */}
      {soundOptionsOpen && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Notification Sound Options
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Choose your tone, volume, and repeat behavior for incoming messages.
              </p>
            </div>
            <button
              type="button"
              onClick={handleTestSound}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
            >
              Preview Selected Sound
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Sound Tone Presets */}
            <div className="lg:col-span-7 space-y-2">
              <p className="text-xs font-medium text-slate-700">Notification Tone</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {CHAT_SOUND_PRESETS.map((preset) => {
                  const selected = soundSettings.preset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPreset(preset.id)}
                      className={`text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <span className="block text-xs font-semibold truncate">
                        {preset.label}
                      </span>
                      <span
                        className={`block text-[11px] truncate mt-0.5 ${
                          selected ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {preset.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Behavior, Repeat Interval & Volume */}
            <div className="lg:col-span-5 space-y-4">
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-700">Alert Behavior</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleAlertModeChange('repeat_until_reply')}
                    className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                      soundSettings.alertMode === 'repeat_until_reply'
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Ring Until Reply
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAlertModeChange('single')}
                    className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                      soundSettings.alertMode === 'single'
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Play Once
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-slate-700">Repeat Interval</p>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {[
                      { label: '2.5s', ms: 2500 },
                      { label: '3.5s', ms: 3500 },
                      { label: '6s', ms: 6000 },
                    ].map((opt) => (
                      <button
                        key={opt.ms}
                        type="button"
                        disabled={soundSettings.alertMode !== 'repeat_until_reply'}
                        onClick={() => handleIntervalChange(opt.ms)}
                        className={`flex-1 py-1 text-xs font-mono tabular-nums font-medium rounded-md transition-colors cursor-pointer disabled:opacity-40 ${
                          soundSettings.repeatIntervalMs === opt.ms
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-slate-700">Volume</p>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {[
                      { label: 'Soft', val: 0.35 },
                      { label: 'Med', val: 0.75 },
                      { label: 'Loud', val: 1.0 },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => handleVolumeChange(opt.val)}
                        className={`flex-1 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                          Math.abs(soundSettings.volume - opt.val) < 0.05
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Two-Pane Chat Container */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 h-[calc(100vh-14rem)] min-h-[520px]">
        {/* Left Channels & Member DMs */}
        <aside className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col overflow-y-auto bg-slate-50/50">
          <div className="p-4 space-y-5">
            <div>
              <p className="text-xs font-semibold text-slate-500 px-2 mb-2">
                Team Channels
              </p>
              <div className="space-y-1">
                {teamChannels.map((ch) => {
                  const isActive = activeChannel?.channelId === ch.channelId;
                  const unread = unreadByChannel[ch.channelId] || 0;
                  const awaitingReply = pendingAlerts.some((a) => a.channelId === ch.channelId);
                  return (
                    <button
                      key={ch.channelId}
                      type="button"
                      onClick={() => {
                        void unlockChatAudio();
                        onSelectChannel(ch.channelId);
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                        isActive
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Hash className="w-3.5 h-3.5 shrink-0 opacity-75" />
                        <span className="text-xs font-medium truncate">{ch.title}</span>
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        {awaitingReply && (
                          <span
                            className={`text-[11px] font-medium ${
                              isActive ? 'text-amber-300' : 'text-amber-700'
                            }`}
                          >
                            Reply
                          </span>
                        )}
                        {unread > 0 && !isActive && (
                          <span className="text-[11px] font-mono tabular-nums font-semibold text-blue-700">
                            {unread}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200">
              <p className="text-xs font-semibold text-slate-500 px-2 mb-2">
                Direct Messages ({peers.length})
              </p>
              {peers.length === 0 ? (
                <p className="text-xs text-slate-400 px-2 py-2">
                  Add team members in Team &amp; Access to message colleagues directly.
                </p>
              ) : (
                <div className="space-y-1">
                  {peers.map((peer) => {
                    const dmId = buildDmChannelId(currentUser.uid, peer.uid);
                    const isActive = activeChannel?.channelId === dmId;
                    const unread = unreadByChannel[dmId] || 0;
                    const awaitingReply = pendingAlerts.some((a) => a.channelId === dmId);
                    const busy = openingDmUid === peer.uid;
                    return (
                      <button
                        key={peer.uid}
                        type="button"
                        disabled={busy}
                        onClick={() => handleOpenDm(peer)}
                        className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors flex items-center justify-between gap-2 cursor-pointer disabled:opacity-60 ${
                          isActive
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <TeamAvatar
                            src={peer.avatarUrl}
                            name={peer.displayName}
                            sizeClass="w-6 h-6"
                          />
                          <span className="min-w-0">
                            <span className="block text-xs font-medium truncate">
                              {peer.displayName}
                            </span>
                            <span
                              className={`block text-[11px] truncate ${
                                isActive ? 'text-slate-300' : 'text-slate-400'
                              }`}
                            >
                              {peer.jobTitle}
                            </span>
                          </span>
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          {awaitingReply && (
                            <span
                              className={`text-[11px] font-medium ${
                                isActive ? 'text-amber-300' : 'text-amber-700'
                              }`}
                            >
                              Reply
                            </span>
                          )}
                          {unread > 0 && !isActive && (
                            <span className="text-[11px] font-mono tabular-nums font-semibold text-blue-700">
                              {unread}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Right Live Message Feed & Composer */}
        <section className="lg:col-span-8 xl:col-span-9 flex flex-col min-h-0 bg-white">
          <div className="px-6 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                {activeHeaderTitle}
              </h2>
              <p className="text-xs text-slate-500 truncate mt-0.5">
                {activeHeaderSubtitle}
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
              {messages.length} messages
            </span>
          </div>

          {activePendingAlert && (
            <div className="px-6 py-2.5 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-amber-900 min-w-0">
                <BellRing className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                <span className="truncate">
                  {isRinging
                    ? `Alert ringing for ${activePendingAlert.senderName}'s message — reply below or silence for this instance.`
                    : `Silenced for this instance — send a reply to clear ${activePendingAlert.senderName}'s alert.`}
                </span>
              </div>
              {isRinging && (
                <button
                  type="button"
                  onClick={onSilenceInstance}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-amber-900 bg-white border border-amber-300 rounded-md hover:bg-amber-100 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <BellOff className="w-3 h-3" />
                  <span>Silence</span>
                </button>
              )}
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-10">
                <MessageSquare className="w-8 h-8 text-slate-300 mb-2.5" />
                <p className="text-sm font-medium text-slate-700">
                  No messages in {activeHeaderTitle} yet
                </p>
                <p className="text-xs text-slate-500 mt-1 max-w-sm">
                  Send a message below to coordinate with the team. Incoming messages from
                  colleagues repeat a notification tone until answered or silenced.
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isOwn = msg.senderUid === currentUser.uid;
                const canDelete = isOwn || currentUser.role === 'manager';
                return (
                  <div
                    key={msg.id}
                    className="group flex items-start gap-3.5 hover:bg-slate-50/70 -mx-2 px-2 py-1.5 rounded-lg transition-colors"
                  >
                    <TeamAvatar
                      src={msg.senderAvatarUrl}
                      name={msg.senderName}
                      sizeClass="w-8 h-8"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs min-w-0">
                          <span className="font-semibold text-slate-900 truncate">
                            {msg.senderName}
                            {isOwn && (
                              <span className="ml-1 font-normal text-slate-400">(You)</span>
                            )}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-500 capitalize">
                            {msg.senderRole}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-400 font-mono tabular-nums">
                            {formatMessageTime(msg.createdAt)}
                          </span>
                        </div>

                        {canDelete && activeChannel && (
                          <button
                            type="button"
                            onClick={() => deleteChatMessage(activeChannel.channelId, msg.id)}
                            title="Delete message"
                            className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-red-700 transition-opacity cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <p className="text-sm text-slate-800 whitespace-pre-wrap break-words mt-1 leading-relaxed">
                        {msg.text}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={handleSend}
            className="px-6 py-4 border-t border-slate-200 bg-slate-50/60 flex items-end gap-3"
          >
            <textarea
              rows={1}
              maxLength={2000}
              value={draft}
              onFocus={() => void unlockChatAudio()}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder={
                activeChannel
                  ? `Message ${activeHeaderTitle}... (Enter to send)`
                  : 'Initializing channels...'
              }
              disabled={!activeChannel}
              className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
            <button
              type="submit"
              disabled={!activeChannel || !draft.trim() || sending}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
