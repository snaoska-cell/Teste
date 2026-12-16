import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Eye,
  Flame,
  Hash,
  Lock,
  MessageSquare,
  Pin,
  Plus,
  Send,
  Skull,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import type {
  SocialChannel,
  SocialPost,
  SocialPostReply,
  SocialReaction,
} from '../types';
import { StyledRoleText } from './StyledRoleText';

const HORROR_GENRES = [
  'Paranormal',
  'Psychologique',
  'Urbex / Liminal',
  'Found Footage',
  'Survie / Slasher',
  'Body Horror',
] as const;

const HORROR_INTENSITIES = ['Tension', 'Angoissant', 'Extrême'] as const;

const REACTION_EMOJIS = ['💀', '🕯️', '👁️', '🩸', '🔥', '🖤'] as const;

interface ViewerActorInfo {
  type: 'user' | 'admin';
  id: number;
  canModerate: boolean;
  canManageChannels: boolean;
}

interface DiscordSalonsViewProps {
  activeChannelId: string;
  channels: SocialChannel[];
  onSelectChannel: (channelId: string) => void;
  authToken: string | null;
  isSignedIn: boolean;
  isSuspended: boolean;
  viewerActor: ViewerActorInfo | null;
  onRequireAuth: () => void;
  onChannelStatusUpdated?: (channel: SocialChannel) => void;
  onPermissionsChanged?: () => void;
}

function formatRelativeDate(isoLike: string): string {
  if (!isoLike) return '';
  const normalized = isoLike.includes('T') ? isoLike : `${isoLike.replace(' ', 'T')}Z`;
  const ts = Date.parse(normalized);
  if (Number.isNaN(ts)) return isoLike;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'À l’instant';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Il y a ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `Il y a ${diffH} h`;
  const diffD = Math.floor(diffH / 24);
  if (diffD < 7) return `Il y a ${diffD} j`;
  return new Date(ts).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
}

function channelIcon(channel: SocialChannel) {
  switch (channel.channel_type) {
    case 'horror_choice':
      return <Skull className="w-4 h-4 text-rose-500 shrink-0" />;
    case 'horror_story':
      return <Flame className="w-4 h-4 text-rose-400 shrink-0" />;
    case 'horror_sighting':
      return <Eye className="w-4 h-4 text-rose-400 shrink-0" />;
    case 'horror_theory':
      return <Sparkles className="w-4 h-4 text-rose-400 shrink-0" />;
    default:
      return <Hash className="w-4 h-4 text-amber-500 shrink-0" />;
  }
}

export const DiscordSalonsView = memo(function DiscordSalonsView({
  activeChannelId,
  channels,
  onSelectChannel,
  authToken,
  isSignedIn,
  isSuspended,
  viewerActor,
  onRequireAuth,
  onChannelStatusUpdated,
  onPermissionsChanged,
}: DiscordSalonsViewProps) {
  const [channelMeta, setChannelMeta] = useState<SocialChannel | null>(null);
  const [channelForbidden, setChannelForbidden] = useState(false);
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Filter for horror channels
  const [genreFilter, setGenreFilter] = useState<string>('Tous');

  // Channel close/open controls (controlled by channels_manage role permission)
  const [closeFormOpen, setCloseFormOpen] = useState(false);
  const [closeReasonDraft, setCloseReasonDraft] = useState('');
  const [togglingChannelLock, setTogglingChannelLock] = useState(false);

  // Composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [postTitle, setPostTitle] = useState('');
  const [postContent, setPostContent] = useState('');
  const [horrorGenre, setHorrorGenre] = useState<string>('Paranormal');
  const [horrorIntensity, setHorrorIntensity] = useState<string>('Angoissant');
  const [usePoll, setUsePoll] = useState(false);
  const [pollDrafts, setPollDrafts] = useState<string[]>(['', '']);
  const [submittingPost, setSubmittingPost] = useState(false);

  // Threaded replies UI state
  const [openThreads, setOpenThreads] = useState<Record<number, boolean>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
  const [sendingReplyFor, setSendingReplyFor] = useState<number | null>(null);
  const [votingPostId, setVotingPostId] = useState<number | null>(null);
  const [reactingKey, setReactingKey] = useState<string | null>(null);

  const activeChannelIdRef = useRef(activeChannelId);
  activeChannelIdRef.current = activeChannelId;
  const onChannelStatusUpdatedRef = useRef(onChannelStatusUpdated);
  onChannelStatusUpdatedRef.current = onChannelStatusUpdated;
  const onPermissionsChangedRef = useRef(onPermissionsChanged);
  onPermissionsChangedRef.current = onPermissionsChanged;
  const channelCacheRef = useRef<
    Map<string, { channel: SocialChannel | null; posts: SocialPost[] }>
  >(new Map());
  const abortControllerRef = useRef<AbortController | null>(null);
  const loadPostsRef = useRef<() => Promise<void>>(async () => {});

  const currentChannel = useMemo(
    () =>
      channels.find((c) => c.id === activeChannelId) ||
      channelMeta || {
        id: activeChannelId,
        category: 'COMMUNAUTÉ',
        name: activeChannelId,
        description: '',
        channel_type: 'feed',
        is_horror: activeChannelId.startsWith('horreur-'),
        sort_order: 0,
      },
    [channels, channelMeta, activeChannelId]
  );

  const horrorChannels = useMemo(
    () => channels.filter((c) => c.is_horror),
    [channels]
  );

  const isChannelClosed = Boolean(currentChannel.is_closed);
  const canManageChannelLock = Boolean(viewerActor?.canManageChannels);
  const isBlockedByClosedChannel = isChannelClosed && !canManageChannelLock;
  const isReadOnlyByRole =
    isSignedIn &&
    (channelMeta?.can_send === false ||
      (channelMeta?.can_send === undefined && currentChannel.can_send === false));
  const cannotWriteInChannel = isSuspended || isBlockedByClosedChannel || isReadOnlyByRole;

  const loadPosts = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const requestedChannelId = activeChannelId;
      const cacheKey = `${requestedChannelId}::${authToken || 'anon'}`;
      const cached = channelCacheRef.current.get(cacheKey);
      if (cached && !silent) {
        setChannelMeta(cached.channel);
        setPosts(cached.posts);
        setLoading(false);
      } else if (!silent) {
        setLoading(true);
      }

      setErrorMsg(null);
      setChannelForbidden(false);
      try {
        const data = await apiFetch<{
          channel: SocialChannel;
          posts: SocialPost[];
          viewer?: { can_send_in_channel?: boolean };
        }>(`/api/community/channels/${encodeURIComponent(requestedChannelId)}/posts`, {
          token: authToken,
          signal: controller.signal,
        });
        if (controller.signal.aborted || activeChannelIdRef.current !== requestedChannelId) {
          return;
        }
        const resolvedChannel = data.channel
          ? {
              ...data.channel,
              can_send:
                data.viewer?.can_send_in_channel !== undefined
                  ? data.viewer.can_send_in_channel
                  : data.channel.can_send,
            }
          : null;
        const nextPosts = Array.isArray(data.posts) ? data.posts : [];
        channelCacheRef.current.set(cacheKey, {
          channel: resolvedChannel,
          posts: nextPosts,
        });
        setChannelMeta(resolvedChannel);
        setPosts(nextPosts);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        if (err instanceof ApiError && (err.status === 403 || err.data?.channel_forbidden)) {
          channelCacheRef.current.delete(cacheKey);
          setChannelForbidden(true);
          setPosts([]);
        }
        if (!cached) {
          setErrorMsg(err instanceof Error ? err.message : 'Impossible de charger le salon.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [activeChannelId, authToken]
  );

  loadPostsRef.current = () => loadPosts({ silent: true });

  useEffect(() => {
    setGenreFilter('Tous');
    setComposerOpen(false);
    setCloseFormOpen(false);
    setCloseReasonDraft('');
    setUsePoll(activeChannelId === 'horreur-survie');
    setPollDrafts(['', '']);
    setActionMsg(null);
    void loadPosts();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [activeChannelId, loadPosts]);

  useEffect(() => {
    if (loading || channelForbidden) return;
    const cacheKey = `${activeChannelId}::${authToken || 'anon'}`;
    if (channelCacheRef.current.has(cacheKey)) {
      channelCacheRef.current.set(cacheKey, {
        channel: channelMeta,
        posts,
      });
    }
  }, [posts, channelMeta, activeChannelId, authToken, loading, channelForbidden]);

  // Live SSE updates for active channel
  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    const es = new EventSource('/api/community/stream');

    const handlePostCreated = (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data) as { channel_id: string; post: SocialPost };
        if (data.channel_id !== activeChannelIdRef.current || !data.post) return;
        setPosts((prev) => {
          if (prev.some((p) => p.id === data.post.id)) return prev;
          const pinned = prev.filter((p) => p.is_pinned);
          const regular = prev.filter((p) => !p.is_pinned);
          return [...pinned, data.post, ...regular];
        });
      } catch {
        // Ignore malformed frame
      }
    };

    const handleReplyCreated = (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data) as {
          channel_id: string;
          post_id: number;
          reply: SocialPostReply;
        };
        if (data.channel_id !== activeChannelIdRef.current || !data.reply) return;
        setPosts((prev) =>
          prev.map((post) => {
            if (post.id !== data.post_id) return post;
            if (post.replies.some((r) => r.id === data.reply.id)) return post;
            return { ...post, replies: [...post.replies, data.reply] };
          })
        );
      } catch {
        // Ignore
      }
    };

    const handleVoteUpdated = (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data) as {
          channel_id: string;
          post_id: number;
          poll_options: SocialPost['poll_options'];
          total_votes: number;
        };
        if (data.channel_id !== activeChannelIdRef.current) return;
        setPosts((prev) =>
          prev.map((post) =>
            post.id === data.post_id
              ? {
                  ...post,
                  poll_options: data.poll_options,
                  total_votes: data.total_votes,
                }
              : post
          )
        );
      } catch {
        // Ignore
      }
    };

    const handleReactionUpdated = (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data) as {
          channel_id: string;
          post_id: number;
          reactions: SocialReaction[];
        };
        if (data.channel_id !== activeChannelIdRef.current) return;
        setPosts((prev) =>
          prev.map((post) => {
            if (post.id !== data.post_id) return post;
            const myReactedSet = new Set(
              post.reactions.filter((r) => r.reacted).map((r) => r.emoji)
            );
            return {
              ...post,
              reactions: data.reactions.map((r) => ({
                ...r,
                reacted: myReactedSet.has(r.emoji),
              })),
            };
          })
        );
      } catch {
        // Ignore
      }
    };

    const handlePostModerated = (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data) as {
          channel_id: string;
          post_id: number;
          is_pinned: boolean;
          is_locked: boolean;
        };
        if (data.channel_id !== activeChannelIdRef.current) return;
        setPosts((prev) => {
          const updated = prev.map((post) =>
            post.id === data.post_id
              ? { ...post, is_pinned: data.is_pinned, is_locked: data.is_locked }
              : post
          );
          return [...updated].sort((a, b) => {
            if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
            return b.id - a.id;
          });
        });
      } catch {
        // Ignore
      }
    };

    const handlePostDeleted = (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data) as { channel_id: string; post_id: number };
        if (data.channel_id !== activeChannelIdRef.current) return;
        setPosts((prev) => prev.filter((p) => p.id !== data.post_id));
      } catch {
        // Ignore
      }
    };

    const handleReplyDeleted = (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data) as {
          channel_id: string;
          post_id: number;
          reply_id: number;
        };
        if (data.channel_id !== activeChannelIdRef.current) return;
        setPosts((prev) =>
          prev.map((post) =>
            post.id === data.post_id
              ? { ...post, replies: post.replies.filter((r) => r.id !== data.reply_id) }
              : post
          )
        );
      } catch {
        // Ignore
      }
    };

    const handleChannelStatus = (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data) as { channel?: SocialChannel };
        if (!data.channel) return;
        onChannelStatusUpdatedRef.current?.(data.channel);
        if (data.channel.id === activeChannelIdRef.current) {
          setChannelMeta(data.channel);
        }
      } catch {
        // Ignore
      }
    };

    const handleChannelPermissions = () => {
      channelCacheRef.current.clear();
      onPermissionsChangedRef.current?.();
      void loadPostsRef.current();
    };

    es.addEventListener('post:created', handlePostCreated);
    es.addEventListener('reply:created', handleReplyCreated);
    es.addEventListener('vote:updated', handleVoteUpdated);
    es.addEventListener('reaction:updated', handleReactionUpdated);
    es.addEventListener('post:moderated', handlePostModerated);
    es.addEventListener('post:deleted', handlePostDeleted);
    es.addEventListener('reply:deleted', handleReplyDeleted);
    es.addEventListener('channel:status', handleChannelStatus);
    es.addEventListener('channel:permissions', handleChannelPermissions);

    return () => {
      es.close();
    };
  }, []);

  const visiblePosts = useMemo(() => {
    if (!currentChannel.is_horror || genreFilter === 'Tous') return posts;
    return posts.filter((p) => p.horror_genre === genreFilter);
  }, [posts, currentChannel.is_horror, genreFilter]);

  const handleOpenComposer = () => {
    if (!isSignedIn) {
      onRequireAuth();
      return;
    }
    if (isBlockedByClosedChannel) {
      setErrorMsg('Ce salon est actuellement fermé.');
      return;
    }
    if (isReadOnlyByRole) {
      setErrorMsg('Votre rôle dispose d’un accès en lecture seule dans ce salon.');
      return;
    }
    setComposerOpen((prev) => !prev);
  };

  const handleToggleChannelLock = async (nextClosed: boolean, reasonText = '') => {
    if (!authToken || !canManageChannelLock) return;
    setTogglingChannelLock(true);
    setErrorMsg(null);
    setActionMsg(null);
    try {
      const data = await apiFetch<{ channel: SocialChannel }>(
        `/api/community/channels/${encodeURIComponent(activeChannelId)}/status`,
        {
          method: 'PATCH',
          token: authToken,
          body: {
            is_closed: nextClosed,
            closed_reason: nextClosed ? reasonText.trim() : '',
          },
        }
      );
      setChannelMeta(data.channel);
      onChannelStatusUpdated?.(data.channel);
      setCloseFormOpen(false);
      setCloseReasonDraft('');
      setActionMsg(
        nextClosed
          ? `Le salon #${data.channel.name} a été fermé.`
          : `Le salon #${data.channel.name} est de nouveau ouvert.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Impossible de modifier l’état du salon.');
    } finally {
      setTogglingChannelLock(false);
    }
  };

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) {
      onRequireAuth();
      return;
    }
    setErrorMsg(null);
    setActionMsg(null);

    const cleanedOptions = usePoll
      ? pollDrafts.map((d) => d.trim()).filter((d) => d.length >= 2)
      : [];

    if (usePoll && (cleanedOptions.length < 2 || cleanedOptions.length > 5)) {
      setErrorMsg('Ajoutez entre 2 et 5 choix valides (2 caractères minimum par choix).');
      return;
    }

    setSubmittingPost(true);
    try {
      const data = await apiFetch<{ post: SocialPost }>(
        `/api/community/channels/${encodeURIComponent(activeChannelId)}/posts`,
        {
          method: 'POST',
          token: authToken,
          body: {
            title: postTitle.trim(),
            content: postContent.trim(),
            horror_genre: currentChannel.is_horror ? horrorGenre : '',
            horror_intensity: currentChannel.is_horror ? horrorIntensity : '',
            poll_options: cleanedOptions,
          },
        }
      );

      setPosts((prev) => {
        if (prev.some((p) => p.id === data.post.id)) return prev;
        const pinned = prev.filter((p) => p.is_pinned);
        const regular = prev.filter((p) => !p.is_pinned);
        return [...pinned, data.post, ...regular];
      });

      setPostTitle('');
      setPostContent('');
      setPollDrafts(['', '']);
      setComposerOpen(false);
      setActionMsg('Publication envoyée dans le salon.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la publication.');
    } finally {
      setSubmittingPost(false);
    }
  };

  const handleVoteOption = async (postId: number, optionId: number) => {
    if (!authToken) {
      onRequireAuth();
      return;
    }
    setVotingPostId(postId);
    setErrorMsg(null);
    try {
      const data = await apiFetch<{ post: SocialPost }>(
        `/api/community/posts/${postId}/vote`,
        {
          method: 'POST',
          token: authToken,
          body: { option_id: optionId },
        }
      );
      setPosts((prev) => prev.map((p) => (p.id === postId ? data.post : p)));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Impossible d’enregistrer votre choix.');
    } finally {
      setVotingPostId(null);
    }
  };

  const handleToggleReaction = async (postId: number, emoji: string) => {
    if (!authToken) {
      onRequireAuth();
      return;
    }
    const key = `${postId}-${emoji}`;
    setReactingKey(key);
    try {
      const data = await apiFetch<{ post: SocialPost }>(
        `/api/community/posts/${postId}/react`,
        {
          method: 'POST',
          token: authToken,
          body: { emoji },
        }
      );
      setPosts((prev) => prev.map((p) => (p.id === postId ? data.post : p)));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Impossible de réagir.');
    } finally {
      setReactingKey(null);
    }
  };

  const handleSendReply = async (e: React.FormEvent, postId: number) => {
    e.preventDefault();
    if (!authToken) {
      onRequireAuth();
      return;
    }
    const text = (replyDrafts[postId] || '').trim();
    if (text.length < 2) return;

    setSendingReplyFor(postId);
    setErrorMsg(null);
    try {
      const data = await apiFetch<{ reply: SocialPostReply }>(
        `/api/community/posts/${postId}/replies`,
        {
          method: 'POST',
          token: authToken,
          body: { content: text },
        }
      );
      setPosts((prev) =>
        prev.map((post) => {
          if (post.id !== postId) return post;
          if (post.replies.some((r) => r.id === data.reply.id)) return post;
          return { ...post, replies: [...post.replies, data.reply] };
        })
      );
      setReplyDrafts((prev) => ({ ...prev, [postId]: '' }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Impossible d’envoyer la réponse.');
    } finally {
      setSendingReplyFor(null);
    }
  };

  const handleModeratePost = async (
    post: SocialPost,
    changes: { is_pinned?: boolean; is_locked?: boolean }
  ) => {
    if (!authToken) return;
    try {
      const data = await apiFetch<{ post: SocialPost }>(
        `/api/community/posts/${post.id}/moderate`,
        {
          method: 'PATCH',
          token: authToken,
          body: changes,
        }
      );
      setPosts((prev) => {
        const next = prev.map((p) => (p.id === post.id ? data.post : p));
        return [...next].sort((a, b) => {
          if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
          return b.id - a.id;
        });
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Action de modération impossible.');
    }
  };

  const handleDeletePost = async (postId: number) => {
    if (!authToken) return;
    try {
      await apiFetch(`/api/community/posts/${postId}`, {
        method: 'DELETE',
        token: authToken,
      });
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Suppression impossible.');
    }
  };

  const handleDeleteReply = async (postId: number, replyId: number) => {
    if (!authToken) return;
    try {
      await apiFetch(`/api/community/replies/${replyId}`, {
        method: 'DELETE',
        token: authToken,
      });
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, replies: p.replies.filter((r) => r.id !== replyId) }
            : p
        )
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Suppression impossible.');
    }
  };

  const canModifyEntry = (authorType: 'user' | 'admin', authorId: number) => {
    if (!viewerActor) return false;
    if (viewerActor.canModerate) return true;
    return viewerActor.type === authorType && viewerActor.id === authorId;
  };

  return (
    <div className="mx-auto max-w-4xl px-3 sm:px-6 py-4 sm:py-6 space-y-4">
      {/* Compact Channel Banner + Action + Role-Based Salon Lock */}
      <div className="rounded-xl border border-[#1f212b] bg-[#0e0f14] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {channelIcon(currentChannel)}
            <h1 className="font-display text-lg sm:text-xl font-bold text-white truncate">
              {currentChannel.name}
            </h1>
            <span className="text-xs font-medium text-zinc-500">
              · {currentChannel.is_horror ? 'Salon Horreur' : 'Salon Communauté'}
            </span>
            {isChannelClosed && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-400">
                <Lock className="w-3.5 h-3.5" />
                Salon fermé
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
            {currentChannel.description || 'Serveur officiel Nocturna — discussions et scénarios.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canManageChannelLock && (
            <button
              type="button"
              disabled={togglingChannelLock}
              onClick={() => {
                if (isChannelClosed) {
                  void handleToggleChannelLock(false);
                } else {
                  setCloseFormOpen((prev) => !prev);
                }
              }}
              className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
                isChannelClosed
                  ? 'border-emerald-500/50 bg-emerald-500/12 text-emerald-300 hover:bg-emerald-500/20'
                  : 'border-rose-500/45 bg-rose-500/10 text-rose-300 hover:bg-rose-500/18'
              }`}
            >
              {isChannelClosed ? (
                <>
                  <Unlock className="w-4 h-4" />
                  Rouvrir le salon
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  Fermer le salon
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleOpenComposer}
            disabled={cannotWriteInChannel}
            className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              currentChannel.is_horror
                ? 'bg-rose-600 text-white hover:bg-rose-500 disabled:opacity-50 disabled:cursor-not-allowed'
                : 'bg-amber-600 text-[#07070a] hover:bg-amber-500 disabled:opacity-50 disabled:cursor-not-allowed'
            }`}
          >
            {isBlockedByClosedChannel ? (
              <>
                <Lock className="w-4 h-4" />
                Salon fermé
              </>
            ) : isReadOnlyByRole ? (
              <>
                <Eye className="w-4 h-4" />
                Lecture seule
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                {!isSignedIn
                  ? 'Connexion pour publier'
                  : activeChannelId === 'horreur-survie'
                    ? 'Nouveau scénario à choix'
                    : 'Nouvelle publication'}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Inline Close Salon Confirmation Drawer */}
      {closeFormOpen && canManageChannelLock && !isChannelClosed && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleToggleChannelLock(true, closeReasonDraft);
          }}
          className="rounded-xl border border-rose-500/40 bg-[#140d11] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs sm:text-sm font-semibold text-white flex items-center gap-2">
              <Lock className="w-4 h-4 text-rose-400" />
              Fermer #{currentChannel.name}
            </p>
            <button
              type="button"
              onClick={() => setCloseFormOpen(false)}
              className="text-xs text-zinc-400 hover:text-white cursor-pointer"
            >
              Annuler
            </button>
          </div>
          <p className="text-xs text-zinc-300">
            Les membres sans permission « Fermer / ouvrir des salons » ne pourront plus publier,
            répondre, voter ou réagir jusqu’à la réouverture.
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              maxLength={220}
              value={closeReasonDraft}
              onChange={(e) => setCloseReasonDraft(e.target.value)}
              placeholder="Motif optionnel (ex : Pause modération, maintenance du scénario...)"
              className="flex-1 min-h-[44px] rounded-xl border border-[#2d2129] bg-[#0a080b] px-3.5 py-2 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={togglingChannelLock}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs sm:text-sm font-semibold text-white disabled:opacity-50 cursor-pointer shrink-0"
            >
              <Lock className="w-4 h-4" />
              {togglingChannelLock ? 'Fermeture...' : 'Confirmer la fermeture'}
            </button>
          </div>
        </form>
      )}

      {/* Closed Salon Status Banner */}
      {isChannelClosed && (
        <div className="rounded-xl border border-rose-500/35 bg-[#150e12] px-4 py-3 text-xs sm:text-sm text-rose-100 flex items-start gap-2.5">
          <Lock className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold text-white">
              Ce salon est actuellement fermé
              {currentChannel.closed_by_name ? ` par ${currentChannel.closed_by_name}` : ''}.
            </p>
            {currentChannel.closed_reason && (
              <p className="text-xs text-rose-200/90">Motif : {currentChannel.closed_reason}</p>
            )}
            <p className="text-xs text-zinc-400">
              {canManageChannelLock
                ? 'Votre rôle dispose de la permission pour publier ou rouvrir ce salon.'
                : 'Les nouvelles publications, réponses, votes et réactions sont temporairement suspendus.'}
            </p>
          </div>
        </div>
      )}

      {/* Dedicated Horror Salons Quick Switcher + Genre Filter */}
      {currentChannel.is_horror && horrorChannels.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {horrorChannels.map((hc) => {
              const active = hc.id === activeChannelId;
              return (
                <button
                  key={hc.id}
                  type="button"
                  onClick={() => onSelectChannel(hc.id)}
                  className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'border-rose-500/60 bg-rose-500/12 text-white'
                      : 'border-[#1f212b] bg-[#0e0f14] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                  }`}
                >
                  {channelIcon(hc)}
                  <span>#{hc.name}</span>
                  {hc.is_closed && <Lock className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                  {typeof hc.posts_count === 'number' && (
                    <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
                      {hc.posts_count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(['Tous', ...HORROR_GENRES] as const).map((genre) => {
              const active = genreFilter === genre;
              return (
                <button
                  key={genre}
                  type="button"
                  onClick={() => setGenreFilter(genre)}
                  className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'border-amber-500/50 bg-amber-500/10 text-amber-400'
                      : 'border-[#1f212b] bg-[#0b0c10] text-zinc-400 hover:text-white'
                  }`}
                >
                  {genre}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {isSuspended && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-200 flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>Votre compte est suspendu : vous pouvez lire les salons mais pas publier ni voter.</span>
        </div>
      )}

      {isReadOnlyByRole && !isSuspended && !isBlockedByClosedChannel && (
        <div className="rounded-xl border border-amber-500/30 bg-[#14110b] px-4 py-3 text-xs sm:text-sm text-amber-200 flex items-center gap-2.5">
          <Eye className="w-4 h-4 text-amber-400 shrink-0" />
          <span>Votre rôle dispose d’un accès en lecture seule dans ce salon.</span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-200 flex items-center justify-between gap-3">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs text-rose-300 hover:text-white cursor-pointer"
          >
            Fermer
          </button>
        </div>
      )}

      {actionMsg && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200 flex items-center justify-between gap-3">
          <span>{actionMsg}</span>
          <button
            type="button"
            onClick={() => setActionMsg(null)}
            className="text-xs text-emerald-300 hover:text-white cursor-pointer"
          >
            OK
          </button>
        </div>
      )}

      {/* Collapsible Post / Horror Multi-Choice Composer */}
      {composerOpen && isSignedIn && !cannotWriteInChannel && (
        <form
          onSubmit={handlePublishPost}
          className="rounded-xl border border-[#282b38] bg-[#101219] p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-white">
              Publier dans #{currentChannel.name}
            </h2>
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="min-h-[38px] rounded-lg px-3 text-xs font-medium text-zinc-400 hover:text-white cursor-pointer"
            >
              Annuler
            </button>
          </div>

          <div className="space-y-3">
            <input
              type="text"
              value={postTitle}
              onChange={(e) => setPostTitle(e.target.value)}
              maxLength={120}
              placeholder="Titre (optionnel) — ex. L’ascenseur du sous-sol -4..."
              className="w-full min-h-[44px] rounded-xl border border-[#242733] bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
            />

            <textarea
              rows={4}
              required
              minLength={4}
              maxLength={2000}
              value={postContent}
              onChange={(e) => setPostContent(e.target.value)}
              placeholder={
                currentChannel.is_horror
                  ? 'Décrivez la scène d’horreur, l’anomalie observée ou le dilemme...'
                  : 'Écrivez votre message pour le serveur Nocturna...'
              }
              className="w-full rounded-xl border border-[#242733] bg-[#08090d] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
            />

            {currentChannel.is_horror && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-zinc-400">Genre horreur</span>
                  <select
                    value={horrorGenre}
                    onChange={(e) => setHorrorGenre(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[#242733] bg-[#08090d] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                  >
                    {HORROR_GENRES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-zinc-400">Intensité</span>
                  <select
                    value={horrorIntensity}
                    onChange={(e) => setHorrorIntensity(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[#242733] bg-[#08090d] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                  >
                    {HORROR_INTENSITIES.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            {/* Toggle multi-choice horror poll */}
            <div className="rounded-xl border border-[#222530] bg-[#0b0c11] p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs sm:text-sm font-semibold text-white">
                  Scénario / Sondage à choix multiples (2 à 5 choix)
                </span>
                <button
                  type="button"
                  onClick={() => setUsePoll((prev) => !prev)}
                  className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                    usePoll
                      ? 'border-rose-500/60 bg-rose-500/15 text-rose-200'
                      : 'border-[#252834] bg-[#12141c] text-zinc-300 hover:text-white'
                  }`}
                >
                  {usePoll ? 'Activé' : 'Ajouter des choix'}
                </button>
              </div>

              {usePoll && (
                <div className="space-y-2.5">
                  {pollDrafts.map((choice, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="w-6 text-center font-mono text-xs text-zinc-500 shrink-0">
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        maxLength={100}
                        value={choice}
                        onChange={(e) =>
                          setPollDrafts((prev) =>
                            prev.map((item, i) => (i === idx ? e.target.value : item))
                          )
                        }
                        placeholder={`Choix ${idx + 1} (ex. Ouvrir la porte blindée...)`}
                        className="flex-1 min-h-[44px] rounded-xl border border-[#242733] bg-[#08090d] px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                      />
                      {pollDrafts.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPollDrafts((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label={`Supprimer le choix ${idx + 1}`}
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-[#242733] bg-[#08090d] text-zinc-400 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}

                  {pollDrafts.length < 5 && (
                    <button
                      type="button"
                      onClick={() => setPollDrafts((prev) => [...prev, ''])}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[#2d3140] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-rose-500/60 hover:text-white cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Ajouter un choix ({pollDrafts.length}/5)
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submittingPost}
              className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                currentChannel.is_horror
                  ? 'bg-rose-600 text-white hover:bg-rose-500'
                  : 'bg-amber-600 text-[#07070a] hover:bg-amber-500'
              }`}
            >
              <Send className="w-4 h-4" />
              {submittingPost ? 'Publication...' : 'Publier'}
            </button>
          </div>
        </form>
      )}

      {/* Feed List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="rounded-xl border border-[#1f212b] bg-[#0e0f14] p-5 space-y-3 animate-pulse"
            >
              <div className="h-4 w-44 rounded bg-[#181a23]" />
              <div className="h-4 w-full rounded bg-[#151720]" />
              <div className="h-4 w-3/4 rounded bg-[#151720]" />
            </div>
          ))}
        </div>
      ) : channelForbidden ? (
        <div className="rounded-xl border border-rose-500/30 bg-[#120d11] p-8 text-center space-y-3">
          <Lock className="w-6 h-6 text-rose-400 mx-auto" />
          <p className="text-sm font-semibold text-white">
            Accès restreint à ce salon
          </p>
          <p className="text-xs text-zinc-400">
            Votre rôle ne dispose pas de la permission pour consulter #{currentChannel.name}.
          </p>
          {channels.length > 0 && channels[0].id !== activeChannelId && (
            <button
              type="button"
              onClick={() => onSelectChannel(channels[0].id)}
              className="min-h-[42px] rounded-xl border border-[#252834] bg-[#12141c] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Aller vers #{channels[0].name}
            </button>
          )}
        </div>
      ) : visiblePosts.length === 0 ? (
        <div className="rounded-xl border border-[#1f212b] bg-[#0e0f14] p-8 text-center space-y-3">
          <p className="text-sm text-zinc-300">
            Aucune publication pour ce filtre dans #{currentChannel.name}.
          </p>
          {genreFilter !== 'Tous' && (
            <button
              type="button"
              onClick={() => setGenreFilter('Tous')}
              className="min-h-[44px] rounded-xl border border-[#252834] bg-[#12141c] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Afficher tous les genres
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {visiblePosts.map((post) => {
            const threadsOpen = Boolean(openThreads[post.id]);
            const canDelete = canModifyEntry(post.author_type, post.author_id);
            const reactionList = REACTION_EMOJIS.map((emoji) => {
              const found = post.reactions.find((r) => r.emoji === emoji);
              return found || { emoji, count: 0, reacted: false };
            });

            return (
              <article
                key={post.id}
                className={`rounded-xl border border-[#1f212b] bg-[#0e0f14] p-4 sm:p-5 space-y-3.5 ${
                  post.is_pinned
                    ? currentChannel.is_horror
                      ? 'border-l-2 border-l-rose-500'
                      : 'border-l-2 border-l-amber-500'
                    : ''
                }`}
              >
                {/* Header: Author HTML color + Role HTML color + Unboxed inline metadata */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                      <StyledRoleText
                        text={post.author_name}
                        html={post.role_name_html}
                        className="font-semibold text-white"
                      />
                      <span className="text-zinc-600" aria-hidden="true">
                        ·
                      </span>
                      <StyledRoleText
                        text={post.role_name}
                        html={post.role_name_html}
                        className="text-xs font-medium text-white"
                      />
                    </div>

                    {/* Zero-pill metadata line */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-400">
                      <span>{formatRelativeDate(post.created_at)}</span>
                      {post.horror_genre && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-rose-400 font-medium">{post.horror_genre}</span>
                        </>
                      )}
                      {post.horror_intensity && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              post.horror_intensity === 'Extrême'
                                ? 'text-rose-300 font-semibold'
                                : 'text-zinc-300'
                            }
                          >
                            {post.horror_intensity}
                          </span>
                        </>
                      )}
                      {post.is_pinned && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                            <Pin className="w-3 h-3" />
                            Épinglé
                          </span>
                        </>
                      )}
                      {post.is_locked && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-zinc-400">
                            <Lock className="w-3 h-3" />
                            Verrouillé
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Moderation & Owner Actions */}
                  {(viewerActor?.canModerate || canDelete) && (
                    <div className="flex items-center gap-1 shrink-0">
                      {viewerActor?.canModerate && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              handleModeratePost(post, { is_pinned: !post.is_pinned })
                            }
                            title={post.is_pinned ? 'Désépingler' : 'Épingler'}
                            aria-label={post.is_pinned ? 'Désépingler' : 'Épingler'}
                            className={`min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-[#222531] bg-[#12141c] cursor-pointer ${
                              post.is_pinned
                                ? 'text-amber-400'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            <Pin className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleModeratePost(post, { is_locked: !post.is_locked })
                            }
                            title={post.is_locked ? 'Déverrouiller' : 'Verrouiller'}
                            aria-label={post.is_locked ? 'Déverrouiller' : 'Verrouiller'}
                            className={`min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-[#222531] bg-[#12141c] cursor-pointer ${
                              post.is_locked
                                ? 'text-rose-400'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            {post.is_locked ? (
                              <Unlock className="w-3.5 h-3.5" />
                            ) : (
                              <Lock className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeletePost(post.id)}
                          title="Supprimer la publication"
                          aria-label="Supprimer la publication"
                          className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-[#222531] bg-[#12141c] text-zinc-400 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Title & Body */}
                <div className="space-y-1.5">
                  {post.title && (
                    <h2 className="font-display text-base sm:text-lg font-bold text-white leading-snug">
                      {post.title}
                    </h2>
                  )}
                  <p className="text-sm sm:text-[15px] text-zinc-200 leading-relaxed whitespace-pre-line">
                    {post.content}
                  </p>
                </div>

                {/* Multi-choice Horror Scenario Poll */}
                {post.poll_options.length > 0 && (
                  <div className="rounded-xl border border-[#222531] bg-[#0a0b0f] p-3 sm:p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-zinc-400 pb-0.5">
                      <span className="font-semibold text-zinc-200">
                        Choix du scénario ({post.poll_options.length} options)
                      </span>
                      <span className="font-mono tabular-nums">
                        {post.total_votes} vote{post.total_votes > 1 ? 's' : ''}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {post.poll_options.map((opt) => {
                        const pct =
                          post.total_votes > 0
                            ? Math.round((opt.votes / post.total_votes) * 100)
                            : 0;
                        const selected = post.viewer_vote_option_id === opt.id;

                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={votingPostId === post.id || cannotWriteInChannel}
                            onClick={() => handleVoteOption(post.id, opt.id)}
                            className={`relative w-full min-h-[46px] overflow-hidden rounded-xl border text-left px-3.5 py-2.5 cursor-pointer transition-colors disabled:opacity-60 ${
                              selected
                                ? 'border-rose-500/70 bg-[#141118]'
                                : 'border-[#222531] bg-[#10121a] hover:border-zinc-600'
                            }`}
                          >
                            {/* Flat matte progress fill */}
                            <div
                              aria-hidden="true"
                              className={`pointer-events-none absolute inset-y-0 left-0 transition-all duration-300 ${
                                selected ? 'bg-rose-500/20' : 'bg-white/[0.04]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />

                            <div className="relative flex items-center justify-between gap-3">
                              <span className="flex items-center gap-2 text-xs sm:text-sm font-medium text-white">
                                <span
                                  className={`flex h-5 w-5 items-center justify-center rounded-md border shrink-0 ${
                                    selected
                                      ? 'border-rose-400 bg-rose-600 text-white'
                                      : 'border-zinc-600 bg-[#0b0c10] text-transparent'
                                  }`}
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </span>
                                <span>{opt.label}</span>
                              </span>

                              <span className="font-mono text-xs text-zinc-300 tabular-nums shrink-0">
                                {pct}% · {opt.votes}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Reactions & Replies Bar */}
                <div className="pt-1 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#181a22]">
                  <div className="flex flex-wrap items-center gap-1.5 pt-2">
                    {reactionList.map((r) => (
                      <button
                        key={r.emoji}
                        type="button"
                        disabled={
                          reactingKey === `${post.id}-${r.emoji}` ||
                          cannotWriteInChannel
                        }
                        onClick={() => handleToggleReaction(post.id, r.emoji)}
                        className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs cursor-pointer transition-colors ${
                          r.reacted
                            ? 'border-rose-500/60 bg-rose-500/15 text-white'
                            : 'border-[#1f222d] bg-[#11131a] text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        <span>{r.emoji}</span>
                        {r.count > 0 && (
                          <span className="font-mono text-[11px] tabular-nums">{r.count}</span>
                        )}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setOpenThreads((prev) => ({ ...prev, [post.id]: !prev[post.id] }))
                    }
                    className="min-h-[38px] mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[#1f222d] bg-[#11131a] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-white cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-amber-500" />
                    <span>
                      {post.replies.length} réponse{post.replies.length > 1 ? 's' : ''}
                    </span>
                  </button>
                </div>

                {/* Expandable Reply Thread */}
                {threadsOpen && (
                  <div className="rounded-xl border border-[#1c1e28] bg-[#090a0e] p-3 sm:p-4 space-y-3">
                    {post.replies.length === 0 ? (
                      <p className="text-xs text-zinc-500">
                        Aucune réponse pour le moment. Lancez la discussion.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {post.replies.map((rep) => (
                          <div
                            key={rep.id}
                            className="rounded-lg border border-[#171922] bg-[#0d0e14] p-3 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                <StyledRoleText
                                  text={rep.author_name}
                                  html={rep.role_name_html}
                                  className="font-semibold text-white"
                                />
                                <span className="text-zinc-600" aria-hidden="true">
                                  ·
                                </span>
                                <StyledRoleText
                                  text={rep.role_name}
                                  html={rep.role_name_html}
                                  className="text-[11px] font-medium text-white"
                                />
                                <span className="text-zinc-600" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-[11px] text-zinc-500">
                                  {formatRelativeDate(rep.created_at)}
                                </span>
                              </div>

                              {canModifyEntry(rep.author_type, rep.author_id) && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteReply(post.id, rep.id)}
                                  aria-label="Supprimer cette réponse"
                                  className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-md text-zinc-500 hover:text-rose-400 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                            <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed whitespace-pre-line">
                              {rep.content}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {isBlockedByClosedChannel ? (
                      <p className="text-xs text-rose-300/90 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5" />
                        Salon fermé : les réponses sont temporairement suspendues.
                      </p>
                    ) : isReadOnlyByRole ? (
                      <p className="text-xs text-amber-300/90 flex items-center gap-1.5">
                        <Eye className="w-3.5 h-3.5" />
                        Lecture seule : votre rôle ne peut pas envoyer de réponse dans ce salon.
                      </p>
                    ) : post.is_locked && !viewerActor?.canModerate ? (
                      <p className="text-xs text-zinc-500 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5" />
                        Fil verrouillé par la modération.
                      </p>
                    ) : !isSignedIn ? (
                      <button
                        type="button"
                        onClick={onRequireAuth}
                        className="min-h-[42px] w-full rounded-xl border border-[#252834] bg-[#12141c] px-4 py-2 text-xs font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
                      >
                        Se connecter pour répondre à ce fil
                      </button>
                    ) : isSuspended ? null : (
                      <form
                        onSubmit={(e) => handleSendReply(e, post.id)}
                        className="flex items-center gap-2 pt-1"
                      >
                        <input
                          type="text"
                          required
                          minLength={2}
                          maxLength={1000}
                          value={replyDrafts[post.id] || ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [post.id]: e.target.value,
                            }))
                          }
                          placeholder="Répondre dans ce fil..."
                          className="flex-1 min-h-[44px] rounded-xl border border-[#232632] bg-[#0b0c10] px-3.5 py-2 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={sendingReplyFor === post.id}
                          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-[#07070a] hover:bg-amber-500 disabled:opacity-50 cursor-pointer shrink-0"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Envoyer
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
});
