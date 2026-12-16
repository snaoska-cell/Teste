import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Eye,
  Flame,
  Hash,
  Home,
  Info,
  Lock,
  LogOut,
  Menu,
  Shield,
  ShieldAlert,
  Skull,
  Sparkles,
  Ticket,
  User,
  Users,
  X,
} from 'lucide-react';
import { DiscordSalonsView } from './components/DiscordSalonsView';
import { StyledRoleText } from './components/StyledRoleText';
import { apiFetch } from './lib/api';

const AboutPage = lazy(() =>
  import('./pages/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage }))
);
const HomePage = lazy(() =>
  import('./pages/HomePage').then((m) => ({ default: m.HomePage }))
);
const OffersPage = lazy(() =>
  import('./pages/OffersPage').then((m) => ({ default: m.OffersPage }))
);
const PlayerSpacePage = lazy(() =>
  import('./pages/PlayerSpacePage').then((m) => ({ default: m.PlayerSpacePage }))
);
const RulesPage = lazy(() =>
  import('./pages/RulesPage').then((m) => ({ default: m.RulesPage }))
);
const TeamPage = lazy(() =>
  import('./pages/TeamPage').then((m) => ({ default: m.TeamPage }))
);
const TicketsPage = lazy(() =>
  import('./pages/TicketsPage').then((m) => ({ default: m.TicketsPage }))
);
import type {
  AdminProfile,
  CommunityMember,
  CommunityOverview,
  PageRoute,
  SocialChannel,
  SocialChannelId,
  UserProfile,
} from './types';

const DISCORD_URL = 'https://discord.gg';

const VALID_SOCIAL_CHANNELS = new Set<string>([
  'general',
  'medias-rp',
  'horreur-survie',
  'horreur-histoires',
  'horreur-observations',
  'horreur-theories',
]);

function normalizePath(pathname: string): PageRoute {
  if (pathname === '/presentation') return '/presentation';
  if (pathname === '/qui-sommes-nous' || pathname === '/a-propos') return '/qui-sommes-nous';
  if (pathname === '/equipe') return '/equipe';
  if (pathname === '/reglement') return '/reglement';
  if (pathname === '/nous-rejoindre' || pathname === '/offres') return '/nous-rejoindre';
  if (pathname === '/contact' || pathname === '/nous-contacter' || pathname === '/tickets') return '/contact';
  if (pathname === '/espace-joueur') return '/espace-joueur';
  if (pathname === '/admin') return '/admin';
  return '/';
}

function readChannelFromSearch(search: string): SocialChannelId {
  try {
    const params = new URLSearchParams(search);
    const salon = params.get('salon') || '';
    if (VALID_SOCIAL_CHANNELS.has(salon)) {
      return salon as SocialChannelId;
    }
  } catch {
    // Ignore malformed query
  }
  return 'horreur-survie';
}

const ROUTE_TITLES: Record<PageRoute, { label: string; subtitle: string }> = {
  '/': { label: 'Salons Nocturna', subtitle: 'Communauté Fan d’Horreur' },
  '/presentation': { label: 'présentation', subtitle: 'Réseau social fan d’horreur Nocturna' },
  '/qui-sommes-nous': { label: 'qui-sommes-nous', subtitle: 'Histoire & vision Nocturna' },
  '/equipe': { label: 'équipe', subtitle: 'Organigramme et rôles du staff' },
  '/reglement': { label: 'charte-règlement', subtitle: 'Charte officielle des salons horreur' },
  '/nous-rejoindre': { label: 'candidatures', subtitle: 'Offres staff & recrutement' },
  '/contact': { label: 'tickets-support', subtitle: 'Assistance & échanges staff' },
  '/espace-joueur': { label: 'espace-membre', subtitle: 'Compte, sécurité, badges & suivi' },
  '/admin': { label: 'modération', subtitle: 'Administration & gestion serveur' },
};

function renderChannelIcon(ch: SocialChannel) {
  switch (ch.channel_type) {
    case 'horror_choice':
      return <Skull className="w-4 h-4 text-rose-500 shrink-0" />;
    case 'horror_story':
      return <Flame className="w-4 h-4 text-rose-400 shrink-0" />;
    case 'horror_sighting':
      return <Eye className="w-4 h-4 text-rose-400 shrink-0" />;
    case 'horror_theory':
      return <Sparkles className="w-4 h-4 text-rose-400 shrink-0" />;
    default:
      return <Hash className="w-4 h-4 text-zinc-400 shrink-0" />;
  }
}

export default function App() {
  const [route, setRoute] = useState<PageRoute>(() => normalizePath(window.location.pathname));
  const [activeSocialChannel, setActiveSocialChannel] = useState<SocialChannelId>(() =>
    readChannelFromSearch(window.location.search)
  );

  // Auth tokens kept strictly in React memory
  const [userToken, setUserToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [pendingOfferId, setPendingOfferId] = useState<string | null>(null);
  const [pendingTicketAuth, setPendingTicketAuth] = useState(false);

  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [admin, setAdmin] = useState<AdminProfile | null>(null);

  // Single-server overview & mobile drawers
  const [overview, setOverview] = useState<CommunityOverview | null>(null);
  const [channelsDrawerOpen, setChannelsDrawerOpen] = useState(false);
  const [membersDrawerOpen, setMembersDrawerOpen] = useState(false);
  const [desktopMembersOpen, setDesktopMembersOpen] = useState(true);

  const activeAuthToken = userToken || adminToken;

  const loadOverview = useCallback(async () => {
    try {
      const data = await apiFetch<CommunityOverview>('/api/community/overview', {
        token: activeAuthToken,
      });
      setOverview(data);
    } catch {
      // Keep current state if temporary error
    }
  }, [activeAuthToken]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleChannelStatusUpdated = useCallback((updatedChannel: SocialChannel) => {
    setOverview((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        channels: prev.channels.map((ch) =>
          ch.id === updatedChannel.id ? { ...ch, ...updatedChannel } : ch
        ),
      };
    });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setRoute(normalizePath(window.location.pathname));
      setActiveSocialChannel(readChannelFromSearch(window.location.search));
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setChannelsDrawerOpen(false);
        setMembersDrawerOpen(false);
      }
    };
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const navigate = useCallback((nextRoute: PageRoute) => {
    setChannelsDrawerOpen(false);
    setMembersDrawerOpen(false);
    if (window.location.pathname !== nextRoute || window.location.search) {
      window.history.pushState({}, '', nextRoute);
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const selectSocialChannel = useCallback(
    (channelId: string) => {
      const knownChannels = overview?.channels || [];
      const isAllowedKnown = knownChannels.some((c) => c.id === channelId);
      const targetChannel = (isAllowedKnown || VALID_SOCIAL_CHANNELS.has(channelId)
        ? channelId
        : knownChannels[0]?.id || 'horreur-survie') as SocialChannelId;
      setChannelsDrawerOpen(false);
      setMembersDrawerOpen(false);
      const targetUrl = `/?salon=${encodeURIComponent(targetChannel)}`;
      if (`${window.location.pathname}${window.location.search}` !== targetUrl) {
        window.history.pushState({}, '', targetUrl);
      }
      setRoute('/');
      setActiveSocialChannel(targetChannel);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [overview?.channels]
  );

  const handleRequireAuth = useCallback(() => navigate('/espace-joueur'), [navigate]);

  const handlePlayerAuthSuccess = (token: string, profile: UserProfile) => {
    setUserToken(token);
    setUser(profile);
  };

  const handlePlayerLogout = () => {
    const tokenToRevoke = userToken;
    setUserToken(null);
    setUser(null);
    setPendingOfferId(null);
    setPendingTicketAuth(false);
    if (tokenToRevoke) {
      apiFetch('/api/logout', { method: 'POST', token: tokenToRevoke }).catch(() => {});
    }
    if (route === '/espace-joueur') {
      navigate('/');
    }
  };

  const handleAdminLogin = (token: string, profile: AdminProfile) => {
    setAdminToken(token);
    setAdmin(profile);
  };

  const handleAdminLogout = () => {
    const tokenToRevoke = adminToken;
    setAdminToken(null);
    setAdmin(null);
    if (tokenToRevoke) {
      apiFetch('/api/logout', { method: 'POST', token: tokenToRevoke }).catch(() => {});
    }
  };

  const viewerActor = useMemo(() => {
    const canManageFromOverview = Boolean(overview?.viewer?.can_manage_channels);
    const canModerateFromOverview = Boolean(overview?.viewer?.can_moderate);

    if (user && userToken) {
      return {
        type: 'user' as const,
        id: user.id,
        canModerate: Boolean(canModerateFromOverview || (admin && adminToken)),
        canManageChannels: Boolean(
          canManageFromOverview ||
            (admin &&
              adminToken &&
              (admin.is_founder ||
                admin.permissions?.channels_manage ||
                admin.permissions?.roles_manage))
        ),
      };
    }
    if (admin && adminToken) {
      return {
        type: 'admin' as const,
        id: admin.id,
        canModerate: Boolean(
          canModerateFromOverview ||
            admin.is_founder ||
            admin.permissions?.players_manage ||
            admin.permissions?.tickets_delete ||
            admin.permissions?.roles_manage
        ),
        canManageChannels: Boolean(
          canManageFromOverview ||
            admin.is_founder ||
            admin.permissions?.channels_manage ||
            admin.permissions?.roles_manage
        ),
      };
    }
    return null;
  }, [user, userToken, admin, adminToken, overview]);

  const channels = overview?.channels || [];
  const horrorChannels = useMemo(
    () => channels.filter((c) => c.is_horror),
    [channels]
  );
  const communityChannels = useMemo(
    () => channels.filter((c) => !c.is_horror),
    [channels]
  );

  useEffect(() => {
    if (!overview || channels.length === 0) return;
    if (!channels.some((c) => c.id === activeSocialChannel)) {
      const fallback = channels[0].id as SocialChannelId;
      setActiveSocialChannel(fallback);
    }
  }, [overview, channels, activeSocialChannel]);

  const memberRoleGroups = useMemo(() => {
    const list = overview?.members || [];
    const groupsMap = new Map<
      string,
      {
        roleId: string;
        roleName: string;
        roleHtml: string;
        roleSort: number;
        members: CommunityMember[];
      }
    >();

    for (const member of list) {
      const key = member.role_id || 'membre';
      const existing = groupsMap.get(key);
      if (existing) {
        existing.members.push(member);
      } else {
        groupsMap.set(key, {
          roleId: key,
          roleName: member.role_name || 'Membre',
          roleHtml: member.role_name_html || '',
          roleSort: member.role_sort ?? 999,
          members: [member],
        });
      }
    }

    return Array.from(groupsMap.values()).sort((a, b) => a.roleSort - b.roleSort);
  }, [overview]);

  const activeChannelObj = channels.find((c) => c.id === activeSocialChannel);
  const headerInfo =
    route === '/'
      ? {
          label: activeChannelObj?.name || activeSocialChannel,
          subtitle: activeChannelObj?.description || 'Serveur officiel Nocturna',
          isHorror: activeChannelObj?.is_horror ?? activeSocialChannel.startsWith('horreur-'),
        }
      : {
          label: ROUTE_TITLES[route].label,
          subtitle: ROUTE_TITLES[route].subtitle,
          isHorror: false,
        };

  const renderChannelListContent = () => (
    <div className="flex flex-col h-full bg-[#0b0c10] text-zinc-200">
      {/* Single-Server Header */}
      <div className="px-4 py-3.5 border-b border-[#1b1d26] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-600 text-white shrink-0">
            <Skull className="w-4 h-4 stroke-[2.2]" />
          </span>
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-white truncate">
              {overview?.server.name || 'Nocturna'}
            </div>
            <div className="text-[11px] text-zinc-400 truncate">
              {overview?.server.members_count ?? 1} membres · Serveur unique
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setChannelsDrawerOpen(false)}
          aria-label="Fermer les salons"
          className="lg:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-zinc-400 hover:text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Scrollable Categorized Channels */}
      <nav
        className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5"
        aria-label="Salons du serveur Nocturna"
      >
        {/* SALONS HORREUR */}
        <div className="space-y-1">
          <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-rose-400">
            Salons Horreur
          </div>
          {horrorChannels.map((ch) => {
            const active = route === '/' && activeSocialChannel === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => selectSocialChannel(ch.id)}
                className={`w-full min-h-[44px] flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#1a1620] text-white font-semibold'
                    : 'text-zinc-400 hover:bg-[#13151d] hover:text-zinc-100'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  {renderChannelIcon(ch)}
                  <span className="truncate">{ch.name}</span>
                  {ch.is_closed && <Lock className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                </span>
                {ch.channel_type === 'horror_choice' ? (
                  <span className="text-[10px] font-semibold text-rose-400 shrink-0">
                    Choix
                  </span>
                ) : typeof ch.posts_count === 'number' && ch.posts_count > 0 ? (
                  <span className="text-[11px] font-mono text-zinc-500 tabular-nums shrink-0">
                    {ch.posts_count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* ÉCHANGES & SOCIAL */}
        <div className="space-y-1">
          <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
            Communauté
          </div>
          {communityChannels.map((ch) => {
            const active = route === '/' && activeSocialChannel === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => selectSocialChannel(ch.id)}
                className={`w-full min-h-[44px] flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#181a23] text-white font-semibold'
                    : 'text-zinc-400 hover:bg-[#13151d] hover:text-zinc-100'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  {renderChannelIcon(ch)}
                  <span className="truncate">{ch.name}</span>
                  {ch.is_closed && <Lock className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                </span>
                {typeof ch.posts_count === 'number' && ch.posts_count > 0 && (
                  <span className="text-[11px] font-mono text-zinc-500 tabular-nums shrink-0">
                    {ch.posts_count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* INFOS SERVEUR */}
        <div className="space-y-1">
          <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
            Infos Serveur
          </div>
          {[
            { route: '/presentation' as PageRoute, label: 'présentation', icon: Home },
            { route: '/qui-sommes-nous' as PageRoute, label: 'qui-sommes-nous', icon: Info },
            { route: '/equipe' as PageRoute, label: 'équipe', icon: Users },
            { route: '/reglement' as PageRoute, label: 'règlement', icon: BookOpen },
          ].map((item) => {
            const Icon = item.icon;
            const active = route === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => navigate(item.route)}
                className={`w-full min-h-[44px] flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#181a23] text-white font-semibold'
                    : 'text-zinc-400 hover:bg-[#13151d] hover:text-zinc-100'
                }`}
              >
                <Icon className="w-4 h-4 text-zinc-400 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* RECRUTEMENT & SUPPORT */}
        <div className="space-y-1">
          <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
            Candidatures &amp; Support
          </div>
          {[
            { route: '/nous-rejoindre' as PageRoute, label: 'candidatures', icon: Briefcase },
            { route: '/contact' as PageRoute, label: 'tickets-support', icon: Ticket },
          ].map((item) => {
            const Icon = item.icon;
            const active = route === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => navigate(item.route)}
                className={`w-full min-h-[44px] flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#181a23] text-white font-semibold'
                    : 'text-zinc-400 hover:bg-[#13151d] hover:text-zinc-100'
                }`}
              >
                <Icon className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* GESTION & COMPTE */}
        <div className="space-y-1">
          <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
            Compte &amp; Modération
          </div>
          <button
            type="button"
            onClick={() => navigate('/espace-joueur')}
            className={`w-full min-h-[44px] flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm cursor-pointer transition-colors ${
              route === '/espace-joueur'
                ? 'bg-[#181a23] text-white font-semibold'
                : 'text-zinc-400 hover:bg-[#13151d] hover:text-zinc-100'
            }`}
          >
            <User className="w-4 h-4 text-amber-500 shrink-0" />
            <span className="truncate">espace-membre</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin')}
            className={`w-full min-h-[44px] flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm cursor-pointer transition-colors ${
              route === '/admin'
                ? 'bg-[#181a23] text-white font-semibold'
                : 'text-zinc-500 hover:bg-[#13151d] hover:text-zinc-200'
            }`}
          >
            <ShieldAlert className="w-4 h-4 text-zinc-400 shrink-0" />
            <span className="truncate">modération-staff</span>
          </button>
        </div>
      </nav>

      {/* Bottom Connected Account Dock */}
      <div className="p-2.5 border-t border-[#1b1d26] bg-[#08090c] shrink-0">
        {user ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#1d202b] bg-[#0f1118] px-3 py-2">
            <button
              type="button"
              onClick={() => navigate('/espace-joueur')}
              className="min-w-0 flex-1 text-left cursor-pointer"
            >
              <div className="text-xs font-semibold text-white truncate">
                <StyledRoleText text={user.pseudo} html={user.role_name_html} />
              </div>
              <div className="text-[11px] truncate">
                <StyledRoleText
                  text={user.role_name || 'Membre'}
                  html={user.role_name_html}
                  className="text-white"
                />
              </div>
            </button>
            <button
              type="button"
              onClick={handlePlayerLogout}
              aria-label="Se déconnecter"
              title="Déconnexion"
              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-[#171923] cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : admin ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#1d202b] bg-[#0f1118] px-3 py-2">
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="min-w-0 flex-1 text-left cursor-pointer"
            >
              <div className="text-xs font-semibold text-white truncate">
                <StyledRoleText text={admin.name} html={admin.role_name_html} />
              </div>
              <div className="text-[11px] truncate">
                <StyledRoleText
                  text={admin.role_name}
                  html={admin.role_name_html}
                  className="text-white"
                />
              </div>
            </button>
            <button
              type="button"
              onClick={handleAdminLogout}
              aria-label="Déconnexion staff"
              title="Déconnexion staff"
              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-[#171923] cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => navigate('/espace-joueur')}
            className="w-full min-h-[44px] rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-[#07070a] hover:bg-amber-500 cursor-pointer transition-colors"
          >
            Connexion / Espace Membre
          </button>
        )}
      </div>
    </div>
  );

  const renderMembersListContent = () => (
    <div className="flex flex-col h-full bg-[#0b0c10] text-zinc-200">
      <div className="px-4 py-3.5 border-b border-[#1b1d26] flex items-center justify-between gap-2 shrink-0">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.14em] text-zinc-300">
            Membres · {overview?.server.members_count ?? 0}
          </div>
          <div className="text-[11px] text-zinc-500">
            Serveur unique Nocturna
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMembersDrawerOpen(false)}
          aria-label="Fermer la liste des membres"
          className="xl:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-zinc-400 hover:text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
        {memberRoleGroups.length === 0 ? (
          <p className="px-1.5 text-xs text-zinc-500">Aucun membre inscrit affiché.</p>
        ) : (
          memberRoleGroups.map((group) => (
            <div key={group.roleId} className="space-y-1.5">
              <div className="px-1.5 flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-400">
                <span className="truncate">
                  <StyledRoleText
                    text={group.roleName}
                    html={group.roleHtml}
                    className="text-zinc-300"
                  />
                </span>
                <span className="font-mono text-zinc-500 tabular-nums shrink-0">
                  {group.members.length}
                </span>
              </div>
              {group.members.map((m) => (
                <div
                  key={m.key}
                  className="rounded-lg px-2 py-1.5 hover:bg-[#13151d] transition-colors flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold truncate">
                      <StyledRoleText
                        text={m.name}
                        html={m.role_name_html}
                        className="text-white"
                      />
                    </div>
                    <div className="text-[11px] truncate">
                      <StyledRoleText
                        text={m.role_name}
                        html={m.role_name_html}
                        className="text-zinc-300"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ))
        )}
      </div>

      <div className="p-3 border-t border-[#1b1d26] space-y-2 shrink-0">
        <button
          type="button"
          onClick={() => navigate('/equipe')}
          className="w-full min-h-[42px] rounded-xl border border-[#222532] bg-[#11131a] px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-amber-500/50 cursor-pointer"
        >
          Voir l’organigramme complet
        </button>
      </div>
    </div>
  );

  const channelSidebarNode = useMemo(
    () => renderChannelListContent(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      overview,
      horrorChannels,
      communityChannels,
      route,
      activeSocialChannel,
      user,
      admin,
      navigate,
      selectSocialChannel,
    ]
  );

  const membersSidebarNode = useMemo(
    () => renderMembersListContent(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [overview?.server.members_count, memberRoleGroups, navigate]
  );

  return (
    <div className="min-h-screen bg-[#07070a] text-white flex flex-col lg:flex-row">
      {/* Desktop Left Single-Server Channels Sidebar */}
      <aside className="hidden lg:flex lg:w-[272px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen border-r border-[#1b1d26]">
        {channelSidebarNode}
      </aside>

      {/* Mobile Slide-Over Channels Drawer (GPU-composited pre-mounted layer) */}
      <div
        aria-hidden={!channelsDrawerOpen}
        className={`fixed inset-0 z-50 lg:hidden flex transition-opacity duration-200 ${
          channelsDrawerOpen
            ? 'opacity-100 pointer-events-auto visible'
            : 'opacity-0 pointer-events-none invisible'
        }`}
      >
        <div
          className="fixed inset-0 bg-black/75"
          onClick={() => setChannelsDrawerOpen(false)}
          aria-hidden="true"
        />
        <aside
          className={`relative z-10 w-[84vw] max-w-[320px] h-full border-r border-[#1f212b] overscroll-contain will-change-transform transition-transform duration-200 ease-out ${
            channelsDrawerOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {channelSidebarNode}
        </aside>
      </div>

      {/* Mobile Slide-Over Members Roster Sheet (GPU-composited pre-mounted layer) */}
      <div
        aria-hidden={!membersDrawerOpen}
        className={`fixed inset-0 z-50 xl:hidden flex justify-end transition-opacity duration-200 ${
          membersDrawerOpen
            ? 'opacity-100 pointer-events-auto visible'
            : 'opacity-0 pointer-events-none invisible'
        }`}
      >
        <div
          className="fixed inset-0 bg-black/75"
          onClick={() => setMembersDrawerOpen(false)}
          aria-hidden="true"
        />
        <aside
          className={`relative z-10 w-[82vw] max-w-[300px] h-full border-l border-[#1f212b] overscroll-contain will-change-transform transition-transform duration-200 ease-out ${
            membersDrawerOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          {membersSidebarNode}
        </aside>
      </div>

      {/* Center Single-Server Workspace */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Sticky Compact App Top Bar (52px mobile & desktop) */}
        <header className="sticky top-0 z-30 h-[52px] border-b border-[#1b1d26] bg-[#090a0e] px-3 sm:px-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setChannelsDrawerOpen(true)}
              aria-label="Ouvrir les salons du serveur"
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-1.5 inline-flex items-center justify-center rounded-xl text-zinc-200 hover:bg-[#151720] cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              {headerInfo.isHorror ? (
                <Skull className="w-4 h-4 text-rose-500 shrink-0" />
              ) : (
                <Hash className="w-4 h-4 text-amber-500 shrink-0" />
              )}
              <span className="font-display text-sm sm:text-base font-bold text-white truncate">
                {headerInfo.label}
              </span>
              {route === '/' && activeChannelObj?.is_closed && (
                <Lock
                  aria-label="Salon fermé"
                  className="w-3.5 h-3.5 text-rose-400 shrink-0"
                />
              )}
              <span className="hidden md:inline text-xs text-zinc-500 truncate">
                — {headerInfo.subtitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href={DISCORD_URL}
              target="_blank"
              rel="noopener noreferrer"
              title="Rejoindre le Discord"
              aria-label="Rejoindre le Discord Nocturna"
              className="hidden sm:inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-[#1f222d] bg-[#11131a] text-zinc-400 hover:text-amber-400"
            >
              <Shield className="w-4 h-4" />
            </a>

            {/* Toggle Members Drawer on Mobile / Tablet / Desktop */}
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth >= 1280) {
                  setDesktopMembersOpen((prev) => !prev);
                } else {
                  setMembersDrawerOpen(true);
                }
              }}
              aria-label="Liste des membres"
              title="Liste des membres"
              className="min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] inline-flex items-center justify-center rounded-lg border border-[#1f222d] bg-[#11131a] text-zinc-300 hover:text-white cursor-pointer"
            >
              <Users className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => navigate('/espace-joueur')}
              className="lg:hidden min-h-[40px] rounded-lg border border-[#1f222d] bg-[#12141c] px-2.5 text-xs font-semibold text-white truncate max-w-[115px] cursor-pointer"
            >
              {user ? (
                <StyledRoleText text={user.pseudo} html={user.role_name_html} />
              ) : (
                'Connexion'
              )}
            </button>
          </div>
        </header>

        {/* Scrollable Content Canvas */}
        <main className="flex-1 pb-[72px] lg:pb-6">
          <Suspense
            fallback={
              <div className="mx-auto max-w-4xl px-4 py-10 space-y-4">
                <div className="h-7 w-48 rounded-lg bg-[#12141c] animate-pulse" />
                <div className="h-32 w-full rounded-2xl border border-[#1b1d26] bg-[#0e0f14] animate-pulse" />
                <div className="h-32 w-full rounded-2xl border border-[#1b1d26] bg-[#0e0f14] animate-pulse" />
              </div>
            }
          >
            {route === '/' && (
              <DiscordSalonsView
                activeChannelId={activeSocialChannel}
                channels={channels}
                onSelectChannel={selectSocialChannel}
                authToken={activeAuthToken}
                isSignedIn={Boolean(activeAuthToken)}
                isSuspended={Boolean(user?.is_suspended)}
                viewerActor={viewerActor}
                onRequireAuth={handleRequireAuth}
                onChannelStatusUpdated={handleChannelStatusUpdated}
                onPermissionsChanged={loadOverview}
              />
            )}
            {route === '/presentation' && <HomePage onNavigate={navigate} user={user} />}
            {route === '/qui-sommes-nous' && <AboutPage onNavigate={navigate} />}
            {route === '/equipe' && <TeamPage onNavigate={navigate} />}
            {route === '/reglement' && <RulesPage />}
            {route === '/nous-rejoindre' && (
              <OffersPage
                user={user}
                token={userToken}
                preselectedOfferId={pendingOfferId}
                onSelectOfferForAuth={(offerId) => setPendingOfferId(offerId)}
                onNavigate={navigate}
              />
            )}
            {route === '/contact' && (
              <TicketsPage
                user={user}
                onRequireAuthForTickets={() => {
                  setPendingOfferId(null);
                  setPendingTicketAuth(true);
                }}
                onNavigate={navigate}
              />
            )}
            {route === '/espace-joueur' && (
              <PlayerSpacePage
                user={user}
                token={userToken}
                pendingOfferId={pendingOfferId}
                pendingTicketAuth={pendingTicketAuth}
                onClearPendingTicketAuth={() => setPendingTicketAuth(false)}
                onAuthSuccess={handlePlayerAuthSuccess}
                onUserUpdated={(updated) => setUser(updated)}
                onAccountDeleted={() => {
                  setUserToken(null);
                  setUser(null);
                  setPendingOfferId(null);
                  setPendingTicketAuth(false);
                }}
                onLogout={handlePlayerLogout}
                onNavigate={navigate}
              />
            )}
            {route === '/admin' && (
              <AdminPage
                admin={admin}
                adminToken={adminToken}
                onAdminLogin={handleAdminLogin}
                onAdminUpdated={(updated) => setAdmin(updated)}
                onAdminLogout={handleAdminLogout}
              />
            )}
          </Suspense>
        </main>
      </div>

      {/* Desktop Right Members Roster Sidebar */}
      {desktopMembersOpen && (
        <aside className="hidden xl:flex xl:w-[252px] xl:shrink-0 xl:sticky xl:top-0 xl:h-screen border-l border-[#1b1d26]">
          {membersSidebarNode}
        </aside>
      )}

      {/* Fixed Bottom Mobile App Navigation Bar (56px, 4 primary tabs) */}
      <nav
        aria-label="Navigation mobile"
        className="fixed bottom-0 inset-x-0 z-30 h-[56px] lg:hidden border-t border-[#1b1d26] bg-[#090a0e] grid grid-cols-4"
      >
        <button
          type="button"
          onClick={() => selectSocialChannel('general')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
            route === '/' && !activeSocialChannel.startsWith('horreur-')
              ? 'text-amber-400'
              : 'text-zinc-400'
          }`}
        >
          <Hash className="w-4 h-4" />
          <span>Salons</span>
        </button>

        <button
          type="button"
          onClick={() => selectSocialChannel('horreur-survie')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
            route === '/' && activeSocialChannel.startsWith('horreur-')
              ? 'text-rose-400'
              : 'text-zinc-400'
          }`}
        >
          <Skull className="w-4 h-4" />
          <span>Horreur</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/nous-rejoindre')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
            route === '/nous-rejoindre' ? 'text-amber-400' : 'text-zinc-400'
          }`}
        >
          <Briefcase className="w-4 h-4" />
          <span>Recrutement</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/espace-joueur')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
            route === '/espace-joueur' ? 'text-amber-400' : 'text-zinc-400'
          }`}
        >
          <User className="w-4 h-4" />
          <span>Compte</span>
        </button>
      </nav>
    </div>
  );
}
