import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Bell,
  BookOpen,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  Eye,
  EyeOff,
  FolderKanban,
  Hash,
  History,
  KeyRound,
  Lock,
  LogOut,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Shield,
  ShieldCheck,
  Skull,
  Star,
  Ticket,
  Trash2,
  Unlock,
  UserCog,
  UserPlus,
  Users,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { ResilientImage } from '../components/ResilientImage';
import { RoleHtmlStyleEditor, StyledRoleText } from '../components/StyledRoleText';
import { AdminBadgesTab } from '../components/AdminBadgesTab';
import { AdminLogsTab } from '../components/AdminLogsTab';
import { AdminPlayersTab } from '../components/AdminPlayersTab';
import { AdminRulesTab } from '../components/AdminRulesTab';
import { AdminStaffDossiersTab } from '../components/AdminStaffDossiersTab';
import { AdminWebhooksTab } from '../components/AdminWebhooksTab';
import rubenFounderImg from '../assets/images/ruben_shelby_smoking_1796994044573.jpg';
import anonymousAvatarImg from '../assets/images/staff_anonymous_avatar_1796819900693.jpg';
import { TicketStatusBadge } from '../components/PlayerTicketsPanel';
import {
  computePartScore,
  computeTotalScore,
  createEmptyScores,
  PART_A_CRITERIA,
  PART_B_CRITERIA,
  parseScoresJson,
  SCORE_PASS_THRESHOLD,
  SCORING_CRITERIA,
  type ApplicationScores,
  type ScoringCriterionKey,
} from '../lib/scoring';
import type {
  AdminProfile,
  AdminSummaryStats,
  ApplicationRecord,
  ApplicationStatus,
  ChannelPermissionsPayload,
  ChannelRolePermission,
  Offer,
  PermissionKey,
  RolePermissions,
  SocialChannel,
  StaffMemberAccount,
  StaffRole,
  TeamMemberItem,
  TicketMacro,
  TicketRecord,
  TicketStatus,
} from '../types';

interface AdminPageProps {
  admin: AdminProfile | null;
  adminToken: string | null;
  onAdminLogin: (token: string, admin: AdminProfile) => void;
  onAdminUpdated?: (admin: AdminProfile) => void;
  onAdminLogout: () => void;
}

type AdminTab =
  | 'applications'
  | 'offers'
  | 'tickets'
  | 'rules'
  | 'team'
  | 'players'
  | 'badges'
  | 'staff_dossiers'
  | 'logs'
  | 'roles'
  | 'webhooks';

const EMPTY_PERMISSIONS: RolePermissions = {
  tickets_view: false,
  tickets_reply: false,
  tickets_close: false,
  tickets_delete: false,
  apps_view: false,
  apps_review: false,
  apps_delete: false,
  offers_manage: false,
  team_manage: false,
  team_add: false,
  team_edit: false,
  team_delete: false,
  rules_manage: false,
  channels_manage: false,
  players_manage: false,
  badges_manage: false,
  logs_view: false,
  roles_manage: false,
  staff_dossiers_view: false,
  staff_dossiers_sanction: false,
};

const PERMISSION_GROUPS: {
  title: string;
  items: { key: PermissionKey; label: string; hint: string }[];
}[] = [
  {
    title: 'Tickets Support',
    items: [
      { key: 'tickets_view', label: 'Voir les tickets', hint: 'Accéder à la liste et lire les messages' },
      { key: 'tickets_reply', label: 'Prendre en charge & répondre', hint: 'Répondre au joueur et changer vers En cours / Répondu' },
      { key: 'tickets_close', label: 'Fermer / rouvrir un ticket', hint: 'Fermer ou rouvrir un ticket' },
      { key: 'tickets_delete', label: 'Supprimer un ticket', hint: 'Suppression définitive du ticket' },
    ],
  },
  {
    title: 'Candidatures',
    items: [
      { key: 'apps_view', label: 'Voir les candidatures', hint: 'Consulter les dossiers reçus' },
      { key: 'apps_review', label: 'Traiter & noter les candidatures', hint: 'Noter /100, accepter, refuser et traiter les contestations' },
      { key: 'apps_delete', label: 'Supprimer une candidature', hint: 'Suppression définitive du dossier' },
    ],
  },
  {
    title: 'Page Équipe',
    items: [
      { key: 'team_manage', label: 'Gérer toute la page Équipe', hint: 'Accès complet : voir, ajouter, modifier et retirer les membres' },
      { key: 'team_add', label: 'Ajouter sur la page Équipe', hint: 'Créer une nouvelle fiche membre affichée sur Équipe' },
      { key: 'team_edit', label: 'Modifier sur la page Équipe', hint: 'Changer nom, rôle, spécialité et photo / GIF' },
      { key: 'team_delete', label: 'Retirer de la page Équipe', hint: 'Supprimer une fiche membre de la page Équipe' },
    ],
  },
  {
    title: 'Salons, Charte, Membres & Logs',
    items: [
      { key: 'channels_manage', label: 'Fermer / ouvrir des salons', hint: 'Verrouiller ou rouvrir un salon communautaire ou horreur selon le rôle' },
      { key: 'rules_manage', label: 'Gérer la charte', hint: 'Créer, modifier, réorganiser et supprimer les sections et règles' },
      { key: 'players_manage', label: 'Gérer les comptes membres', hint: 'Consulter, modifier, assigner un groupe, badges manuels et sanctions' },
      { key: 'badges_manage', label: 'Configurer le système de badges', hint: 'Créer, modifier, supprimer des badges et configurer leurs règles automatiques' },
      { key: 'logs_view', label: 'Voir le journal d’activité (Logs)', hint: 'Consulter l’historique complet des actions du staff' },
      { key: 'offers_manage', label: 'Gérer les postes (ouvrir/fermer/créer)', hint: 'Ouvrir ou fermer les candidatures, créer et modifier les postes' },
      { key: 'roles_manage', label: 'Gérer les rôles & comptes staff', hint: 'Modifier les permissions des rôles et gérer les comptes staff' },
    ],
  },
  {
    title: 'Dossiers & Discipline Staff',
    items: [
      {
        key: 'staff_dossiers_view',
        label: 'Consulter les dossiers staff & notes (0–5)',
        hint: 'Voir les fiches staff, notes tickets reçues, historique et notes internes',
      },
      {
        key: 'staff_dossiers_sanction',
        label: 'Sanctionner le staff & gérer les notes internes',
        hint: 'Avertir, blâmer, rétrograder ou suspendre un membre staff et ajouter des notes internes',
      },
    ],
  },
];

function getRoleBadgeClasses(_color: string): string {
  return 'border-zinc-700/80 bg-zinc-900/80 text-white';
}

const DEFAULT_REFUSAL_OPTION = 'Points insuffisants (score inférieur à 70/100)';

const REFUSAL_OPTIONS = [
  DEFAULT_REFUSAL_OPTION,
  'Disponibilités insuffisantes pour les besoins du serveur',
  'Mises en situation à approfondir',
  'Autre motif (préciser ci-dessous)',
];

function formatDate(dateStr: string) {
  const parsed = new Date(dateStr.replace(' ', 'T') + (dateStr.includes('T') ? '' : 'Z'));
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function ApplicationStatusLabel({ status }: { status: ApplicationStatus }) {
  if (status === 'Acceptée') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Acceptée
      </span>
    );
  }
  if (status === 'Refusée') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-400">
        <XCircle className="w-3.5 h-3.5" />
        Refusée
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#d97706]">
      <Clock className="w-3.5 h-3.5" />
      En attente
    </span>
  );
}

function QuestionScoreSelect({
  criterionKey,
  value,
  disabled,
  onChange,
}: {
  criterionKey: ScoringCriterionKey;
  value: number;
  disabled?: boolean;
  onChange: (key: ScoringCriterionKey, nextValue: number) => void;
}) {
  const criterion = SCORING_CRITERIA.find((c) => c.key === criterionKey);
  const maxPoints = criterion?.maxPoints ?? 5;

  return (
    <div className="inline-flex items-center gap-2 shrink-0">
      <label className="sr-only" htmlFor={`score-${criterionKey}`}>
        Note pour {criterion?.label ?? criterionKey}
      </label>
      <select
        id={`score-${criterionKey}`}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(criterionKey, Number(e.target.value))}
        className="rounded-lg border border-zinc-800 bg-[#121216] px-2.5 py-1 text-xs font-semibold text-[#d97706] tabular-nums focus:border-amber-600 focus:outline-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {Array.from({ length: maxPoints + 1 }, (_, score) => (
          <option key={score} value={score}>
            {score} / {maxPoints}
          </option>
        ))}
      </select>
    </div>
  );
}

export function AdminPage({
  admin,
  adminToken,
  onAdminLogin,
  onAdminUpdated,
  onAdminLogout,
}: AdminPageProps) {
  // Login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginNotice, setLoginNotice] = useState<string | null>(null);
  const [adminRecoveryMode, setAdminRecoveryMode] = useState(false);
  const [adminRecoveryKey, setAdminRecoveryKey] = useState('');
  const [adminRecoveryNewPassword, setAdminRecoveryNewPassword] = useState('');

  // Personal staff recovery key modal state
  const [staffSecurityModalOpen, setStaffSecurityModalOpen] = useState(false);
  const [staffRecoveryPassword, setStaffRecoveryPassword] = useState('');
  const [staffRecoveryBusy, setStaffRecoveryBusy] = useState(false);
  const [staffRecoveryError, setStaffRecoveryError] = useState<string | null>(null);
  const [generatedStaffRecoveryKey, setGeneratedStaffRecoveryKey] = useState<string | null>(null);
  const [copiedStaffRecoveryKey, setCopiedStaffRecoveryKey] = useState(false);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>('applications');
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [offerDrafts, setOfferDrafts] = useState<
    Record<string, { title: string; department: string; commitment: string; slots: string }>
  >({});
  const [savingOfferId, setSavingOfferId] = useState<string | null>(null);
  const [togglingAllOffers, setTogglingAllOffers] = useState(false);
  const [confirmDeleteOfferId, setConfirmDeleteOfferId] = useState<string | null>(null);
  const [newOfferTitle, setNewOfferTitle] = useState('');
  const [newOfferDepartment, setNewOfferDepartment] = useState('');
  const [newOfferCommitment, setNewOfferCommitment] = useState('');
  const [newOfferSlots, setNewOfferSlots] = useState('2 postes ouverts');
  const [creatingOffer, setCreatingOffer] = useState(false);

  // Roles & Staff RBAC state + Per-salon permissions
  const [roles, setRoles] = useState<StaffRole[]>([]);
  const [staffAccounts, setStaffAccounts] = useState<StaffMemberAccount[]>([]);
  const [rolesSubTab, setRolesSubTab] = useState<'roles' | 'staff' | 'channels'>('roles');
  const [channelPermChannels, setChannelPermChannels] = useState<SocialChannel[]>([]);
  const [channelPermRoles, setChannelPermRoles] = useState<StaffRole[]>([]);
  const [channelPermMap, setChannelPermMap] = useState<
    Record<string, { can_view: boolean; can_send: boolean }>
  >({});
  const [savingChannelPerms, setSavingChannelPerms] = useState(false);
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [showCreateRolePanel, setShowCreateRolePanel] = useState(false);
  const [showCreateStaffForm, setShowCreateStaffForm] = useState(false);
  const [roleDrafts, setRoleDrafts] = useState<
    Record<string, { name: string; color: string; name_html: string; permissions: RolePermissions }>
  >({});
  const [savingRoleId, setSavingRoleId] = useState<string | null>(null);
  const [confirmDeleteRoleId, setConfirmDeleteRoleId] = useState<string | null>(null);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleColor, setNewRoleColor] = useState('sky');
  const [newRoleNameHtml, setNewRoleNameHtml] = useState('');
  const [newRolePerms, setNewRolePerms] = useState<RolePermissions>(() => ({ ...EMPTY_PERMISSIONS, tickets_view: true }));
  const [creatingRole, setCreatingRole] = useState(false);

  const [selectedStaffId, setSelectedStaffId] = useState<number | null>(null);
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffPassword, setNewStaffPassword] = useState('');
  const [newStaffRoleId, setNewStaffRoleId] = useState('helper');
  const [staffDrafts, setStaffDrafts] = useState<
    Record<number, { name: string; email: string; role_id: string; password: string }>
  >({});
  const [creatingStaff, setCreatingStaff] = useState(false);
  const [updatingStaffId, setUpdatingStaffId] = useState<number | null>(null);
  const [confirmDeleteStaffId, setConfirmDeleteStaffId] = useState<number | null>(null);

  // Public Team Page Manager state
  const [teamMembers, setTeamMembers] = useState<TeamMemberItem[]>([]);
  const [teamDrafts, setTeamDrafts] = useState<
    Record<number, { name: string; role_id: string; specialty: string; avatar_url: string }>
  >({});
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamRoleId, setNewTeamRoleId] = useState('helper');
  const [newTeamSpecialty, setNewTeamSpecialty] = useState('');
  const [newTeamAvatarUrl, setNewTeamAvatarUrl] = useState('');
  const [creatingTeamMember, setCreatingTeamMember] = useState(false);
  const [savingTeamMemberId, setSavingTeamMemberId] = useState<number | null>(null);
  const [confirmDeleteTeamMemberId, setConfirmDeleteTeamMemberId] = useState<number | null>(null);

  const [summary, setSummary] = useState<AdminSummaryStats | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Filters & Selection
  const [appStatusFilter, setAppStatusFilter] = useState<'Toutes' | ApplicationStatus>('Toutes');
  const [appSearch, setAppSearch] = useState('');
  const [selectedApp, setSelectedApp] = useState<ApplicationRecord | null>(null);
  const [confirmDeleteAppId, setConfirmDeleteAppId] = useState<number | null>(null);

  // Per-application scoring state (strictly isolated by selectedApp.id)
  const [draftScores, setDraftScores] = useState<ApplicationScores>(() => createEmptyScores());
  const [scoresDirty, setScoresDirty] = useState(false);
  const [savingScores, setSavingScores] = useState(false);

  // Refusal reason dialog state
  const [refusalTargetApp, setRefusalTargetApp] = useState<ApplicationRecord | null>(null);
  const [refusalOption, setRefusalOption] = useState(DEFAULT_REFUSAL_OPTION);
  const [refusalDetailsInput, setRefusalDetailsInput] = useState('');
  const [refusalFormError, setRefusalFormError] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Appeal action state
  const [appealReplyInput, setAppealReplyInput] = useState('');
  const [processingAppeal, setProcessingAppeal] = useState(false);

  const [ticketFilter, setTicketFilter] = useState<'Tous' | TicketStatus>('Tous');
  const [ticketSearch, setTicketSearch] = useState('');
  const [selectedTicket, setSelectedTicket] = useState<TicketRecord | null>(null);
  const [loadingTicketDetail, setLoadingTicketDetail] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [updatingTicketStatus, setUpdatingTicketStatus] = useState(false);
  const [confirmDeleteTicketId, setConfirmDeleteTicketId] = useState<number | null>(null);

  // Ticket Quick-Reply Macros state
  const [ticketMacros, setTicketMacros] = useState<TicketMacro[]>([]);
  const [showMacroManager, setShowMacroManager] = useState(false);
  const [newMacroTitle, setNewMacroTitle] = useState('');
  const [newMacroCategory, setNewMacroCategory] = useState('Général');
  const [newMacroContent, setNewMacroContent] = useState('');
  const [savingMacroId, setSavingMacroId] = useState<number | 'new' | null>(null);
  const [macroDrafts, setMacroDrafts] = useState<
    Record<number, { title: string; category: string; content: string }>
  >({});

  useEffect(() => {
    if (!selectedApp) {
      setDraftScores(createEmptyScores());
      setScoresDirty(false);
      return;
    }
    setDraftScores(parseScoresJson(selectedApp.scores_json));
    setScoresDirty(false);
    setAppealReplyInput('');
  }, [selectedApp?.id, selectedApp?.scores_json]);

  const liveTotalScore = useMemo(() => computeTotalScore(draftScores), [draftScores]);
  const livePartAScore = useMemo(() => computePartScore(draftScores, 'A'), [draftScores]);
  const livePartBScore = useMemo(() => computePartScore(draftScores, 'B'), [draftScores]);
  const meetsThreshold = liveTotalScore >= SCORE_PASS_THRESHOLD;

  const handleScoreChange = (key: ScoringCriterionKey, nextValue: number) => {
    setDraftScores((prev) => ({
      ...prev,
      [key]: nextValue,
    }));
    setScoresDirty(true);
  };

  const syncOfferDrafts = useCallback((nextOffers: Offer[]) => {
    setOfferDrafts(
      Object.fromEntries(
        nextOffers.map((o) => [
          o.id,
          {
            title: o.title,
            department: o.department,
            commitment: o.commitment,
            slots: o.slots,
          },
        ])
      )
    );
  }, []);

  const hasPerm = useCallback(
    (key: PermissionKey) => {
      if (!admin) return false;
      if (admin.is_founder) return true;
      return Boolean(admin.permissions?.[key]);
    },
    [admin]
  );

  const hasTeamTabAccess =
    hasPerm('team_manage') ||
    hasPerm('team_add') ||
    hasPerm('team_edit') ||
    hasPerm('team_delete');
  const hasStaffDossierAccess =
    hasPerm('staff_dossiers_view') || hasPerm('staff_dossiers_sanction');
  const hasBadgesTabAccess = hasPerm('badges_manage') || hasPerm('players_manage');
  const hasChannelPermsAccess = hasPerm('roles_manage') || hasPerm('channels_manage');
  const hasRolesTabAccess = hasPerm('roles_manage') || hasPerm('channels_manage');
  const canTeamAdd = hasPerm('team_manage') || hasPerm('team_add');
  const canTeamEdit = hasPerm('team_manage') || hasPerm('team_edit');
  const canTeamDelete = hasPerm('team_manage') || hasPerm('team_delete');

  const syncRoleDrafts = useCallback((nextRoles: StaffRole[]) => {
    setRoleDrafts(
      Object.fromEntries(
        nextRoles.map((r) => [
          r.id,
          {
            name: r.name,
            color: r.color,
            name_html: r.name_html || '',
            permissions: { ...r.permissions },
          },
        ])
      )
    );
  }, []);

  const refreshSummary = useCallback(async () => {
    if (!adminToken) return;
    try {
      const res = await apiFetch<{ summary: AdminSummaryStats }>('/api/admin/summary', {
        token: adminToken,
      });
      setSummary(res.summary);
    } catch {
      // Ignore transient summary errors
    }
  }, [adminToken]);

  const loadAllData = useCallback(async () => {
    if (!adminToken) return;
    setLoadingData(true);
    setActionError(null);
    try {
      const meRes = await apiFetch<{ admin: AdminProfile }>('/api/admin/me', {
        token: adminToken,
      });
      const currentAdmin = meRes.admin;
      onAdminUpdated?.(currentAdmin);

      const can = (k: PermissionKey) =>
        Boolean(currentAdmin.is_founder || currentAdmin.permissions?.[k]);

      const [appsRes, ticketsRes, macrosRes, offersRes, rolesRes, teamRes, channelPermsRes, summaryRes] = await Promise.all([
        can('apps_view')
          ? apiFetch<{ applications: ApplicationRecord[] }>('/api/applications', {
              token: adminToken,
            })
          : Promise.resolve({ applications: [] }),
        can('tickets_view')
          ? apiFetch<{ tickets: TicketRecord[] }>('/api/admin/tickets', {
              token: adminToken,
            })
          : Promise.resolve({ tickets: [] }),
        can('tickets_view') || can('tickets_reply')
          ? apiFetch<{ macros: TicketMacro[] }>('/api/admin/ticket-macros', {
              token: adminToken,
            }).catch(() => ({ macros: [] }))
          : Promise.resolve({ macros: [] }),
        can('offers_manage')
          ? apiFetch<{ offers: Offer[] }>('/api/admin/offers', {
              token: adminToken,
            })
          : Promise.resolve({ offers: [] }),
        can('roles_manage')
          ? apiFetch<{ roles: StaffRole[]; staff: StaffMemberAccount[] }>('/api/admin/roles', {
              token: adminToken,
            })
          : Promise.resolve({ roles: [], staff: [] }),
        can('team_manage') || can('team_add') || can('team_edit') || can('team_delete')
          ? apiFetch<{ members: TeamMemberItem[]; roles: StaffRole[] }>('/api/admin/team', {
              token: adminToken,
            })
          : Promise.resolve({ members: [], roles: [] }),
        can('roles_manage') || can('channels_manage')
          ? apiFetch<ChannelPermissionsPayload>('/api/admin/channel-permissions', {
              token: adminToken,
            }).catch(() => ({ channels: [], roles: [], permissions: [] }))
          : Promise.resolve({ channels: [], roles: [], permissions: [] }),
        apiFetch<{ summary: AdminSummaryStats }>('/api/admin/summary', {
          token: adminToken,
        }).catch(() => ({ summary: null })),
      ]);

      setSummary(summaryRes.summary);
      const resolvedRoles = rolesRes.roles.length > 0 ? rolesRes.roles : teamRes.roles;
      setChannelPermChannels(channelPermsRes.channels || []);
      setChannelPermRoles(channelPermsRes.roles || []);
      const nextPermMap: Record<string, { can_view: boolean; can_send: boolean }> = {};
      for (const p of channelPermsRes.permissions || []) {
        nextPermMap[`${p.channel_id}::${p.role_id}`] = {
          can_view: Boolean(p.can_view),
          can_send: Boolean(p.can_send),
        };
      }
      setChannelPermMap(nextPermMap);

      setApplications(appsRes.applications);
      setTickets(ticketsRes.tickets);
      setTicketMacros(macrosRes.macros);
      setMacroDrafts(
        Object.fromEntries(
          macrosRes.macros.map((m) => [
            m.id,
            { title: m.title, category: m.category, content: m.content },
          ])
        )
      );
      setOffers(offersRes.offers);
      syncOfferDrafts(offersRes.offers);
      setRoles(resolvedRoles);
      setStaffAccounts(rolesRes.staff);
      syncRoleDrafts(resolvedRoles);
      setTeamMembers(teamRes.members);
      setTeamDrafts(
        Object.fromEntries(
          teamRes.members.map((m) => [
            m.id,
            {
              name: m.name,
              role_id: m.role_id,
              specialty: m.specialty || '',
              avatar_url: m.avatar_url || '',
            },
          ])
        )
      );
      setStaffDrafts(
        Object.fromEntries(
          rolesRes.staff.map((m) => [
            m.id,
            {
              name: m.name,
              email: m.email,
              role_id: m.role_id,
              password: '',
            },
          ])
        )
      );

      setSelectedApp((prev) =>
        prev ? appsRes.applications.find((a) => a.id === prev.id) ?? null : null
      );
      setSelectedTicket((prev) => {
        if (!prev) return null;
        const matched = ticketsRes.tickets.find((t) => t.id === prev.id);
        return matched ? { ...prev, ...matched } : null;
      });
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Erreur de chargement des données admin.'
      );
    } finally {
      setLoadingData(false);
    }
  }, [adminToken, onAdminUpdated, syncOfferDrafts, syncRoleDrafts]);

  useEffect(() => {
    if (admin && adminToken) {
      loadAllData();
    }
  }, [admin?.id, adminToken]);

  useEffect(() => {
    if (!admin) return;
    const allowedTabs: AdminTab[] = [];
    if (hasPerm('apps_view')) allowedTabs.push('applications');
    if (hasPerm('offers_manage')) allowedTabs.push('offers');
    if (hasPerm('tickets_view')) allowedTabs.push('tickets');
    if (hasPerm('rules_manage')) allowedTabs.push('rules');
    if (hasTeamTabAccess) allowedTabs.push('team');
    if (hasPerm('players_manage')) allowedTabs.push('players');
    if (hasBadgesTabAccess) allowedTabs.push('badges');
    if (hasStaffDossierAccess) allowedTabs.push('staff_dossiers');
    if (hasPerm('logs_view') || hasPerm('roles_manage')) allowedTabs.push('logs');
    if (hasRolesTabAccess) allowedTabs.push('roles');
    if (hasPerm('roles_manage')) allowedTabs.push('webhooks');
    if (!hasPerm('roles_manage') && hasChannelPermsAccess && rolesSubTab !== 'channels') {
      setRolesSubTab('channels');
    }
    if (allowedTabs.length > 0 && !allowedTabs.includes(activeTab)) {
      setActiveTab(allowedTabs[0]);
    }
  }, [
    admin,
    activeTab,
    rolesSubTab,
    hasPerm,
    hasTeamTabAccess,
    hasStaffDossierAccess,
    hasBadgesTabAccess,
    hasRolesTabAccess,
    hasChannelPermsAccess,
  ]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginNotice(null);
    setLoginLoading(true);
    try {
      const res = await apiFetch<{ token: string; admin: AdminProfile }>('/api/admin/login', {
        method: 'POST',
        body: { email: email.trim(), password },
      });
      onAdminLogin(res.token, res.admin);
      setPassword('');
    } catch (err) {
      setLoginError(err instanceof ApiError ? err.message : 'Connexion administrateur refusée.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleAdminRecoveryReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginNotice(null);
    setLoginLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/admin/recovery-key/reset', {
        method: 'POST',
        body: {
          email: email.trim(),
          recoveryKey: adminRecoveryKey.trim(),
          newPassword: adminRecoveryNewPassword,
        },
      });
      setAdminRecoveryKey('');
      setAdminRecoveryNewPassword('');
      setPassword('');
      setAdminRecoveryMode(false);
      setLoginNotice(res.message);
    } catch (err) {
      setLoginError(
        err instanceof ApiError ? err.message : 'Clé de sécurité ou e-mail administrateur invalide.'
      );
    } finally {
      setLoginLoading(false);
    }
  };

  const handleRegenerateStaffRecoveryKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setStaffRecoveryError(null);
    setStaffRecoveryBusy(true);
    try {
      const res = await apiFetch<{
        message: string;
        recovery_key: string;
        admin: AdminProfile;
      }>('/api/admin/me/recovery-key/regenerate', {
        method: 'POST',
        token: adminToken,
        body: { currentPassword: staffRecoveryPassword },
      });
      onAdminUpdated?.(res.admin);
      setGeneratedStaffRecoveryKey(res.recovery_key);
      setCopiedStaffRecoveryKey(false);
      setStaffRecoveryPassword('');
    } catch (err) {
      setStaffRecoveryError(
        err instanceof ApiError ? err.message : 'Impossible de générer la clé de sécurité.'
      );
    } finally {
      setStaffRecoveryBusy(false);
    }
  };

  const handleCopyStaffRecoveryKey = async () => {
    if (!generatedStaffRecoveryKey) return;
    try {
      await navigator.clipboard.writeText(generatedStaffRecoveryKey);
      setCopiedStaffRecoveryKey(true);
      setTimeout(() => setCopiedStaffRecoveryKey(false), 2200);
    } catch {
      // Clipboard blocked
    }
  };

  const handleToggleChannelRolePerm = (
    channelId: string,
    roleId: string,
    field: 'can_view' | 'can_send'
  ) => {
    const key = `${channelId}::${roleId}`;
    setChannelPermMap((prev) => {
      const curr = prev[key] || { can_view: true, can_send: true };
      if (field === 'can_view') {
        const nextView = !curr.can_view;
        return {
          ...prev,
          [key]: {
            can_view: nextView,
            can_send: nextView ? curr.can_send : false,
          },
        };
      }
      const nextSend = !curr.can_send;
      return {
        ...prev,
        [key]: {
          can_view: nextSend ? true : curr.can_view,
          can_send: nextSend,
        },
      };
    });
  };

  const handleSaveChannelPermissions = async () => {
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    setSavingChannelPerms(true);
    try {
      const payload: ChannelRolePermission[] = [];
      for (const ch of channelPermChannels) {
        for (const r of channelPermRoles) {
          const entry = channelPermMap[`${ch.id}::${r.id}`] || {
            can_view: true,
            can_send: true,
          };
          payload.push({
            channel_id: ch.id,
            role_id: r.id,
            can_view: r.is_founder ? true : entry.can_view,
            can_send: r.is_founder ? true : entry.can_send,
          });
        }
      }
      const res = await apiFetch<ChannelPermissionsPayload & { message: string }>(
        '/api/admin/channel-permissions',
        {
          method: 'PUT',
          token: adminToken,
          body: { permissions: payload },
        }
      );
      setChannelPermChannels(res.channels || channelPermChannels);
      setChannelPermRoles(res.roles || channelPermRoles);
      const nextMap: Record<string, { can_view: boolean; can_send: boolean }> = {};
      for (const p of res.permissions || []) {
        nextMap[`${p.channel_id}::${p.role_id}`] = {
          can_view: Boolean(p.can_view),
          can_send: Boolean(p.can_send),
        };
      }
      setChannelPermMap(nextMap);
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.message
          : 'Impossible d’enregistrer les permissions des salons.'
      );
    } finally {
      setSavingChannelPerms(false);
    }
  };

  const handleSaveScores = async () => {
    if (!adminToken || !selectedApp) return;
    setActionError(null);
    setActionSuccess(null);
    setSavingScores(true);
    try {
      const res = await apiFetch<{ application: ApplicationRecord; message: string }>(
        `/api/applications/${selectedApp.id}`,
        {
          method: 'PATCH',
          token: adminToken,
          body: { scores: draftScores },
        }
      );
      setApplications((prev) =>
        prev.map((a) => (a.id === selectedApp.id ? res.application : a))
      );
      setSelectedApp(res.application);
      setScoresDirty(false);
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Erreur lors de la sauvegarde de l'évaluation."
      );
    } finally {
      setSavingScores(false);
    }
  };

  const handleUpdateAppStatus = async (
    appId: number,
    status: ApplicationStatus,
    refusalReason?: string
  ) => {
    if (!adminToken) return false;
    setActionError(null);
    setActionSuccess(null);
    setUpdatingStatus(true);
    try {
      const payload: {
        status: ApplicationStatus;
        refusal_reason?: string;
        scores?: ApplicationScores;
      } = { status };

      if (status === 'Refusée' && refusalReason !== undefined) {
        payload.refusal_reason = refusalReason;
      }
      if (
        selectedApp?.id === appId &&
        (scoresDirty ||
          ((status === 'Acceptée' || status === 'Refusée') &&
            (selectedApp.total_score === null || selectedApp.total_score === undefined)))
      ) {
        payload.scores = draftScores;
      }

      const res = await apiFetch<{ application: ApplicationRecord; message: string }>(
        `/api/applications/${appId}`,
        {
          method: 'PATCH',
          token: adminToken,
          body: payload,
        }
      );
      setApplications((prev) => prev.map((a) => (a.id === appId ? res.application : a)));
      if (selectedApp?.id === appId) {
        setSelectedApp(res.application);
        setScoresDirty(false);
      }
      setActionSuccess(res.message);
      void refreshSummary();
      return true;
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Erreur de mise à jour.';
      setActionError(msg);
      if (status === 'Refusée') {
        setRefusalFormError(msg);
      }
      return false;
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleStatusButtonClick = (app: ApplicationRecord, statusOption: ApplicationStatus) => {
    if (statusOption === 'Acceptée' && !meetsThreshold) return;
    if (statusOption === 'Refusée' && meetsThreshold) return;

    if (statusOption === 'Refusée') {
      setRefusalTargetApp(app);
      setRefusalOption(DEFAULT_REFUSAL_OPTION);
      setRefusalDetailsInput('');
      setRefusalFormError(null);
      return;
    }
    void handleUpdateAppStatus(app.id, statusOption);
  };

  const handleConfirmRefusal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refusalTargetApp) return;
    const detailsTrimmed = refusalDetailsInput.trim();
    const isCustomOnly = refusalOption.startsWith('Autre motif');

    if (isCustomOnly && detailsTrimmed.length < 3) {
      setRefusalFormError('Veuillez préciser le motif du refus dans le champ complémentaire.');
      return;
    }

    const fullReason = isCustomOnly
      ? detailsTrimmed
      : detailsTrimmed
        ? `${refusalOption} — ${detailsTrimmed}`
        : refusalOption;

    setRefusalFormError(null);
    const ok = await handleUpdateAppStatus(refusalTargetApp.id, 'Refusée', fullReason);
    if (ok) {
      setRefusalTargetApp(null);
      setRefusalOption(DEFAULT_REFUSAL_OPTION);
      setRefusalDetailsInput('');
    }
  };

  const handleProcessAppeal = async (decision: 'accept' | 'reject') => {
    if (!adminToken || !selectedApp) return;
    const trimmed = appealReplyInput.trim();
    if (trimmed.length < 3) {
      setActionError('Le message de réponse au joueur est obligatoire (au moins 3 caractères).');
      return;
    }

    setActionError(null);
    setActionSuccess(null);
    setProcessingAppeal(true);
    const endpoint = decision === 'accept' ? 'accept-appeal' : 'reject-appeal';
    try {
      const res = await apiFetch<{ application: ApplicationRecord; message: string }>(
        `/api/applications/${selectedApp.id}/${endpoint}`,
        {
          method: 'POST',
          token: adminToken,
          body: { appeal_reply: trimmed },
        }
      );
      setApplications((prev) =>
        prev.map((a) => (a.id === selectedApp.id ? res.application : a))
      );
      setSelectedApp(res.application);
      setAppealReplyInput('');
      setActionSuccess(res.message);
      void refreshSummary();
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Erreur lors du traitement de la contestation.'
      );
    } finally {
      setProcessingAppeal(false);
    }
  };

  const handleDeleteApp = async (appId: number) => {
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    try {
      await apiFetch<{ message: string }>(`/api/applications/${appId}`, {
        method: 'DELETE',
        token: adminToken,
      });
      setApplications((prev) => prev.filter((a) => a.id !== appId));
      if (selectedApp?.id === appId) setSelectedApp(null);
      setConfirmDeleteAppId(null);
      setActionSuccess(`Candidature #${appId} supprimée.`);
      void refreshSummary();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Erreur lors de la suppression.');
    }
  };

  const handleSelectTicket = async (ticket: TicketRecord) => {
    if (!adminToken) return;
    setSelectedTicket(ticket);
    setReplyText('');
    setConfirmDeleteTicketId(null);
    setLoadingTicketDetail(true);
    try {
      const res = await apiFetch<{ ticket: TicketRecord }>(`/api/admin/tickets/${ticket.id}`, {
        token: adminToken,
      });
      setSelectedTicket(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Impossible de charger le ticket.');
    } finally {
      setLoadingTicketDetail(false);
    }
  };

  const handleSendTicketReply = async (closeAfter = false) => {
    if (!adminToken || !selectedTicket) return;
    const trimmed = replyText.trim();
    if (trimmed.length < 2) {
      setActionError('Veuillez saisir une réponse (au moins 2 caractères).');
      return;
    }
    setActionError(null);
    setActionSuccess(null);
    setSendingReply(true);
    try {
      const res = await apiFetch<{ ticket: TicketRecord; message: string }>(
        `/api/admin/tickets/${selectedTicket.id}/reply`,
        {
          method: 'POST',
          token: adminToken,
          body: { message: trimmed, closeAfter },
        }
      );
      setTickets((prev) => prev.map((t) => (t.id === selectedTicket.id ? res.ticket : t)));
      setSelectedTicket(res.ticket);
      setReplyText('');
      setActionSuccess(res.message);
      void refreshSummary();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Erreur d'envoi de la réponse.");
    } finally {
      setSendingReply(false);
    }
  };

  const handleChangeTicketStatus = async (
    ticketId: number,
    status: TicketStatus
  ) => {
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    setUpdatingTicketStatus(true);
    try {
      const res = await apiFetch<{ ticket: TicketRecord; message: string }>(
        `/api/admin/tickets/${ticketId}/status`,
        {
          method: 'PATCH',
          token: adminToken,
          body: { status },
        }
      );
      setTickets((prev) => prev.map((t) => (t.id === ticketId ? res.ticket : t)));
      if (selectedTicket?.id === ticketId) setSelectedTicket(res.ticket);
      setActionSuccess(res.message);
      void refreshSummary();
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Erreur lors du changement de statut.'
      );
    } finally {
      setUpdatingTicketStatus(false);
    }
  };

  const handleDeleteTicket = async (ticketId: number) => {
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    try {
      await apiFetch<{ message: string }>(`/api/admin/tickets/${ticketId}`, {
        method: 'DELETE',
        token: adminToken,
      });
      setTickets((prev) => prev.filter((t) => t.id !== ticketId));
      if (selectedTicket?.id === ticketId) setSelectedTicket(null);
      setConfirmDeleteTicketId(null);
      setActionSuccess(`Ticket #${ticketId} supprimé.`);
      void refreshSummary();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Erreur lors de la suppression.');
    }
  };

  const syncMacrosState = (nextMacros: TicketMacro[]) => {
    setTicketMacros(nextMacros);
    setMacroDrafts(
      Object.fromEntries(
        nextMacros.map((m) => [m.id, { title: m.title, category: m.category, content: m.content }])
      )
    );
  };

  const handleApplyTicketMacro = (macro: TicketMacro) => {
    const pseudo = selectedTicket?.pseudo || 'Joueur';
    const staffName = admin?.name || 'Staff';
    const resolved = macro.content
      .replace(/\{pseudo\}/gi, pseudo)
      .replace(/\{staff\}/gi, staffName);
    setReplyText((prev) => (prev.trim() ? `${prev.trimEnd()}\n\n${resolved}` : resolved));
  };

  const handleCreateMacro = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    setSavingMacroId('new');
    try {
      const res = await apiFetch<{ message: string; macros: TicketMacro[] }>(
        '/api/admin/ticket-macros',
        {
          method: 'POST',
          token: adminToken,
          body: {
            title: newMacroTitle.trim(),
            category: newMacroCategory.trim() || 'Général',
            content: newMacroContent.trim(),
          },
        }
      );
      syncMacrosState(res.macros);
      setNewMacroTitle('');
      setNewMacroCategory('Général');
      setNewMacroContent('');
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Erreur lors de la création du modèle.');
    } finally {
      setSavingMacroId(null);
    }
  };

  const handleSaveMacro = async (macroId: number) => {
    if (!adminToken) return;
    const draft = macroDrafts[macroId];
    if (!draft) return;
    setActionError(null);
    setActionSuccess(null);
    setSavingMacroId(macroId);
    try {
      const res = await apiFetch<{ message: string; macros: TicketMacro[] }>(
        `/api/admin/ticket-macros/${macroId}`,
        {
          method: 'PATCH',
          token: adminToken,
          body: {
            title: draft.title.trim(),
            category: draft.category.trim() || 'Général',
            content: draft.content.trim(),
          },
        }
      );
      syncMacrosState(res.macros);
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Erreur lors de la mise à jour.');
    } finally {
      setSavingMacroId(null);
    }
  };

  const handleDeleteMacro = async (macroId: number) => {
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    setSavingMacroId(macroId);
    try {
      const res = await apiFetch<{ message: string; macros: TicketMacro[] }>(
        `/api/admin/ticket-macros/${macroId}`,
        {
          method: 'DELETE',
          token: adminToken,
        }
      );
      syncMacrosState(res.macros);
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Erreur lors de la suppression.');
    } finally {
      setSavingMacroId(null);
    }
  };

  const handleToggleOfferOpen = async (offer: Offer) => {
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    setSavingOfferId(offer.id);
    try {
      const res = await apiFetch<{ message: string; offers: Offer[] }>(
        `/api/admin/offers/${offer.id}`,
        {
          method: 'PATCH',
          token: adminToken,
          body: { is_open: !offer.is_open },
        }
      );
      setOffers(res.offers);
      syncOfferDrafts(res.offers);
      setActionSuccess(res.message);
      void refreshSummary();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Erreur lors du changement de statut.');
    } finally {
      setSavingOfferId(null);
    }
  };

  const handleToggleAllOffers = async (isOpen: boolean) => {
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    setTogglingAllOffers(true);
    try {
      const res = await apiFetch<{ message: string; offers: Offer[] }>(
        '/api/admin/offers/toggle-all',
        {
          method: 'POST',
          token: adminToken,
          body: { is_open: isOpen },
        }
      );
      setOffers(res.offers);
      syncOfferDrafts(res.offers);
      setActionSuccess(res.message);
      void refreshSummary();
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Erreur lors de la mise à jour globale.'
      );
    } finally {
      setTogglingAllOffers(false);
    }
  };

  const handleOfferDraftChange = (
    offerId: string,
    field: 'title' | 'department' | 'commitment' | 'slots',
    value: string
  ) => {
    setOfferDrafts((prev) => ({
      ...prev,
      [offerId]: {
        ...(prev[offerId] || { title: '', department: '', commitment: '', slots: '' }),
        [field]: value,
      },
    }));
  };

  const handleSaveOffer = async (offerId: string) => {
    if (!adminToken) return;
    const draft = offerDrafts[offerId];
    if (!draft) return;
    setActionError(null);
    setActionSuccess(null);
    setSavingOfferId(offerId);
    try {
      const res = await apiFetch<{ message: string; offers: Offer[] }>(
        `/api/admin/offers/${offerId}`,
        {
          method: 'PATCH',
          token: adminToken,
          body: {
            title: draft.title.trim(),
            department: draft.department.trim(),
            commitment: draft.commitment.trim(),
            slots: draft.slots.trim(),
          },
        }
      );
      setOffers(res.offers);
      syncOfferDrafts(res.offers);
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Erreur lors de la mise à jour du poste.');
    } finally {
      setSavingOfferId(null);
    }
  };

  const handleDeleteOffer = async (offerId: string) => {
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    setSavingOfferId(offerId);
    try {
      const res = await apiFetch<{ message: string; offers: Offer[] }>(
        `/api/admin/offers/${offerId}`,
        {
          method: 'DELETE',
          token: adminToken,
        }
      );
      setOffers(res.offers);
      syncOfferDrafts(res.offers);
      setConfirmDeleteOfferId(null);
      setActionSuccess(res.message);
      void refreshSummary();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Erreur lors de la suppression.');
    } finally {
      setSavingOfferId(null);
    }
  };

  const handleCreateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    setCreatingOffer(true);
    try {
      const res = await apiFetch<{ message: string; offers: Offer[] }>('/api/admin/offers', {
        method: 'POST',
        token: adminToken,
        body: {
          title: newOfferTitle.trim(),
          department: newOfferDepartment.trim(),
          commitment: newOfferCommitment.trim(),
          slots: newOfferSlots.trim(),
          is_open: true,
        },
      });
      setOffers(res.offers);
      syncOfferDrafts(res.offers);
      setNewOfferTitle('');
      setNewOfferDepartment('');
      setNewOfferCommitment('');
      setNewOfferSlots('2 postes ouverts');
      setActionSuccess(res.message);
      void refreshSummary();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Erreur lors de la création du poste.');
    } finally {
      setCreatingOffer(false);
    }
  };

  // --- Roles & Staff Management Handlers ---
  const handleToggleRoleDraftPerm = (roleId: string, key: PermissionKey) => {
    setRoleDrafts((prev) => {
      const current = prev[roleId];
      if (!current) return prev;
      return {
        ...prev,
        [roleId]: {
          ...current,
          permissions: {
            ...current.permissions,
            [key]: !current.permissions[key],
          },
        },
      };
    });
  };

  const handleRoleDraftNameChange = (roleId: string, name: string) => {
    setRoleDrafts((prev) => {
      const current = prev[roleId];
      if (!current) return prev;
      return {
        ...prev,
        [roleId]: { ...current, name },
      };
    });
  };

  const handleRoleDraftColorChange = (roleId: string, color: string) => {
    setRoleDrafts((prev) => {
      const current = prev[roleId];
      if (!current) return prev;
      return {
        ...prev,
        [roleId]: { ...current, color },
      };
    });
  };

  const handleRoleDraftHtmlChange = (roleId: string, name_html: string) => {
    setRoleDrafts((prev) => {
      const current = prev[roleId];
      if (!current) return prev;
      return {
        ...prev,
        [roleId]: { ...current, name_html },
      };
    });
  };

  const handleSaveRole = async (roleId: string) => {
    if (!adminToken) return;
    const draft = roleDrafts[roleId];
    if (!draft) return;
    setActionError(null);
    setActionSuccess(null);
    setSavingRoleId(roleId);
    try {
      const res = await apiFetch<{
        message: string;
        roles: StaffRole[];
        staff: StaffMemberAccount[];
      }>(`/api/admin/roles/${roleId}`, {
        method: 'PATCH',
        token: adminToken,
        body: {
          name: draft.name.trim(),
          color: draft.color,
          name_html: draft.name_html.trim(),
          permissions: draft.permissions,
        },
      });
      setRoles(res.roles);
      setStaffAccounts(res.staff);
      syncRoleDrafts(res.roles);
      const updatedRole = res.roles.find((r) => r.id === roleId);
      if (updatedRole) {
        if (admin && admin.role_id === updatedRole.id) {
          onAdminUpdated?.({
            ...admin,
            role_name: updatedRole.name,
            role_color: updatedRole.color,
            role_name_html: updatedRole.name_html,
            permissions: updatedRole.permissions,
          });
        }
        setTeamMembers((prev) =>
          prev.map((m) =>
            m.role_id === updatedRole.id
              ? {
                  ...m,
                  role_name: updatedRole.name,
                  role_color: updatedRole.color,
                  role_name_html: updatedRole.name_html,
                }
              : m
          )
        );
      }
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Erreur de sauvegarde du rôle.');
    } finally {
      setSavingRoleId(null);
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    setCreatingRole(true);
    try {
      const createdName = newRoleName.trim();
      const res = await apiFetch<{
        message: string;
        roles: StaffRole[];
        staff: StaffMemberAccount[];
      }>('/api/admin/roles', {
        method: 'POST',
        token: adminToken,
        body: {
          name: createdName,
          color: newRoleColor,
          name_html: newRoleNameHtml.trim(),
          permissions: newRolePerms,
        },
      });
      setRoles(res.roles);
      setStaffAccounts(res.staff);
      syncRoleDrafts(res.roles);
      const justCreated = res.roles.find(
        (r) => r.name.toLowerCase() === createdName.toLowerCase()
      );
      setNewRoleName('');
      setNewRoleNameHtml('');
      setNewRolePerms({ ...EMPTY_PERMISSIONS, tickets_view: true });
      setShowCreateRolePanel(false);
      if (justCreated) {
        setSelectedRoleId(justCreated.id);
      }
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Erreur lors de la création du rôle.');
    } finally {
      setCreatingRole(false);
    }
  };

  const handleDeleteRole = async (roleId: string) => {
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    setSavingRoleId(roleId);
    try {
      const res = await apiFetch<{
        message: string;
        roles: StaffRole[];
        staff: StaffMemberAccount[];
      }>(`/api/admin/roles/${roleId}`, {
        method: 'DELETE',
        token: adminToken,
      });
      setRoles(res.roles);
      setStaffAccounts(res.staff);
      syncRoleDrafts(res.roles);
      setConfirmDeleteRoleId(null);
      if (selectedRoleId === roleId) {
        setSelectedRoleId(null);
      }
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Impossible de supprimer ce rôle.');
    } finally {
      setSavingRoleId(null);
    }
  };

  const syncStaffDrafts = useCallback((nextStaff: StaffMemberAccount[]) => {
    setStaffDrafts(
      Object.fromEntries(
        nextStaff.map((m) => [
          m.id,
          {
            name: m.name,
            email: m.email,
            role_id: m.role_id,
            password: '',
          },
        ])
      )
    );
  }, []);

  const handleCreateStaffAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    setCreatingStaff(true);
    try {
      const res = await apiFetch<{
        message: string;
        roles: StaffRole[];
        staff: StaffMemberAccount[];
      }>('/api/admin/staff', {
        method: 'POST',
        token: adminToken,
        body: {
          name: newStaffName.trim(),
          email: newStaffEmail.trim(),
          password: newStaffPassword,
          role_id: newStaffRoleId,
        },
      });
      setRoles(res.roles);
      setStaffAccounts(res.staff);
      syncStaffDrafts(res.staff);
      setNewStaffName('');
      setNewStaffEmail('');
      setNewStaffPassword('');
      setShowCreateStaffForm(false);
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Erreur lors de la création du compte staff.'
      );
    } finally {
      setCreatingStaff(false);
    }
  };

  const handleSaveStaffMember = async (
    staffId: number,
    override?: Partial<{ name: string; email: string; role_id: string; password: string }>
  ) => {
    if (!adminToken) return;
    const draft = staffDrafts[staffId];
    if (!draft && !override) return;
    setActionError(null);
    setActionSuccess(null);
    setUpdatingStaffId(staffId);
    try {
      const bodyPayload: Record<string, unknown> = {
        name: (override?.name ?? draft?.name ?? '').trim(),
        email: (override?.email ?? draft?.email ?? '').trim(),
        role_id: override?.role_id ?? draft?.role_id,
      };
      const nextPassword = override?.password ?? draft?.password ?? '';
      if (nextPassword) {
        bodyPayload.password = nextPassword;
      }
      const res = await apiFetch<{
        message: string;
        roles: StaffRole[];
        staff: StaffMemberAccount[];
      }>(`/api/admin/staff/${staffId}`, {
        method: 'PATCH',
        token: adminToken,
        body: bodyPayload,
      });
      setRoles(res.roles);
      setStaffAccounts(res.staff);
      syncStaffDrafts(res.staff);
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Erreur lors de la mise à jour du membre.'
      );
    } finally {
      setUpdatingStaffId(null);
    }
  };

  const syncTeamDrafts = useCallback((nextMembers: TeamMemberItem[]) => {
    setTeamDrafts(
      Object.fromEntries(
        nextMembers.map((m) => [
          m.id,
          {
            name: m.name,
            role_id: m.role_id,
            specialty: m.specialty || '',
            avatar_url: m.avatar_url || '',
          },
        ])
      )
    );
  }, []);

  const handleCreateTeamMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    setCreatingTeamMember(true);
    try {
      const res = await apiFetch<{
        message: string;
        members: TeamMemberItem[];
        roles: StaffRole[];
      }>('/api/admin/team', {
        method: 'POST',
        token: adminToken,
        body: {
          name: newTeamName.trim(),
          role_id: newTeamRoleId,
          specialty: newTeamSpecialty.trim(),
          avatar_url: newTeamAvatarUrl.trim(),
        },
      });
      setTeamMembers(res.members);
      if (res.roles.length > 0) setRoles(res.roles);
      syncTeamDrafts(res.members);
      setNewTeamName('');
      setNewTeamSpecialty('');
      setNewTeamAvatarUrl('');
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Erreur lors de l'ajout sur la page Équipe."
      );
    } finally {
      setCreatingTeamMember(false);
    }
  };

  const handleSaveTeamMember = async (memberId: number) => {
    if (!adminToken) return;
    const draft = teamDrafts[memberId];
    if (!draft) return;
    setActionError(null);
    setActionSuccess(null);
    setSavingTeamMemberId(memberId);
    try {
      const res = await apiFetch<{
        message: string;
        members: TeamMemberItem[];
        roles: StaffRole[];
      }>(`/api/admin/team/${memberId}`, {
        method: 'PATCH',
        token: adminToken,
        body: {
          name: draft.name.trim(),
          role_id: draft.role_id,
          specialty: draft.specialty.trim(),
          avatar_url: draft.avatar_url.trim(),
        },
      });
      setTeamMembers(res.members);
      if (res.roles.length > 0) setRoles(res.roles);
      syncTeamDrafts(res.members);
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Erreur lors de la mise à jour du membre.'
      );
    } finally {
      setSavingTeamMemberId(null);
    }
  };

  const handleDeleteTeamMember = async (memberId: number) => {
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    setSavingTeamMemberId(memberId);
    try {
      const res = await apiFetch<{
        message: string;
        members: TeamMemberItem[];
        roles: StaffRole[];
      }>(`/api/admin/team/${memberId}`, {
        method: 'DELETE',
        token: adminToken,
      });
      setTeamMembers(res.members);
      syncTeamDrafts(res.members);
      setConfirmDeleteTeamMemberId(null);
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Impossible de retirer ce membre.'
      );
    } finally {
      setSavingTeamMemberId(null);
    }
  };

  const handleDeleteStaffAccount = async (staffId: number) => {
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    setUpdatingStaffId(staffId);
    try {
      const res = await apiFetch<{
        message: string;
        roles: StaffRole[];
        staff: StaffMemberAccount[];
      }>(`/api/admin/staff/${staffId}`, {
        method: 'DELETE',
        token: adminToken,
      });
      setRoles(res.roles);
      setStaffAccounts(res.staff);
      syncStaffDrafts(res.staff);
      setConfirmDeleteStaffId(null);
      if (selectedStaffId === staffId) {
        setSelectedStaffId(null);
      }
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Erreur lors de la suppression du compte.'
      );
    } finally {
      setUpdatingStaffId(null);
    }
  };

  const filteredApplications = useMemo(() => {
    const q = appSearch.trim().toLowerCase();
    return applications.filter((a) => {
      if (appStatusFilter !== 'Toutes' && a.status !== appStatusFilter) return false;
      if (!q) return true;
      return (
        a.pseudo.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.position.toLowerCase().includes(q) ||
        a.discord.toLowerCase().includes(q)
      );
    });
  }, [applications, appStatusFilter, appSearch]);

  const filteredTickets = useMemo(() => {
    const q = ticketSearch.trim().toLowerCase();
    return tickets.filter((t) => {
      if (ticketFilter !== 'Tous' && t.status !== ticketFilter) return false;
      if (!q) return true;
      return (
        t.pseudo.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        String(t.id).includes(q)
      );
    });
  }, [tickets, ticketFilter, ticketSearch]);

  const openOffersCount = offers.filter((o) => o.is_open).length;

  // --- Admin Login Screen ---
  if (!admin || !adminToken) {
    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16">
        <div className="mx-auto max-w-md space-y-6">
          <div className="text-center space-y-2">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-amber-700/35 bg-amber-600/10 text-[#d97706]">
              <Shield className="w-5 h-5" />
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Administration Nocturna
            </h1>
            <p className="text-sm text-[#a1a1aa]">
              Accès réservé à l’équipe d’administration pour la gestion des candidatures et des
              messages.
            </p>
          </div>

          <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-6 sm:p-8 space-y-5">
            {loginError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                {loginError}
              </div>
            )}
            {loginNotice && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
                {loginNotice}
              </div>
            )}

            {!adminRecoveryMode ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="admin-email" className="block text-xs font-medium text-neutral-300">
                    E-mail administrateur
                  </label>
                  <input
                    id="admin-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@nocturna-rp.fr"
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="admin-pw" className="block text-xs font-medium text-neutral-300">
                    Mot de passe
                  </label>
                  <input
                    id="admin-pw"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mot de passe administrateur"
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loginLoading}
                  className="w-full rounded-xl bg-amber-600 hover:bg-amber-700 py-2.5 text-sm font-semibold text-[#050507] disabled:opacity-50 transition-colors duration-200 cursor-pointer"
                >
                  {loginLoading ? 'Vérification...' : 'Accéder au tableau de bord'}
                </button>

                <div className="pt-2 border-t border-[#1f1f26] flex items-center justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      setLoginError(null);
                      setLoginNotice(null);
                      setAdminRecoveryMode(true);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#a1a1aa] hover:text-[#d97706] cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Mot de passe oublié ? Utiliser ma clé de sécurité
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleAdminRecoveryReset} className="space-y-4">
                <div className="flex items-center gap-2 text-xs text-[#a1a1aa]">
                  <KeyRound className="w-4 h-4 text-[#d97706] shrink-0" />
                  <span>Réinitialisation du mot de passe staff par clé secrète</span>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="admin-rec-email" className="block text-xs font-medium text-neutral-300">
                    E-mail staff / administrateur
                  </label>
                  <input
                    id="admin-rec-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="staff@nocturna-rp.fr"
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="admin-rec-key" className="block text-xs font-medium text-neutral-300">
                    Clé de sécurité secrète
                  </label>
                  <input
                    id="admin-rec-key"
                    type="text"
                    required
                    value={adminRecoveryKey}
                    onChange={(e) => setAdminRecoveryKey(e.target.value.toUpperCase())}
                    placeholder="NOC-XXXX-XXXX-XXXX-XXXX"
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 font-mono text-sm text-[#d97706] placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="admin-rec-pw" className="block text-xs font-medium text-neutral-300">
                    Nouveau mot de passe (min. 6 caractères)
                  </label>
                  <input
                    id="admin-rec-pw"
                    type="password"
                    required
                    minLength={6}
                    value={adminRecoveryNewPassword}
                    onChange={(e) => setAdminRecoveryNewPassword(e.target.value)}
                    placeholder="Choisissez un nouveau mot de passe"
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loginLoading}
                  className="w-full rounded-xl bg-amber-600 hover:bg-amber-700 py-2.5 text-sm font-semibold text-[#050507] disabled:opacity-50 transition-colors duration-200 cursor-pointer"
                >
                  {loginLoading ? 'Réinitialisation...' : 'Valider la réinitialisation'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setLoginError(null);
                    setAdminRecoveryMode(false);
                  }}
                  className="inline-flex items-center gap-1 text-xs text-[#a1a1aa] hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Retour à la connexion
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  // --- Authenticated Admin Dashboard ---
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 sm:py-12 space-y-8">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#1f1f26]">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d97706]">
            Tableau de bord Administration
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Gestion Nocturna
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#a1a1aa]">
            <span>
              Connecté :{' '}
              <strong className="text-white">
                <StyledRoleText text={admin.name || admin.email} html={admin.role_name_html} />
              </strong>{' '}
              ({admin.email})
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getRoleBadgeClasses(
                admin.role_color
              )}`}
            >
              {admin.is_founder && <Crown className="w-3 h-3" />}
              <StyledRoleText text={admin.role_name} html={admin.role_name_html} />
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setStaffRecoveryError(null);
              setStaffRecoveryPassword('');
              setStaffSecurityModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] px-3.5 py-2 text-xs font-semibold text-[#e4e4e7] hover:border-amber-600/50 hover:text-white transition-colors cursor-pointer"
          >
            <KeyRound
              className={`w-3.5 h-3.5 ${
                admin.has_recovery_key ? 'text-emerald-400' : 'text-amber-400'
              }`}
            />
            Clé de sécurité
          </button>
          <button
            type="button"
            onClick={loadAllData}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] px-3.5 py-2 text-xs font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            Actualiser
          </button>
          <button
            type="button"
            onClick={onAdminLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] px-3.5 py-2 text-xs font-semibold text-[#e4e4e7] hover:border-rose-500/45 hover:text-rose-300 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Quitter Admin
          </button>
        </div>
      </div>

      {/* Feedback banners */}
      {actionError && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          {actionSuccess}
        </div>
      )}

      {/* Section Tabs (Filtered by Role Permissions) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1f1f26] pb-4">
        <div className="flex flex-wrap items-center gap-2">
          {hasPerm('apps_view') && (
            <button
              type="button"
              onClick={() => setActiveTab('applications')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'applications'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'border border-zinc-800 bg-[#121216] text-[#a1a1aa] hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Candidatures ({applications.length})
            </button>
          )}
          {hasPerm('offers_manage') && (
            <button
              type="button"
              onClick={() => setActiveTab('offers')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'offers'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'border border-zinc-800 bg-[#121216] text-[#a1a1aa] hover:text-white'
              }`}
            >
              <Briefcase className="w-3.5 h-3.5" />
              Gérer candidatures &amp; postes ({openOffersCount}/{offers.length})
            </button>
          )}
          {hasPerm('tickets_view') && (
            <button
              type="button"
              onClick={() => setActiveTab('tickets')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'tickets'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'border border-zinc-800 bg-[#121216] text-[#a1a1aa] hover:text-white'
              }`}
            >
              <Ticket className="w-3.5 h-3.5" />
              Tickets Support ({tickets.length})
            </button>
          )}
          {hasPerm('rules_manage') && (
            <button
              type="button"
              onClick={() => setActiveTab('rules')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'rules'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'border border-zinc-800 bg-[#121216] text-[#a1a1aa] hover:text-white'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Règlement
            </button>
          )}
          {hasTeamTabAccess && (
            <button
              type="button"
              onClick={() => setActiveTab('team')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'team'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'border border-zinc-800 bg-[#121216] text-[#a1a1aa] hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Équipe ({teamMembers.length})
            </button>
          )}
          {hasPerm('players_manage') && (
            <button
              type="button"
              onClick={() => setActiveTab('players')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'players'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'border border-zinc-800 bg-[#121216] text-[#a1a1aa] hover:text-white'
              }`}
            >
              <UserCog className="w-3.5 h-3.5" />
              Joueurs
              {(summary?.pending_sanction_appeals ?? 0) > 0 && (
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                    activeTab === 'players'
                      ? 'bg-[#050507]/20 text-[#050507]'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {summary?.pending_sanction_appeals}
                </span>
              )}
            </button>
          )}
          {hasBadgesTabAccess && (
            <button
              type="button"
              onClick={() => setActiveTab('badges')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'badges'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'border border-zinc-800 bg-[#121216] text-[#a1a1aa] hover:text-white'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              Badges
            </button>
          )}
          {hasStaffDossierAccess && (
            <button
              type="button"
              onClick={() => setActiveTab('staff_dossiers')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'staff_dossiers'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'border border-zinc-800 bg-[#121216] text-[#a1a1aa] hover:text-white'
              }`}
            >
              <FolderKanban className="w-3.5 h-3.5" />
              Dossiers Staff
            </button>
          )}
          {(hasPerm('logs_view') || hasPerm('roles_manage')) && (
            <button
              type="button"
              onClick={() => setActiveTab('logs')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'logs'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'border border-zinc-800 bg-[#121216] text-[#a1a1aa] hover:text-white'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Logs & MySQL
            </button>
          )}
          {hasRolesTabAccess && (
            <button
              type="button"
              onClick={() => {
                if (!hasPerm('roles_manage') && hasChannelPermsAccess) {
                  setRolesSubTab('channels');
                }
                setActiveTab('roles');
              }}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'roles'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'border border-zinc-800 bg-[#121216] text-[#a1a1aa] hover:text-white'
              }`}
            >
              <Crown className="w-3.5 h-3.5" />
              {hasPerm('roles_manage')
                ? `Groupes, Staff & Salons (${roles.length})`
                : 'Permissions des salons'}
            </button>
          )}
          {hasPerm('roles_manage') && (
            <button
              type="button"
              onClick={() => setActiveTab('webhooks')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'webhooks'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'border border-zinc-800 bg-[#121216] text-[#a1a1aa] hover:text-white'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              Webhooks Discord
            </button>
          )}
        </div>

        {hasPerm('offers_manage') && offers.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {openOffersCount > 0 ? (
              <button
                type="button"
                disabled={togglingAllOffers}
                onClick={() => handleToggleAllOffers(false)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                Fermer toutes les candidatures
              </button>
            ) : (
              <button
                type="button"
                disabled={togglingAllOffers}
                onClick={() => handleToggleAllOffers(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                Ouvrir toutes les candidatures
              </button>
            )}
          </div>
        )}
      </div>

      {!hasPerm('apps_view') &&
        !hasPerm('offers_manage') &&
        !hasPerm('tickets_view') &&
        !hasPerm('rules_manage') &&
        !hasTeamTabAccess &&
        !hasPerm('players_manage') &&
        !hasBadgesTabAccess &&
        !hasStaffDossierAccess &&
        !hasPerm('logs_view') &&
        !hasRolesTabAccess && (
          <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-8 text-center text-sm text-[#a1a1aa]">
            Votre rôle ({admin.role_name}) ne dispose actuellement d’aucune permission d’accès sur
            le panel. Demandez à un Fondateur de vous attribuer des accès.
          </div>
        )}

      {/* TAB 1: APPLICATIONS */}
      {activeTab === 'applications' && hasPerm('apps_view') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Table / List */}
          <div className="lg:col-span-6 space-y-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex items-center gap-1 rounded-xl border border-[#1f1f26] bg-[#0c0c0f] p-1">
                {(['Toutes', 'En attente', 'Acceptée', 'Refusée'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setAppStatusFilter(status)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      appStatusFilter === status
                        ? 'bg-amber-600 text-[#050507]'
                        : 'text-[#a1a1aa] hover:text-white'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>

              <div className="relative flex-1 sm:max-w-[200px]">
                <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={appSearch}
                  onChange={(e) => setAppSearch(e.target.value)}
                  placeholder="Rechercher..."
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] pl-8 pr-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:border-amber-600 focus:outline-none"
                />
              </div>
            </div>

            {filteredApplications.length === 0 ? (
              <div className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] p-8 text-center text-sm text-[#a1a1aa]">
                Aucune candidature ne correspond aux filtres sélectionnés.
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-[#1f1f26] bg-[#0c0c0f] divide-y divide-[#1f1f26]">
                {filteredApplications.map((app) => {
                  const isSelected = selectedApp?.id === app.id;
                  const hasSavedScore =
                    app.total_score !== null && app.total_score !== undefined;
                  return (
                    <div
                      key={app.id}
                      onClick={() => setSelectedApp(app)}
                      className={`p-4 flex items-center justify-between gap-4 cursor-pointer transition-colors ${
                        isSelected ? 'bg-amber-600/10' : 'hover:bg-white/[0.02]'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 text-xs text-[#a1a1aa]">
                          <span className="font-mono tabular-nums">#{app.id}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[#d97706] truncate">{app.position}</span>
                        </div>
                        <div className="text-sm font-semibold text-white truncate">
                          {app.pseudo}
                        </div>
                        <div className="text-xs text-[#a1a1aa] truncate">{app.email}</div>
                      </div>

                      <div className="text-right shrink-0 space-y-1">
                        <div className="flex items-center justify-end gap-2">
                          {app.appeal_status === 'pending' && (
                            <span className="rounded-md border border-amber-700/45 bg-amber-600/15 px-1.5 py-0.5 text-[11px] font-semibold text-[#d97706]">
                              Contestation
                            </span>
                          )}
                          {hasSavedScore && (
                            <span
                              className={`rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                                (app.total_score ?? 0) >= SCORE_PASS_THRESHOLD
                                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400'
                                  : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                              }`}
                            >
                              {app.total_score}/100
                            </span>
                          )}
                          <ApplicationStatusLabel status={app.status} />
                        </div>
                        <div className="text-[11px] text-neutral-500 tabular-nums">
                          {formatDate(app.created_at)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Application Inspector + Independent Scoring */}
          <div className="lg:col-span-6">
            {selectedApp ? (
              <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-6 space-y-5">
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#1f1f26]">
                  <div>
                    <p className="text-xs font-medium text-[#d97706]">
                      Candidature #{selectedApp.id} · {selectedApp.position}
                    </p>
                    <h2 className="font-display text-xl font-bold text-white mt-1">
                      {selectedApp.pseudo}
                    </h2>
                    <p className="text-xs text-[#a1a1aa]">{selectedApp.email}</p>
                  </div>
                  <ApplicationStatusLabel status={selectedApp.status} />
                </div>

                {/* Section 1: Informations de profil (Non notées — 0 point) */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">
                      Informations de profil
                    </span>
                    <span className="rounded-md border border-zinc-800 bg-[#121216] px-2 py-0.5 text-[11px] font-medium text-[#a1a1aa]">
                      Informatif · Non noté (0 pt)
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3">
                      <span className="text-[#a1a1aa] block">Poste visé</span>
                      <span className="font-semibold text-[#d97706] mt-0.5 block truncate">
                        {selectedApp.position}
                      </span>
                    </div>
                    <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3">
                      <span className="text-[#a1a1aa] block">Identifiant Discord</span>
                      <span className="font-medium text-white mt-0.5 block truncate">
                        {selectedApp.discord}
                      </span>
                    </div>
                    <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3">
                      <span className="text-[#a1a1aa] block">Âge</span>
                      <span className="font-medium text-white tabular-nums mt-0.5 block">
                        {selectedApp.age ?? 'Non précisé'}
                      </span>
                    </div>
                    <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3">
                      <span className="text-[#a1a1aa] block">Microphone</span>
                      <span
                        className={`mt-1 inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold border ${
                          selectedApp.has_microphone === 'Oui'
                            ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-400'
                            : 'border-rose-500/35 bg-rose-500/15 text-rose-400'
                        }`}
                      >
                        {selectedApp.has_microphone || 'Non'}
                      </span>
                    </div>
                    <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3 col-span-2">
                      <span className="text-[#a1a1aa] block">Déjà été staff</span>
                      <span className="font-medium text-white mt-1 block">
                        {selectedApp.was_staff_before || 'Non'}
                      </span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3.5 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">Disponibilités</span>
                      <span className="text-[11px] text-neutral-500">Informatif (0 pt)</span>
                    </div>
                    <p className="text-[#a1a1aa] whitespace-pre-line leading-relaxed">
                      {selectedApp.availability || 'Non précisées'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3.5 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">Expérience Staff</span>
                      <span className="text-[11px] text-neutral-500">Informatif (0 pt)</span>
                    </div>
                    <p className="text-[#a1a1aa] whitespace-pre-line leading-relaxed">
                      {selectedApp.experience || 'Aucune expérience'}
                    </p>
                  </div>
                </div>

                {/* Live Admin Scoring Summary Card */}
                <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#a1a1aa]">
                        Barème équilibré (20 questions × 5 pts = 100 pts)
                      </p>
                      <div className="mt-1 flex flex-wrap items-baseline gap-2">
                        <span className="font-mono text-2xl font-bold text-white tabular-nums">
                          {liveTotalScore}
                        </span>
                        <span className="font-mono text-sm text-[#a1a1aa] tabular-nums">/ 100</span>
                        <span className="text-[11px] text-[#a1a1aa] tabular-nums">
                          (Partie A : {livePartAScore}/50 · Partie B : {livePartBScore}/50)
                        </span>
                        {selectedApp.total_score !== null &&
                          selectedApp.total_score !== undefined &&
                          !scoresDirty && (
                            <span className="text-[11px] text-neutral-500">
                              (Enregistré)
                            </span>
                          )}
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                        meetsThreshold
                          ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-400'
                          : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                      }`}
                    >
                      {meetsThreshold ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Seuil atteint (≥ 70/100)
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-3.5 h-3.5" />
                          Sous le seuil (&lt; 70/100)
                        </>
                      )}
                    </span>
                  </div>

                  {/* Progress bar */}
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1f1f26]">
                    <div
                      className={`h-full transition-all duration-200 ${
                        meetsThreshold ? 'bg-emerald-500' : 'bg-[#d97706]'
                      }`}
                      style={{ width: `${liveTotalScore}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <p className="text-[11px] text-[#a1a1aa]">
                      Seuil 70/100 requis pour accepter. Le score final est affiché au joueur après décision.
                    </p>
                    {hasPerm('apps_review') && (
                      <button
                        type="button"
                        onClick={handleSaveScores}
                        disabled={savingScores}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        {savingScores ? 'Sauvegarde...' : 'Sauvegarder les notes'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Section 2: 20 Questions notées (/100) */}
                {(() => {
                  const has20Questions = SCORING_CRITERIA.some((c) =>
                    Boolean(selectedApp[c.key])
                  );
                  return (
                    <div className="space-y-5">
                      {!has20Questions && (
                        <div className="rounded-xl border border-amber-700/35 bg-amber-600/10 p-3 text-xs text-amber-200">
                          Candidature issue de l’ancien format : ses réponses d’origine sont affichées
                          ci-dessous, avec la grille de notation actuelle à 20 critères (/100).
                          <div className="mt-2 space-y-1.5 text-[11px] text-[#a1a1aa]">
                            {selectedApp.why_aetheria && (
                              <p>
                                <strong className="text-white">Pourquoi Nocturna :</strong>{' '}
                                {selectedApp.why_aetheria}
                              </p>
                            )}
                            {selectedApp.motivation && (
                              <p>
                                <strong className="text-white">Motivation :</strong>{' '}
                                {selectedApp.motivation}
                              </p>
                            )}
                            {selectedApp.conflict_situation && (
                              <p>
                                <strong className="text-white">Situation 1 :</strong>{' '}
                                {selectedApp.conflict_situation}
                              </p>
                            )}
                            {selectedApp.impartiality_situation && (
                              <p>
                                <strong className="text-white">Situation 2 :</strong>{' '}
                                {selectedApp.impartiality_situation}
                              </p>
                            )}
                            {selectedApp.urgency_situation && (
                              <p>
                                <strong className="text-white">Situation 3 :</strong>{' '}
                                {selectedApp.urgency_situation}
                              </p>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Partie A */}
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-white">
                            Partie A — 10 Questions de Motivation & Personnalité
                          </p>
                          <span className="font-mono text-xs font-semibold text-[#d97706] tabular-nums">
                            {livePartAScore} / 50
                          </span>
                        </div>

                        {PART_A_CRITERIA.map((criterion) => (
                          <div
                            key={criterion.key}
                            className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3.5 space-y-1.5 text-xs"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="space-y-0.5">
                                <span className="font-semibold text-white block">
                                  {criterion.number}. {criterion.shortTitle}
                                </span>
                                <span className="text-[11px] text-neutral-500 block">
                                  {criterion.question}
                                </span>
                              </div>
                              <QuestionScoreSelect
                                criterionKey={criterion.key}
                                value={draftScores[criterion.key]}
                                disabled={!hasPerm('apps_review')}
                                onChange={handleScoreChange}
                              />
                            </div>
                            <p className="text-[#a1a1aa] whitespace-pre-line leading-relaxed pt-1">
                              {selectedApp[criterion.key] || 'Non renseignée'}
                            </p>
                          </div>
                        ))}
                      </div>

                      {/* Partie B */}
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-white">
                            Partie B — 10 Mises en situation concrètes
                          </p>
                          <span className="font-mono text-xs font-semibold text-[#d97706] tabular-nums">
                            {livePartBScore} / 50
                          </span>
                        </div>

                        {PART_B_CRITERIA.map((criterion) => (
                          <div
                            key={criterion.key}
                            className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3.5 space-y-1.5 text-xs"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="space-y-0.5">
                                <span className="font-semibold text-white block">
                                  {criterion.number}. {criterion.shortTitle}
                                </span>
                                <span className="text-[11px] text-neutral-500 block">
                                  {criterion.question}
                                </span>
                              </div>
                              <QuestionScoreSelect
                                criterionKey={criterion.key}
                                value={draftScores[criterion.key]}
                                disabled={!hasPerm('apps_review')}
                                onChange={handleScoreChange}
                              />
                            </div>
                            <p className="text-[#a1a1aa] whitespace-pre-line leading-relaxed pt-1">
                              {selectedApp[criterion.key] || 'Non renseignée'}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Decision & Strict Threshold Lock */}
                <div className="pt-4 border-t border-[#1f1f26] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-white">Décision finale</p>
                    <span
                      className={`text-[11px] font-medium ${
                        meetsThreshold ? 'text-emerald-400' : 'text-rose-300'
                      }`}
                    >
                      {meetsThreshold
                        ? 'Score ≥ 70/100 : refus bloqué, acceptation active'
                        : 'Score < 70/100 : acceptation bloquée, refus actif'}
                    </span>
                  </div>

                  {selectedApp.status === 'Refusée' && selectedApp.refusal_reason && (
                    <div className="rounded-xl border border-red-900/60 bg-red-950/35 px-3.5 py-2.5 text-xs space-y-1">
                      <span className="font-semibold text-red-300 block">
                        Motif du refus communiqué au joueur :
                      </span>
                      <p className="text-red-100/90 whitespace-pre-line leading-relaxed">
                        {selectedApp.refusal_reason}
                      </p>
                    </div>
                  )}

                  {hasPerm('apps_review') ? (
                    <div className="grid grid-cols-3 gap-2">
                      {(['En attente', 'Acceptée', 'Refusée'] as ApplicationStatus[]).map(
                        (statusOption) => {
                          const isLockedByScore =
                            (statusOption === 'Acceptée' && !meetsThreshold) ||
                            (statusOption === 'Refusée' && meetsThreshold);
                          const isDisabled = updatingStatus || isLockedByScore;
                          const lockHint =
                            statusOption === 'Acceptée' && !meetsThreshold
                              ? 'Bloqué : score inférieur à 70/100'
                              : statusOption === 'Refusée' && meetsThreshold
                                ? 'Bloqué : score supérieur ou égal à 70/100'
                                : undefined;

                          return (
                            <button
                              key={statusOption}
                              type="button"
                              disabled={isDisabled}
                              title={lockHint}
                              onClick={() => handleStatusButtonClick(selectedApp, statusOption)}
                              className={`rounded-xl py-2 px-2 text-xs font-semibold border transition-colors ${
                                isLockedByScore
                                  ? 'border-[#1f1f26] bg-[#08080b] text-neutral-600 opacity-45 cursor-not-allowed'
                                  : selectedApp.status === statusOption
                                    ? statusOption === 'Refusée'
                                      ? 'border-rose-500/45 bg-rose-500/15 text-rose-300 cursor-pointer'
                                      : statusOption === 'Acceptée'
                                        ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300 cursor-pointer'
                                        : 'border-amber-700 bg-amber-600/15 text-[#d97706] cursor-pointer'
                                    : 'border-zinc-800 bg-[#121216] text-[#a1a1aa] hover:border-zinc-700 hover:text-white cursor-pointer'
                              }`}
                            >
                              {statusOption}
                            </button>
                          );
                        }
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-xs text-[#a1a1aa]">
                      Mode lecture seule : votre rôle ({admin.role_name}) peut consulter les
                      candidatures mais ne permet pas de les noter ou de trancher.
                    </div>
                  )}

                  {/* Contestation du joueur */}
                  {selectedApp.appeal_status && selectedApp.appeal_status !== 'none' && (
                    <div className="rounded-xl border border-amber-700/40 bg-[#050507] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                          <MessageSquare className="w-3.5 h-3.5 text-[#d97706]" />
                          Contestation du joueur
                        </span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                            selectedApp.appeal_status === 'replied'
                              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                              : 'border-amber-700/45 bg-amber-600/15 text-[#d97706]'
                          }`}
                        >
                          {selectedApp.appeal_status === 'replied'
                            ? 'Contestation traitée'
                            : 'Contestation en cours'}
                        </span>
                      </div>

                      {selectedApp.appeal_message && (
                        <div className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] p-3 text-xs text-neutral-200 whitespace-pre-line leading-relaxed">
                          {selectedApp.appeal_message}
                        </div>
                      )}

                      {selectedApp.appeal_status !== 'pending' && selectedApp.appeal_reply && (
                        <div
                          className={`rounded-xl border p-3 space-y-1 text-xs ${
                            selectedApp.appeal_status === 'accepted'
                              ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-200'
                              : 'border-rose-500/30 bg-rose-500/5 text-rose-200'
                          }`}
                        >
                          <span className="font-semibold block">
                            {selectedApp.appeal_status === 'accepted'
                              ? 'Contestation acceptée — Réponse enregistrée :'
                              : 'Contestation refusée — Réponse enregistrée :'}
                          </span>
                          <p className="text-neutral-200 whitespace-pre-line leading-relaxed">
                            {selectedApp.appeal_reply}
                          </p>
                        </div>
                      )}

                      {selectedApp.appeal_status === 'pending' && hasPerm('apps_review') && (
                        <div className="space-y-3 pt-1">
                          <div className="space-y-1.5">
                            <label
                              htmlFor="admin-appeal-reply"
                              className="block text-xs font-semibold text-white"
                            >
                              Message de réponse au joueur <span className="text-rose-400">*</span>
                            </label>
                            <textarea
                              id="admin-appeal-reply"
                              rows={3}
                              required
                              minLength={3}
                              maxLength={2000}
                              value={appealReplyInput}
                              onChange={(e) => setAppealReplyInput(e.target.value)}
                              placeholder="Expliquez la décision du staff concernant cette contestation..."
                              className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                            <span className="text-[11px] text-[#a1a1aa]">
                              Choisissez l’issue de la contestation :
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={processingAppeal || appealReplyInput.trim().length < 3}
                                onClick={() => handleProcessAppeal('accept')}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {processingAppeal ? 'Traitement...' : 'Accepter la contestation'}
                              </button>
                              <button
                                type="button"
                                disabled={processingAppeal || appealReplyInput.trim().length < 3}
                                onClick={() => handleProcessAppeal('reject')}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-700 hover:bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                {processingAppeal ? 'Traitement...' : 'Refuser la contestation'}
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {hasPerm('apps_delete') && (
                    <div className="pt-2 flex items-center justify-end">
                      {confirmDeleteAppId === selectedApp.id ? (
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-rose-300">Confirmer ?</span>
                          <button
                            type="button"
                            onClick={() => handleDeleteApp(selectedApp.id)}
                            className="rounded-xl bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-600 cursor-pointer"
                          >
                            Supprimer
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteAppId(null)}
                            className="rounded-xl border border-zinc-800 bg-[#121216] px-3 py-1.5 text-xs text-[#e4e4e7] cursor-pointer"
                          >
                            Annuler
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAppId(selectedApp.id)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 hover:text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Supprimer la candidature
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-8 text-center text-sm text-[#a1a1aa]">
                Sélectionnez une candidature dans la liste pour consulter le dossier complet, noter
                les 20 questions sur 100 et valider la décision.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Refusal Reason Modal */}
      {refusalTargetApp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="refusal-modal-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#1f1f26]">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-rose-400">
                  Refus de candidature ({liveTotalScore}/100)
                </p>
                <h3
                  id="refusal-modal-title"
                  className="font-display text-lg font-bold text-white mt-1"
                >
                  Dossier #{refusalTargetApp.id} — {refusalTargetApp.pseudo}
                </h3>
                <p className="text-xs text-[#a1a1aa] mt-0.5">
                  Poste : {refusalTargetApp.position}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRefusalTargetApp(null);
                  setRefusalFormError(null);
                }}
                aria-label="Fermer la fenêtre"
                className="rounded-lg border border-zinc-800 bg-[#121216] p-1.5 text-[#a1a1aa] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmRefusal} className="space-y-4">
              <p className="text-xs text-[#a1a1aa]">
                Ce motif complet sera enregistré pour cette candidature et affiché avec le score
                final dans l’Espace Membre de{' '}
                <span className="text-white">{refusalTargetApp.pseudo}</span>.
              </p>

              <div className="space-y-2">
                <span className="block text-xs font-semibold text-white">
                  Motif principal <span className="text-rose-400">*</span>
                </span>
                <div className="space-y-1.5">
                  {REFUSAL_OPTIONS.map((option) => (
                    <label
                      key={option}
                      className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs cursor-pointer transition-colors ${
                        refusalOption === option
                          ? 'border-amber-700/70 bg-amber-600/10 text-white font-medium'
                          : 'border-[#1f1f26] bg-[#050507] text-[#a1a1aa] hover:text-white'
                      }`}
                    >
                      <input
                        type="radio"
                        name="refusal-option"
                        value={option}
                        checked={refusalOption === option}
                        onChange={() => setRefusalOption(option)}
                        className="accent-amber-600"
                      />
                      <span>{option}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="refusal-details-textarea"
                  className="block text-xs font-semibold text-white"
                >
                  Détails complémentaires{' '}
                  <span className="font-normal text-[#a1a1aa]">
                    (pourquoi les points n’ont pas suffi)
                  </span>
                </label>
                <textarea
                  id="refusal-details-textarea"
                  rows={3}
                  maxLength={850}
                  value={refusalDetailsInput}
                  onChange={(e) => setRefusalDetailsInput(e.target.value)}
                  placeholder="Ex : Les réponses aux mises en situation 14 et 17 manquent de précision sur la procédure d'intervention..."
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-rose-500 focus:outline-none"
                />
              </div>

              {refusalFormError && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                  {refusalFormError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setRefusalTargetApp(null);
                    setRefusalFormError(null);
                  }}
                  className="rounded-xl border border-zinc-800 bg-[#121216] px-4 py-2 text-xs font-semibold text-[#e4e4e7] hover:border-zinc-700 hover:text-white cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={updatingStatus}
                  className="rounded-xl bg-rose-700 hover:bg-rose-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {updatingStatus ? 'Enregistrement...' : 'Confirmer le refus'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: OFFERS / RECRUITMENT MANAGEMENT */}
      {activeTab === 'offers' && hasPerm('offers_manage') && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-white">
                Contrôle des candidatures et des postes
              </h2>
              <p className="text-xs text-[#a1a1aa]">
                {openOffersCount} poste{openOffersCount > 1 ? 's' : ''} ouvert
                {openOffersCount > 1 ? 's' : ''} sur {offers.length}. Fermez une candidature ou
                modifiez les horaires minimums requis en temps réel.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={togglingAllOffers || openOffersCount === offers.length}
                onClick={() => handleToggleAllOffers(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-45 transition-colors cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                Tout ouvrir
              </button>
              <button
                type="button"
                disabled={togglingAllOffers || openOffersCount === 0}
                onClick={() => handleToggleAllOffers(false)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-45 transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                Tout fermer
              </button>
            </div>
          </div>

          {/* List of Existing Recruitment Positions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {offers.map((offer) => {
              const draft = offerDrafts[offer.id] || {
                title: offer.title,
                department: offer.department,
                commitment: offer.commitment,
                slots: offer.slots,
              };
              const isBusy = savingOfferId === offer.id;

              return (
                <div
                  key={offer.id}
                  className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#1f1f26]">
                    <div className="space-y-1 min-w-0">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                          offer.is_open
                            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400'
                            : 'border-rose-500/35 bg-rose-500/10 text-rose-400'
                        }`}
                      >
                        {offer.is_open ? 'Recrutement ouvert' : 'Recrutement fermé'}
                      </span>
                      <h3 className="font-display text-lg font-bold text-white truncate">
                        {offer.title}
                      </h3>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleOfferOpen(offer)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                        offer.is_open
                          ? 'border border-rose-500/35 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                          : 'border border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                      }`}
                    >
                      {offer.is_open ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          Fermer candidature
                        </>
                      ) : (
                        <>
                          <Unlock className="w-3.5 h-3.5" />
                          Ouvrir candidature
                        </>
                      )}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[#a1a1aa]">
                        Nom du poste
                      </label>
                      <input
                        type="text"
                        value={draft.title}
                        onChange={(e) => handleOfferDraftChange(offer.id, 'title', e.target.value)}
                        className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[#a1a1aa]">
                        Pôle / Département
                      </label>
                      <input
                        type="text"
                        value={draft.department}
                        onChange={(e) =>
                          handleOfferDraftChange(offer.id, 'department', e.target.value)
                        }
                        className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[#a1a1aa]">
                        Disponibilités (optionnel)
                      </label>
                      <input
                        type="text"
                        value={draft.commitment}
                        onChange={(e) =>
                          handleOfferDraftChange(offer.id, 'commitment', e.target.value)
                        }
                        placeholder="Optionnel (ex : Flexible)"
                        className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[#a1a1aa]">
                        Places disponibles
                      </label>
                      <input
                        type="text"
                        value={draft.slots}
                        onChange={(e) => handleOfferDraftChange(offer.id, 'slots', e.target.value)}
                        placeholder="2 postes ouverts"
                        className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="pt-2 flex items-center justify-between gap-3">
                    {confirmDeleteOfferId === offer.id ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-rose-300">Supprimer ce poste ?</span>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDeleteOffer(offer.id)}
                          className="rounded-lg bg-rose-700 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                        >
                          Oui
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteOfferId(null)}
                          className="rounded-lg border border-zinc-800 bg-[#121216] px-2.5 py-1 text-xs text-[#e4e4e7] cursor-pointer"
                        >
                          Non
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteOfferId(offer.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Supprimer
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleSaveOffer(offer.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-3.5 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {isBusy ? 'Enregistrement...' : 'Enregistrer'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Create New Position Card */}
          <form
            onSubmit={handleCreateOffer}
            className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center gap-2 pb-3 border-b border-[#1f1f26]">
              <Plus className="w-4 h-4 text-[#d97706]" />
              <h3 className="font-display text-base font-bold text-white">
                Ajouter un nouveau poste de recrutement
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[#a1a1aa]">
                  Nom du poste *
                </label>
                <input
                  type="text"
                  required
                  value={newOfferTitle}
                  onChange={(e) => setNewOfferTitle(e.target.value)}
                  placeholder="Ex : Modérateur"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[#a1a1aa]">
                  Pôle / Département *
                </label>
                <input
                  type="text"
                  required
                  value={newOfferDepartment}
                  onChange={(e) => setNewOfferDepartment(e.target.value)}
                  placeholder="Ex : Modération"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[#a1a1aa]">
                  Disponibilités (optionnel)
                </label>
                <input
                  type="text"
                  value={newOfferCommitment}
                  onChange={(e) => setNewOfferCommitment(e.target.value)}
                  placeholder="Optionnel (ex : Flexible)"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[#a1a1aa]">
                  Places disponibles *
                </label>
                <input
                  type="text"
                  required
                  value={newOfferSlots}
                  onChange={(e) => setNewOfferSlots(e.target.value)}
                  placeholder="2 postes ouverts"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={creatingOffer}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {creatingOffer ? 'Ajout en cours...' : 'Ajouter le poste'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 3: SUPPORT TICKETS */}
      {activeTab === 'tickets' && hasPerm('tickets_view') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Ticket List */}
          <div className="lg:col-span-5 space-y-4">
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#1f1f26] bg-[#0c0c0f] p-1 w-fit">
                {(
                  ['Tous', 'Ouvert', 'En cours', 'Répondu', 'Fermé'] as const
                ).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setTicketFilter(status)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      ticketFilter === status
                        ? 'bg-amber-600 text-[#050507]'
                        : 'text-[#a1a1aa] hover:text-white'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={ticketSearch}
                  onChange={(e) => setTicketSearch(e.target.value)}
                  placeholder="Rechercher par #ID, pseudo, sujet..."
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] pl-8 pr-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:border-amber-600 focus:outline-none"
                />
              </div>
            </div>

            {filteredTickets.length === 0 ? (
              <div className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] p-8 text-center text-sm text-[#a1a1aa]">
                Aucun ticket pour ce filtre.
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-[#1f1f26] bg-[#0c0c0f] divide-y divide-[#1f1f26]">
                {filteredTickets.map((ticket) => {
                  const isSelected = selectedTicket?.id === ticket.id;
                  return (
                    <div
                      key={ticket.id}
                      onClick={() => handleSelectTicket(ticket)}
                      className={`p-4 cursor-pointer transition-colors space-y-1.5 ${
                        isSelected ? 'bg-amber-600/10' : 'hover:bg-white/[0.02]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#d97706] truncate">
                          <span className="font-mono tabular-nums mr-1.5">#{ticket.id}</span>
                          {ticket.category}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {ticket.rating !== null && ticket.rating !== undefined && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300 tabular-nums">
                              <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                              {ticket.rating}/5
                            </span>
                          )}
                          <TicketStatusBadge status={ticket.status} />
                        </div>
                      </div>
                      <h3 className="text-sm font-semibold text-white truncate">
                        {ticket.subject}
                      </h3>
                      <div className="flex items-center justify-between text-xs text-[#a1a1aa]">
                        <span className="truncate">
                          {ticket.pseudo} · {ticket.messages_count ?? 1} msg
                          {ticket.handled_by_admin_name ? ` · ${ticket.handled_by_admin_name}` : ''}
                        </span>
                        <span className="tabular-nums shrink-0 ml-2">
                          {formatDate(ticket.updated_at)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Ticket Thread & Admin Reply */}
          <div className="lg:col-span-7">
            {loadingTicketDetail && !selectedTicket ? (
              <div className="h-72 rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] animate-pulse" />
            ) : selectedTicket ? (
              <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#1f1f26]">
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs font-medium text-[#d97706]">
                      Ticket #{selectedTicket.id} · {selectedTicket.category}
                    </p>
                    <h2 className="font-display text-xl font-bold text-white break-words">
                      {selectedTicket.subject}
                    </h2>
                    <p className="text-xs text-[#a1a1aa]">
                      Joueur : <span className="text-white">{selectedTicket.pseudo}</span> (
                      {selectedTicket.email})
                      {selectedTicket.handled_by_admin_name && (
                        <>
                          {' '}
                          · Pris en charge par{' '}
                          <span className="text-amber-300 font-medium">
                            {selectedTicket.handled_by_admin_name}
                          </span>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <TicketStatusBadge status={selectedTicket.status} />
                  </div>
                </div>

                {/* Quick Status Switcher (Gated by tickets_reply / tickets_close) */}
                {(hasPerm('tickets_reply') || hasPerm('tickets_close')) && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5">
                    <span className="text-xs font-medium text-[#a1a1aa]">Statut du ticket :</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(['Ouvert', 'En cours', 'Répondu'] as TicketStatus[]).map((statusOpt) => {
                        const needsClosePerm = selectedTicket.status === 'Fermé';
                        const statusAllowed = needsClosePerm
                          ? hasPerm('tickets_close')
                          : hasPerm('tickets_reply') || hasPerm('tickets_close');
                        return (
                          <button
                            key={statusOpt}
                            type="button"
                            disabled={updatingTicketStatus || !statusAllowed}
                            title={
                              !statusAllowed
                                ? `Permission « Fermer / rouvrir un ticket » requise`
                                : undefined
                            }
                            onClick={() => handleChangeTicketStatus(selectedTicket.id, statusOpt)}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold border transition-colors ${
                              !statusAllowed
                                ? 'border-[#1f1f26] bg-[#08080b] text-neutral-600 opacity-45 cursor-not-allowed'
                                : selectedTicket.status === statusOpt
                                  ? 'border-amber-700 bg-amber-600/15 text-[#d97706] cursor-pointer'
                                  : 'border-zinc-800 bg-[#121216] text-[#a1a1aa] hover:text-white cursor-pointer'
                            }`}
                          >
                            {statusOpt}
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        disabled={updatingTicketStatus || !hasPerm('tickets_close')}
                        title={
                          !hasPerm('tickets_close')
                            ? `Permission « Fermer / rouvrir un ticket » requise`
                            : undefined
                        }
                        onClick={() => handleChangeTicketStatus(selectedTicket.id, 'Fermé')}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold border transition-colors ${
                          !hasPerm('tickets_close')
                            ? 'border-[#1f1f26] bg-[#08080b] text-neutral-600 opacity-45 cursor-not-allowed'
                            : selectedTicket.status === 'Fermé'
                              ? 'border-amber-700 bg-amber-600/15 text-[#d97706] cursor-pointer'
                              : 'border-zinc-800 bg-[#121216] text-[#a1a1aa] hover:text-white cursor-pointer'
                        }`}
                      >
                        Fermé
                      </button>
                    </div>
                  </div>
                )}

                {selectedTicket.rating !== null && selectedTicket.rating !== undefined ? (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-200">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        Avis joueur sur {selectedTicket.rated_staff_name || selectedTicket.handled_by_admin_name || 'le staff'} :{' '}
                        <span className="text-white tabular-nums">{selectedTicket.rating}/5</span>
                      </div>
                      {selectedTicket.rated_at && (
                        <span className="text-[11px] text-emerald-300/80 tabular-nums">
                          {formatDate(selectedTicket.rated_at)}
                        </span>
                      )}
                    </div>
                    {selectedTicket.rating_comment && (
                      <p className="text-xs text-neutral-200 whitespace-pre-line">
                        « {selectedTicket.rating_comment} »
                      </p>
                    )}
                  </div>
                ) : (
                  selectedTicket.status === 'Fermé' &&
                  (selectedTicket.handled_by_admin_id || selectedTicket.handled_by_admin_name) && (
                    <div className="rounded-xl border border-[#1f1f26] bg-[#050507] px-4 py-2.5 text-xs text-[#a1a1aa]">
                      {selectedTicket.rating_dismissed ||
                      (selectedTicket.rating_expires_at &&
                        Date.parse(
                          selectedTicket.rating_expires_at.replace(' ', 'T') +
                            (selectedTicket.rating_expires_at.includes('T') ? '' : 'Z')
                        ) <= Date.now())
                        ? 'Aucune note attribuée par le joueur (ignorée ou délai de 8h expiré, sans impact sur la moyenne staff).'
                        : 'Évaluation facultative en attente (fenêtre de 8h pour le joueur, sans impact s’il ne note pas).'}
                    </div>
                  )
                )}

                {/* Conversation Thread */}
                <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                  {(selectedTicket.messages ?? []).map((msg) => {
                    const isSystem =
                      msg.sender_role === 'admin' &&
                      msg.sender_name.startsWith('Système automatique');
                    const isAdmin = msg.sender_role === 'admin' && !isSystem;
                    if (isSystem) {
                      return (
                        <div
                          key={msg.id}
                          className="rounded-xl border border-zinc-800/80 bg-[#07070a] px-4 py-2.5 space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-400/90">
                              <Clock className="w-3 h-3" />
                              Système Nocturna
                            </span>
                            <span className="text-neutral-500 tabular-nums">
                              {formatDate(msg.created_at)}
                            </span>
                          </div>
                          <p className="text-xs text-[#a1a1aa] whitespace-pre-line leading-relaxed break-words">
                            {msg.message}
                          </p>
                        </div>
                      );
                    }
                    return (
                      <div
                        key={msg.id}
                        className={`rounded-xl border p-4 space-y-1.5 ${
                          isAdmin
                            ? 'border-amber-700/40 bg-amber-600/5'
                            : 'border-[#1f1f26] bg-[#050507]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold ${
                              isAdmin ? 'text-[#d97706]' : 'text-white'
                            }`}
                          >
                            {isAdmin && <Shield className="w-3.5 h-3.5" />}
                            {msg.sender_name}
                            {isAdmin && (
                              <span className="rounded bg-amber-600/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#d97706]">
                                Staff
                              </span>
                            )}
                          </span>
                          <span className="text-[11px] text-neutral-500 tabular-nums">
                            {formatDate(msg.created_at)}
                          </span>
                        </div>
                        <p className="text-sm text-neutral-200 whitespace-pre-line leading-relaxed break-words">
                          {msg.message}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* Admin Reply Form & Delete Button (Gated by permissions) */}
                {(hasPerm('tickets_reply') || hasPerm('tickets_delete')) && (
                  <div className="pt-4 border-t border-[#1f1f26] space-y-3">
                    {hasPerm('tickets_reply') && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label
                            htmlFor="admin-ticket-reply-input"
                            className="flex items-center gap-2 text-xs font-semibold text-white"
                          >
                            <MessageSquare className="w-3.5 h-3.5 text-[#d97706]" />
                            Répondre dans le ticket (visible dans l’Espace Membre)
                          </label>
                          <button
                            type="button"
                            onClick={() => setShowMacroManager((prev) => !prev)}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                              showMacroManager
                                ? 'border-amber-700 bg-amber-600/15 text-[#d97706]'
                                : 'border-zinc-800 bg-[#121216] text-[#a1a1aa] hover:text-white'
                            }`}
                          >
                            <Zap className="w-3 h-3" />
                            {showMacroManager ? 'Masquer gestion modèles' : 'Gérer les modèles'}
                          </button>
                        </div>

                        {ticketMacros.length > 0 && (
                          <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#a1a1aa]">
                                <Zap className="w-3 h-3 text-[#d97706]" />
                                Modèles rapides (cliquez pour insérer) :
                              </span>
                              <span className="text-[10px] text-neutral-500">
                                Variables : {'{pseudo}'} · {'{staff}'}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {ticketMacros.map((macro) => (
                                <button
                                  key={macro.id}
                                  type="button"
                                  onClick={() => handleApplyTicketMacro(macro)}
                                  title={macro.content}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#121216] hover:border-amber-700/60 hover:bg-amber-600/10 px-2.5 py-1 text-[11px] font-medium text-[#e4e4e7] hover:text-white transition-colors cursor-pointer"
                                >
                                  <span className="text-[10px] text-[#d97706] font-semibold">
                                    {macro.category}
                                  </span>
                                  <span>·</span>
                                  <span>{macro.title}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {showMacroManager && (
                          <div className="rounded-xl border border-amber-700/35 bg-[#050507] p-4 space-y-4">
                            <p className="text-xs font-semibold text-white">
                              Configurer les modèles rapides ({ticketMacros.length})
                            </p>

                            <form onSubmit={handleCreateMacro} className="space-y-2.5 rounded-xl border border-[#1f1f26] bg-[#0c0c0f] p-3">
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <input
                                  type="text"
                                  required
                                  minLength={2}
                                  maxLength={80}
                                  value={newMacroTitle}
                                  onChange={(e) => setNewMacroTitle(e.target.value)}
                                  placeholder="Titre du modèle (ex : Preuve vidéo)"
                                  className="sm:col-span-2 rounded-lg border border-[#1f1f26] bg-[#050507] px-3 py-1.5 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                                />
                                <input
                                  type="text"
                                  maxLength={40}
                                  value={newMacroCategory}
                                  onChange={(e) => setNewMacroCategory(e.target.value)}
                                  placeholder="Catégorie"
                                  className="rounded-lg border border-[#1f1f26] bg-[#050507] px-3 py-1.5 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                                />
                              </div>
                              <textarea
                                rows={2}
                                required
                                minLength={5}
                                maxLength={4000}
                                value={newMacroContent}
                                onChange={(e) => setNewMacroContent(e.target.value)}
                                placeholder="Texte du modèle... Astuce : utilisez {pseudo} (joueur) et {staff} (votre pseudo)."
                                className="w-full rounded-lg border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                              />
                              <div className="flex justify-end">
                                <button
                                  type="submit"
                                  disabled={savingMacroId === 'new'}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-3 py-1.5 text-[11px] font-semibold text-[#050507] disabled:opacity-50 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                  {savingMacroId === 'new' ? 'Ajout...' : 'Ajouter le modèle'}
                                </button>
                              </div>
                            </form>

                            {ticketMacros.length > 0 && (
                              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                                {ticketMacros.map((macro) => {
                                  const draft = macroDrafts[macro.id] || {
                                    title: macro.title,
                                    category: macro.category,
                                    content: macro.content,
                                  };
                                  const isBusy = savingMacroId === macro.id;
                                  return (
                                    <div
                                      key={macro.id}
                                      className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] p-3 space-y-2"
                                    >
                                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                        <input
                                          type="text"
                                          value={draft.title}
                                          onChange={(e) =>
                                            setMacroDrafts((prev) => ({
                                              ...prev,
                                              [macro.id]: { ...draft, title: e.target.value },
                                            }))
                                          }
                                          className="sm:col-span-2 rounded-lg border border-[#1f1f26] bg-[#050507] px-2.5 py-1.5 text-xs text-white focus:border-amber-600 focus:outline-none"
                                        />
                                        <input
                                          type="text"
                                          value={draft.category}
                                          onChange={(e) =>
                                            setMacroDrafts((prev) => ({
                                              ...prev,
                                              [macro.id]: { ...draft, category: e.target.value },
                                            }))
                                          }
                                          className="rounded-lg border border-[#1f1f26] bg-[#050507] px-2.5 py-1.5 text-xs text-white focus:border-amber-600 focus:outline-none"
                                        />
                                      </div>
                                      <textarea
                                        rows={2}
                                        value={draft.content}
                                        onChange={(e) =>
                                          setMacroDrafts((prev) => ({
                                            ...prev,
                                            [macro.id]: { ...draft, content: e.target.value },
                                          }))
                                        }
                                        className="w-full rounded-lg border border-[#1f1f26] bg-[#050507] px-2.5 py-1.5 text-xs text-white focus:border-amber-600 focus:outline-none"
                                      />
                                      <div className="flex items-center justify-end gap-2">
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => handleDeleteMacro(macro.id)}
                                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 cursor-pointer"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                          Supprimer
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => handleSaveMacro(macro.id)}
                                          className="inline-flex items-center gap-1 rounded-lg border border-amber-700/50 bg-amber-600/15 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-600/25 disabled:opacity-50 cursor-pointer"
                                        >
                                          <Save className="w-3 h-3" />
                                          Enregistrer
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}

                        <textarea
                          id="admin-ticket-reply-input"
                          rows={4}
                          maxLength={5000}
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder={`Rédigez votre réponse pour ${selectedTicket.pseudo}...`}
                          className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      {hasPerm('tickets_delete') ? (
                        confirmDeleteTicketId === selectedTicket.id ? (
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-rose-300">Supprimer ?</span>
                            <button
                              type="button"
                              onClick={() => handleDeleteTicket(selectedTicket.id)}
                              className="rounded-xl bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                            >
                              Oui
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTicketId(null)}
                              className="rounded-xl border border-zinc-800 bg-[#121216] px-2.5 py-1.5 text-xs text-[#e4e4e7] cursor-pointer"
                            >
                              Non
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTicketId(selectedTicket.id)}
                            className="inline-flex items-center gap-1 text-xs text-rose-400 hover:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Supprimer
                          </button>
                        )
                      ) : (
                        <span />
                      )}

                      {hasPerm('tickets_reply') && (
                        <div className="flex flex-wrap items-center gap-2">
                          {hasPerm('tickets_close') && (
                            <button
                              type="button"
                              disabled={sendingReply || replyText.trim().length < 2}
                              onClick={() => handleSendTicketReply(true)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] px-3.5 py-2 text-xs font-semibold text-[#e4e4e7] hover:border-zinc-700 hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
                            >
                              <Lock className="w-3.5 h-3.5" />
                              Répondre &amp; fermer
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={sendingReply || replyText.trim().length < 2}
                            onClick={() => handleSendTicketReply(false)}
                            className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors duration-200 cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            {sendingReply ? 'Envoi...' : 'Envoyer la réponse'}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-8 text-center text-sm text-[#a1a1aa]">
                Sélectionnez un ticket dans la liste pour lire la discussion, répondre au joueur ou
                changer son statut.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: ROLES, STAFF PERMISSIONS & SALON PERMISSIONS */}
      {activeTab === 'roles' && hasRolesTabAccess && (
        <div className="space-y-6">
          {/* Compact Sub-navigation Header */}
          <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#d97706]">
                <Crown className="w-4 h-4" />
                Administration — Groupes, Staff &amp; Salons
              </div>
              <h2 className="font-display text-lg font-bold text-white">
                {rolesSubTab === 'roles'
                  ? 'Configurer les groupes (rôles) et leurs permissions'
                  : rolesSubTab === 'staff'
                  ? 'Gérer les membres staff et leur groupe'
                  : 'Permissions d’accès et d’écriture par salon'}
              </h2>
              <p className="text-xs text-[#a1a1aa]">
                {rolesSubTab === 'roles'
                  ? 'Chaque rôle est un groupe (comme sur un forum) : cliquez sur un groupe pour définir ses permissions et voir ses membres.'
                  : rolesSubTab === 'staff'
                  ? 'Chaque membre créé est associé à son groupe et apparaît automatiquement dans son groupe sur la page Équipe.'
                  : 'Définissez pour chaque salon et chaque rôle s’il peut voir le salon (ou être invisible) et y écrire / réagir (ou rester en lecture seule).'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {hasPerm('roles_manage') && (
                <>
                  <button
                    type="button"
                    onClick={() => setRolesSubTab('roles')}
                    className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      rolesSubTab === 'roles'
                        ? 'bg-amber-600 text-[#050507]'
                        : 'border border-[#1f1f26] bg-[#050507] text-[#a1a1aa] hover:text-white'
                    }`}
                  >
                    <Shield className="w-3.5 h-3.5" />
                    Groupes ({roles.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRolesSubTab('staff')}
                    className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      rolesSubTab === 'staff'
                        ? 'bg-amber-600 text-[#050507]'
                        : 'border border-[#1f1f26] bg-[#050507] text-[#a1a1aa] hover:text-white'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    Membres Staff ({staffAccounts.length})
                  </button>
                </>
              )}
              {hasChannelPermsAccess && (
                <button
                  type="button"
                  onClick={() => setRolesSubTab('channels')}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    rolesSubTab === 'channels'
                      ? 'bg-amber-600 text-[#050507]'
                      : 'border border-[#1f1f26] bg-[#050507] text-[#a1a1aa] hover:text-white'
                  }`}
                >
                  <Hash className="w-3.5 h-3.5" />
                  Permissions des salons ({channelPermChannels.length})
                </button>
              )}
            </div>
          </div>

          {rolesSubTab === 'roles' && hasPerm('roles_manage') && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Clickable Role List */}
              <div className="lg:col-span-4 space-y-3">
                <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#1f1f26]">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#a1a1aa]">
                      Liste des groupes
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowCreateRolePanel((prev) => !prev);
                        setSelectedRoleId(null);
                        setConfirmDeleteRoleId(null);
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                        showCreateRolePanel
                          ? 'border border-[#1f1f26] bg-[#121216] text-white'
                          : 'bg-amber-600 hover:bg-amber-700 text-[#050507]'
                      }`}
                    >
                      {showCreateRolePanel ? (
                        <>
                          <X className="w-3.5 h-3.5" />
                          Fermer
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          Nouveau rôle
                        </>
                      )}
                    </button>
                  </div>

                  <div className="space-y-2">
                    {roles.map((role) => {
                      const isSelected = !showCreateRolePanel && selectedRoleId === role.id;
                      const enabledCount = role.is_founder
                        ? Object.keys(EMPTY_PERMISSIONS).length
                        : Object.values(role.permissions).filter(Boolean).length;
                      const totalPerms = Object.keys(EMPTY_PERMISSIONS).length;
                      const membersCount = staffAccounts.filter((s) => s.role_id === role.id).length;

                      return (
                        <button
                          key={role.id}
                          type="button"
                          onClick={() => {
                            setShowCreateRolePanel(false);
                            setConfirmDeleteRoleId(null);
                            setSelectedRoleId((prev) => (prev === role.id ? null : role.id));
                          }}
                          className={`w-full text-left rounded-xl border p-3.5 transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                            isSelected
                              ? 'border-amber-600/70 bg-amber-600/10'
                              : 'border-[#1f1f26] bg-[#050507] hover:border-zinc-700'
                          }`}
                        >
                          <div className="min-w-0 space-y-1.5">
                            <div className="flex items-center gap-2">
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold ${getRoleBadgeClasses(
                                  role.color
                                )}`}
                              >
                                {role.is_founder && <Crown className="w-3 h-3" />}
                                <StyledRoleText text={role.name} html={role.name_html} />
                              </span>
                            </div>
                            <div className="flex items-center gap-3 text-[11px] text-[#a1a1aa]">
                              {role.id === 'membre' ? (
                                <>
                                  <span>Joueurs (auto)</span>
                                  <span>•</span>
                                  <span>
                                    {role.users_count ?? 0} joueur{(role.users_count ?? 0) > 1 ? 's' : ''}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span>
                                    {enabledCount} / {totalPerms} permissions
                                  </span>
                                  <span>•</span>
                                  <span>
                                    {membersCount} membre{membersCount > 1 ? 's' : ''}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                          <ChevronRight
                            className={`w-4 h-4 shrink-0 transition-transform ${
                              isSelected ? 'text-[#d97706] rotate-90' : 'text-neutral-500'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right Column: Only Selected Role Configuration OR Create Role Form */}
              <div className="lg:col-span-8">
                {showCreateRolePanel ? (
                  <form
                    onSubmit={handleCreateRole}
                    className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 sm:p-6 space-y-5"
                  >
                    <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#1f1f26]">
                      <div className="flex items-center gap-2">
                        <Plus className="w-4 h-4 text-[#d97706]" />
                        <h3 className="font-display text-base font-bold text-white">
                          Créer un nouveau rôle personnalisé
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowCreateRolePanel(false)}
                        className="rounded-lg border border-[#1f1f26] bg-[#050507] p-1.5 text-[#a1a1aa] hover:text-white cursor-pointer"
                        aria-label="Fermer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="space-y-1 sm:col-span-2 max-w-md">
                        <label className="block text-[11px] font-medium text-[#a1a1aa]">
                          Nom du rôle *
                        </label>
                        <input
                          type="text"
                          required
                          value={newRoleName}
                          onChange={(e) => setNewRoleName(e.target.value)}
                          placeholder="Ex : Responsable Tickets"
                          className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                        />
                      </div>
                    </div>

                    <RoleHtmlStyleEditor
                      value={newRoleNameHtml}
                      onChange={setNewRoleNameHtml}
                      rolePreviewName={newRoleName.trim() || 'Nouveau rôle'}
                      roleColor={newRoleColor}
                      memberPreviewName="Ruben"
                    />

                    <div className="space-y-4">
                      {PERMISSION_GROUPS.map((group) => (
                        <div key={group.title} className="space-y-1.5">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#d97706]">
                            {group.title}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {group.items.map((item) => {
                              const checked = Boolean(newRolePerms[item.key]);
                              return (
                                <label
                                  key={item.key}
                                  className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs cursor-pointer transition-colors ${
                                    checked
                                      ? 'border-amber-700/50 bg-amber-600/5 text-white'
                                      : 'border-[#1f1f26] bg-[#050507] text-[#a1a1aa] hover:text-white'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      setNewRolePerms((prev) => ({
                                        ...prev,
                                        [item.key]: !prev[item.key],
                                      }))
                                    }
                                    className="mt-0.5 accent-amber-600 cursor-pointer"
                                  />
                                  <div className="min-w-0">
                                    <span className="font-semibold block">{item.label}</span>
                                    <span className="text-[11px] text-neutral-500 block">
                                      {item.hint}
                                    </span>
                                  </div>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-[#1f1f26]">
                      <button
                        type="button"
                        onClick={() => setShowCreateRolePanel(false)}
                        className="rounded-xl border border-[#1f1f26] bg-[#050507] px-4 py-2 text-xs font-medium text-[#a1a1aa] hover:text-white cursor-pointer"
                      >
                        Annuler
                      </button>
                      <button
                        type="submit"
                        disabled={creatingRole}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {creatingRole ? 'Création...' : 'Créer le rôle'}
                      </button>
                    </div>
                  </form>
                ) : (() => {
                  const selectedRole = roles.find((r) => r.id === selectedRoleId);
                  if (!selectedRole) {
                    return (
                      <div className="rounded-2xl border border-dashed border-[#1f1f26] bg-[#0c0c0f] p-10 text-center space-y-2.5">
                        <Shield className="w-7 h-7 text-[#d97706] mx-auto opacity-80" />
                        <h3 className="font-display text-base font-semibold text-white">
                          Aucun rôle sélectionné
                        </h3>
                        <p className="text-xs text-[#a1a1aa] max-w-md mx-auto">
                          Cliquez sur un rôle à gauche (Fondateur, Administrateur, Modérateur,
                          Helper…) pour afficher et configurer ses autorisations, ou créez un
                          nouveau rôle.
                        </p>
                      </div>
                    );
                  }

                  const draft = roleDrafts[selectedRole.id] || {
                    name: selectedRole.name,
                    color: selectedRole.color,
                    name_html: selectedRole.name_html || '',
                    permissions: selectedRole.permissions,
                  };
                  const isBusy = savingRoleId === selectedRole.id;

                  return (
                    <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 sm:p-6 space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#1f1f26]">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 text-xs font-semibold shrink-0 ${getRoleBadgeClasses(
                              draft.color
                            )}`}
                          >
                            {selectedRole.is_founder && <Crown className="w-3 h-3" />}
                            {selectedRole.is_founder ? 'Fondateur' : 'Configuration'}
                          </span>
                          <h3 className="font-display text-base font-bold text-white">
                            <StyledRoleText
                              text={draft.name || selectedRole.name}
                              html={draft.name_html}
                            />
                          </h3>
                        </div>

                        <div className="flex items-center gap-2">
                          {!selectedRole.is_founder && !selectedRole.is_system && (
                            confirmDeleteRoleId === selectedRole.id ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteRole(selectedRole.id)}
                                  className="rounded-lg bg-rose-700 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                                >
                                  Confirmer
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteRoleId(null)}
                                  className="rounded-lg border border-zinc-800 bg-[#121216] px-2.5 py-1 text-xs text-[#e4e4e7] cursor-pointer"
                                >
                                  Annuler
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteRoleId(selectedRole.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Supprimer
                              </button>
                            )
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedRoleId(null)}
                            className="rounded-lg border border-[#1f1f26] bg-[#050507] p-1.5 text-[#a1a1aa] hover:text-white cursor-pointer"
                            aria-label="Fermer la configuration"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {selectedRole.id !== 'membre' && (
                      <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#a1a1aa]">
                            Membres dans ce groupe ({staffAccounts.filter((m) => m.role_id === selectedRole.id).length})
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setRolesSubTab('staff');
                              setNewStaffRoleId(selectedRole.id);
                              setShowCreateStaffForm(true);
                            }}
                            className="text-[11px] font-semibold text-[#d97706] hover:underline cursor-pointer"
                          >
                            + Ajouter un membre
                          </button>
                        </div>
                        {(() => {
                          const groupMembers = staffAccounts.filter(
                            (m) => m.role_id === selectedRole.id
                          );
                          if (groupMembers.length === 0) {
                            return (
                              <p className="text-xs text-neutral-500">
                                Aucun membre associé à ce groupe pour le moment.
                              </p>
                            );
                          }
                          return (
                            <div className="flex flex-wrap gap-2">
                              {groupMembers.map((m) => (
                                <span
                                  key={m.id}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#1f1f26] bg-[#0c0c0f] px-2.5 py-1 text-xs text-white"
                                >
                                  <span className="font-semibold text-white">
                                    <StyledRoleText text={m.name} html={draft.name_html} />
                                  </span>
                                </span>
                              ))}
                            </div>
                          );
                        })()}
                      </div>
                      )}

                      {selectedRole.is_founder ? (
                        <div className="space-y-4">
                          <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-4 text-xs text-[#a1a1aa] leading-relaxed">
                            Le groupe <strong className="text-white">Fondateur</strong> dispose automatiquement de toutes les
                            permissions sur le serveur (tickets, candidatures, gestion des postes,
                            page Équipe, groupes et membres staff) et ne peut pas être restreint.
                          </div>
                          <RoleHtmlStyleEditor
                            value={draft.name_html}
                            onChange={(next) => handleRoleDraftHtmlChange(selectedRole.id, next)}
                            rolePreviewName={draft.name || selectedRole.name}
                            roleColor={draft.color}
                            memberPreviewName={
                              staffAccounts.find((m) => m.role_id === selectedRole.id)?.name ||
                              'Ruben'
                            }
                          />
                          <div className="pt-3 border-t border-[#1f1f26] flex justify-end">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSaveRole(selectedRole.id)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
                            >
                              <Save className="w-3.5 h-3.5" />
                              {isBusy ? 'Sauvegarde...' : 'Enregistrer les modifications'}
                            </button>
                          </div>
                        </div>
                      ) : selectedRole.id === 'membre' ? (
                        <div className="space-y-4">
                          <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-4 text-xs text-[#a1a1aa] leading-relaxed">
                            Le groupe <strong className="text-white">Membre</strong> est attribué
                            automatiquement à tous les joueurs non-staff lors de la création de leur
                            compte ({selectedRole.users_count ?? 0} joueur
                            {(selectedRole.users_count ?? 0) > 1 ? 's' : ''} enregistré
                            {(selectedRole.users_count ?? 0) > 1 ? 's' : ''}). Il ne donne aucun
                            accès au panneau administrateur.
                          </div>
                          <RoleHtmlStyleEditor
                            value={draft.name_html}
                            onChange={(next) => handleRoleDraftHtmlChange(selectedRole.id, next)}
                            rolePreviewName={draft.name || selectedRole.name}
                            roleColor={draft.color}
                            memberPreviewName="MembreNocturna"
                          />
                          <div className="pt-3 border-t border-[#1f1f26] flex justify-end">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSaveRole(selectedRole.id)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
                            >
                              <Save className="w-3.5 h-3.5" />
                              {isBusy ? 'Sauvegarde...' : 'Enregistrer les modifications'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="max-w-md text-xs">
                            <div className="space-y-1">
                              <label className="block text-[11px] font-medium text-[#a1a1aa]">
                                Nom du groupe
                              </label>
                              <input
                                type="text"
                                value={draft.name}
                                onChange={(e) =>
                                  handleRoleDraftNameChange(selectedRole.id, e.target.value)
                                }
                                className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs font-semibold text-white focus:border-amber-600 focus:outline-none"
                              />
                            </div>
                          </div>

                          <RoleHtmlStyleEditor
                            value={draft.name_html}
                            onChange={(next) => handleRoleDraftHtmlChange(selectedRole.id, next)}
                            rolePreviewName={draft.name || selectedRole.name}
                            roleColor={draft.color}
                            memberPreviewName={
                              staffAccounts.find((m) => m.role_id === selectedRole.id)?.name ||
                              'SorenMercer'
                            }
                          />

                          <div className="space-y-4">
                            {PERMISSION_GROUPS.map((group) => (
                              <div key={group.title} className="space-y-2">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#d97706]">
                                  {group.title}
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {group.items.map((item) => {
                                    const checked = Boolean(draft.permissions[item.key]);
                                    return (
                                      <label
                                        key={item.key}
                                        className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs cursor-pointer transition-colors ${
                                          checked
                                            ? 'border-amber-700/50 bg-amber-600/5 text-white'
                                            : 'border-[#1f1f26] bg-[#050507] text-[#a1a1aa] hover:text-white'
                                        }`}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          onChange={() =>
                                            handleToggleRoleDraftPerm(selectedRole.id, item.key)
                                          }
                                          className="mt-0.5 accent-amber-600 cursor-pointer"
                                        />
                                        <div className="min-w-0">
                                          <span className="font-semibold block">{item.label}</span>
                                          <span className="text-[11px] text-neutral-500 block">
                                            {item.hint}
                                          </span>
                                        </div>
                                      </label>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>

                          <div className="pt-3 border-t border-[#1f1f26] flex justify-end">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSaveRole(selectedRole.id)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
                            >
                              <Save className="w-3.5 h-3.5" />
                              {isBusy ? 'Sauvegarde...' : 'Enregistrer les permissions'}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {rolesSubTab === 'staff' && hasPerm('roles_manage') && (
            <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#1f1f26]">
                <div className="space-y-1">
                  <h3 className="font-display text-base font-bold text-white">
                    Membres staff enregistrés ({staffAccounts.length})
                  </h3>
                  <p className="text-xs text-[#a1a1aa]">
                    Créez les accès du staff et assignez leur rôle. Les cartes publiques se gèrent dans l’onglet dédié Équipe.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateStaffForm((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    showCreateStaffForm
                      ? 'border border-[#1f1f26] bg-[#050507] text-white'
                      : 'bg-amber-600 hover:bg-amber-700 text-[#050507]'
                  }`}
                >
                  {showCreateStaffForm ? (
                    <>
                      <X className="w-3.5 h-3.5" />
                      Fermer le formulaire
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-3.5 h-3.5" />
                      Ajouter un membre staff
                    </>
                  )}
                </button>
              </div>

              {showCreateStaffForm && (
                <form
                  onSubmit={handleCreateStaffAccount}
                  className="rounded-xl border border-amber-700/35 bg-[#050507] p-4 space-y-3"
                >
                  <p className="text-xs font-semibold text-white">Nouveau membre staff</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <input
                      type="text"
                      required
                      value={newStaffName}
                      onChange={(e) => setNewStaffName(e.target.value)}
                      placeholder="Nom staff (ex : Alex)"
                      className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                    />
                    <input
                      type="email"
                      required
                      value={newStaffEmail}
                      onChange={(e) => setNewStaffEmail(e.target.value)}
                      placeholder="E-mail (ex : helper@nocturna-rp.fr)"
                      className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newStaffPassword}
                      onChange={(e) => setNewStaffPassword(e.target.value)}
                      placeholder="Mot de passe (min 6 car.)"
                      className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                    />
                    <select
                      value={newStaffRoleId}
                      onChange={(e) => setNewStaffRoleId(e.target.value)}
                      className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                    >
                      {roles.filter((r) => r.id !== 'membre').map((r) => (
                        <option key={r.id} value={r.id}>
                          Rôle : {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowCreateStaffForm(false)}
                      className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3.5 py-2 text-xs text-[#a1a1aa] hover:text-white cursor-pointer"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      disabled={creatingStaff}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      {creatingStaff ? 'Création...' : 'Créer le membre staff'}
                    </button>
                  </div>
                </form>
              )}

              {/* Master-Detail Click-to-Configure Staff List */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left: Clickable Staff List */}
                <div className="lg:col-span-5 divide-y divide-[#1f1f26] rounded-xl border border-[#1f1f26] bg-[#050507] overflow-hidden">
                  {staffAccounts.map((member) => {
                    const isSelf = member.id === admin.id;
                    const isSelected = selectedStaffId === member.id;
                    return (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => {
                          setSelectedStaffId(member.id);
                          setConfirmDeleteStaffId(null);
                        }}
                        className={`w-full text-left p-3.5 transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                          isSelected
                            ? 'bg-amber-600/10 border-l-2 border-l-[#d97706]'
                            : 'hover:bg-[#0c0c0f]'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold text-white">
                              <StyledRoleText text={member.name} html={member.role_name_html} />
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${getRoleBadgeClasses(
                                member.role_color
                              )}`}
                            >
                              {member.is_founder && <Crown className="w-2.5 h-2.5" />}
                              <StyledRoleText text={member.role_name} html={member.role_name_html} />
                            </span>
                            {isSelf && (
                              <span className="text-[10px] text-neutral-500">(Vous)</span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#a1a1aa] truncate">{member.email}</p>
                        </div>
                        <ChevronRight
                          className={`w-4 h-4 shrink-0 ${
                            isSelected ? 'text-[#d97706]' : 'text-neutral-600'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>

                {/* Right: Selected Staff Details & Actions */}
                <div className="lg:col-span-7">
                  {(() => {
                    const selectedStaff =
                      staffAccounts.find((m) => m.id === selectedStaffId) || null;
                    if (!selectedStaff) {
                      return (
                        <div className="rounded-xl border border-dashed border-[#1f1f26] bg-[#050507] p-8 text-center space-y-2">
                          <Users className="w-6 h-6 text-neutral-600 mx-auto" />
                          <p className="text-sm font-semibold text-white">
                            Sélectionnez un membre staff
                          </p>
                          <p className="text-xs text-[#a1a1aa]">
                            Cliquez sur un membre dans la liste à gauche pour consulter ses
                            informations, changer son e-mail, son mot de passe ou son rôle, ou
                            retirer son accès.
                          </p>
                        </div>
                      );
                    }

                    const isSelf = selectedStaff.id === admin.id;
                    const isUpdating = updatingStaffId === selectedStaff.id;
                    const sDraft = staffDrafts[selectedStaff.id] || {
                      name: selectedStaff.name,
                      email: selectedStaff.email,
                      role_id: selectedStaff.role_id,
                      password: '',
                    };

                    return (
                      <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-4 sm:p-5 space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#1f1f26]">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="font-display text-base font-bold text-white">
                                <StyledRoleText
                                  text={selectedStaff.name}
                                  html={selectedStaff.role_name_html}
                                />
                              </h4>
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getRoleBadgeClasses(
                                  selectedStaff.role_color
                                )}`}
                              >
                                {selectedStaff.is_founder && <Crown className="w-3 h-3" />}
                                <StyledRoleText
                                  text={selectedStaff.role_name}
                                  html={selectedStaff.role_name_html}
                                />
                              </span>
                              {isSelf && (
                                <span className="text-[11px] text-neutral-500">(Votre compte)</span>
                              )}
                            </div>
                            <p className="text-xs text-[#a1a1aa]">
                              Compte #{selectedStaff.id} · Créé le{' '}
                              {formatDate(selectedStaff.created_at)}
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            {!isSelf && (
                              confirmDeleteStaffId === selectedStaff.id ? (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isUpdating}
                                    onClick={() => handleDeleteStaffAccount(selectedStaff.id)}
                                    className="rounded-lg bg-rose-700 px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                                  >
                                    Confirmer retrait
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteStaffId(null)}
                                    className="rounded-lg border border-zinc-800 bg-[#121216] px-2.5 py-1.5 text-xs text-[#e4e4e7] cursor-pointer"
                                  >
                                    Annuler
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteStaffId(selectedStaff.id)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Enlever le staff
                                </button>
                              )
                            )}
                            <button
                              type="button"
                              onClick={() => setSelectedStaffId(null)}
                              className="rounded-lg border border-[#1f1f26] bg-[#0c0c0f] p-1.5 text-[#a1a1aa] hover:text-white cursor-pointer"
                              aria-label="Fermer la fiche staff"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <div className="space-y-1">
                            <label className="block text-[11px] font-medium text-[#a1a1aa]">
                              Nom affiché
                            </label>
                            <input
                              type="text"
                              value={sDraft.name}
                              onChange={(e) =>
                                setStaffDrafts((prev) => ({
                                  ...prev,
                                  [selectedStaff.id]: { ...sDraft, name: e.target.value },
                                }))
                              }
                              className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="block text-[11px] font-medium text-[#a1a1aa]">
                              Rôle / Accès
                            </label>
                            <select
                              value={sDraft.role_id}
                              disabled={isUpdating || (isSelf && selectedStaff.is_founder)}
                              onChange={(e) =>
                                setStaffDrafts((prev) => ({
                                  ...prev,
                                  [selectedStaff.id]: { ...sDraft, role_id: e.target.value },
                                }))
                              }
                              className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs font-medium text-white focus:border-amber-600 focus:outline-none disabled:opacity-50 cursor-pointer"
                            >
                              {roles.filter((r) => r.id !== 'membre').map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="space-y-1">
                            <label className="block text-[11px] font-medium text-[#a1a1aa]">
                              Adresse e-mail
                            </label>
                            <input
                              type="email"
                              value={sDraft.email}
                              onChange={(e) =>
                                setStaffDrafts((prev) => ({
                                  ...prev,
                                  [selectedStaff.id]: { ...sDraft, email: e.target.value },
                                }))
                              }
                              className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="block text-[11px] font-medium text-[#a1a1aa]">
                              Nouveau mot de passe (optionnel)
                            </label>
                            <input
                              type="password"
                              value={sDraft.password}
                              minLength={6}
                              placeholder="Laisser vide pour ne pas changer"
                              onChange={(e) =>
                                setStaffDrafts((prev) => ({
                                  ...prev,
                                  [selectedStaff.id]: { ...sDraft, password: e.target.value },
                                }))
                              }
                              className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="pt-3 border-t border-[#1f1f26] flex justify-end">
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => handleSaveStaffMember(selectedStaff.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>
                              {isUpdating ? 'Sauvegarde...' : 'Enregistrer les modifications'}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}

          {rolesSubTab === 'channels' && hasChannelPermsAccess && (
            <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#1f1f26]">
                <div className="space-y-1">
                  <h3 className="font-display text-base font-bold text-white">
                    Matrice des salons par rôle ({channelPermChannels.length} salons · {channelPermRoles.length} rôles)
                  </h3>
                  <p className="text-xs text-[#a1a1aa]">
                    Rendez un salon visible ou invisible selon le rôle, et autorisez ou bloquez l’écriture / les réactions.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingChannelPerms || channelPermChannels.length === 0}
                  onClick={handleSaveChannelPermissions}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingChannelPerms ? 'Enregistrement...' : 'Enregistrer les permissions'}
                </button>
              </div>

              {channelPermChannels.length === 0 ? (
                <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-8 text-center text-sm text-[#a1a1aa]">
                  Aucun salon chargé pour le moment.
                </div>
              ) : (
                <div className="space-y-4">
                  {channelPermChannels.map((ch) => (
                    <div
                      key={ch.id}
                      className="rounded-xl border border-[#1f1f26] bg-[#050507] overflow-hidden"
                    >
                      <div className="px-4 py-3 border-b border-[#1f1f26] bg-[#090a0e] flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {ch.is_horror ? (
                            <Skull className="w-4 h-4 text-rose-400 shrink-0" />
                          ) : (
                            <Hash className="w-4 h-4 text-amber-500 shrink-0" />
                          )}
                          <span className="font-display text-sm font-bold text-white truncate">
                            #{ch.name}
                          </span>
                          <span className="text-[11px] text-zinc-500">
                            · {ch.is_horror ? 'Salon Horreur' : 'Salon Communauté'}
                          </span>
                        </div>
                        {ch.is_closed && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-400">
                            <Lock className="w-3 h-3" />
                            Salon fermé
                          </span>
                        )}
                      </div>

                      <div className="divide-y divide-[#171922]">
                        {channelPermRoles.map((role) => {
                          const perm = channelPermMap[`${ch.id}::${role.id}`] || {
                            can_view: true,
                            can_send: true,
                          };
                          const isFounder = Boolean(role.is_founder);
                          const canView = isFounder ? true : perm.can_view;
                          const canSend = isFounder ? true : canView && perm.can_send;

                          return (
                            <div
                              key={`${ch.id}-${role.id}`}
                              className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-white/[0.02]"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className="h-2.5 w-2.5 rounded-full shrink-0 border border-white/20"
                                  style={
                                    role.color?.startsWith('#')
                                      ? { backgroundColor: role.color }
                                      : { backgroundColor: '#ffffff' }
                                  }
                                  aria-hidden="true"
                                />
                                <span className="text-xs font-semibold truncate">
                                  <StyledRoleText
                                    text={role.name}
                                    html={role.name_html}
                                    className="text-white"
                                  />
                                </span>
                                {role.id === 'membre' && (
                                  <span className="text-[10px] text-zinc-500">(Joueurs)</span>
                                )}
                              </div>

                              {isFounder ? (
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-400">
                                  <Crown className="w-3.5 h-3.5" />
                                  Accès total permanent
                                </span>
                              ) : (
                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleToggleChannelRolePerm(ch.id, role.id, 'can_view')
                                    }
                                    className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                                      canView
                                        ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300 hover:bg-emerald-500/20'
                                        : 'border-rose-500/40 bg-rose-500/12 text-rose-300 hover:bg-rose-500/20'
                                    }`}
                                  >
                                    {canView ? (
                                      <>
                                        <Eye className="w-3.5 h-3.5" />
                                        Visible
                                      </>
                                    ) : (
                                      <>
                                        <EyeOff className="w-3.5 h-3.5" />
                                        Invisible
                                      </>
                                    )}
                                  </button>

                                  <button
                                    type="button"
                                    disabled={!canView}
                                    onClick={() =>
                                      handleToggleChannelRolePerm(ch.id, role.id, 'can_send')
                                    }
                                    className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                                      canSend
                                        ? 'border-amber-500/45 bg-amber-500/12 text-amber-300 hover:bg-amber-500/20'
                                        : 'border-zinc-700 bg-[#12131a] text-zinc-400 hover:text-white'
                                    }`}
                                  >
                                    {canSend ? (
                                      <>
                                        <MessageSquare className="w-3.5 h-3.5" />
                                        Écrire &amp; Réagir
                                      </>
                                    ) : (
                                      <>
                                        <Lock className="w-3.5 h-3.5" />
                                        Lecture seule
                                      </>
                                    )}
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {channelPermChannels.length > 0 && (
                <div className="pt-2 border-t border-[#1f1f26] flex justify-end">
                  <button
                    type="button"
                    disabled={savingChannelPerms}
                    onClick={handleSaveChannelPermissions}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingChannelPerms
                      ? 'Enregistrement...'
                      : 'Enregistrer les permissions des salons'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: DEDICATED PUBLIC TEAM PAGE MANAGER */}
      {activeTab === 'team' && hasTeamTabAccess && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 sm:p-6 space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#d97706]">
              <Users className="w-4 h-4" />
              Gestion dédiée de la page Équipe
            </div>
            <h2 className="font-display text-lg font-bold text-white">
              Ajouter et modifier les membres affichés sur « Équipe »
            </h2>
            <p className="text-xs text-[#a1a1aa]">
              Ajoutez un membre, choisissez son rôle, sa spécialité et collez éventuellement une URL
              d’image ou de GIF (Google Images, Giphy, Discord…) pour personnaliser son portrait.
            </p>
          </div>

          {/* Add New Team Member Form */}
          {canTeamAdd && (
          <form
            onSubmit={handleCreateTeamMember}
            className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center gap-2 pb-3 border-b border-[#1f1f26]">
              <Plus className="w-4 h-4 text-[#d97706]" />
              <h3 className="font-display text-base font-bold text-white">
                Ajouter un membre à l’équipe
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[#a1a1aa]">
                  Nom / Pseudo *
                </label>
                <input
                  type="text"
                  required
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                  placeholder="Ex : NyxCore"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[#a1a1aa]">
                  Rôle / Groupe *
                </label>
                <select
                  value={newTeamRoleId}
                  onChange={(e) => setNewTeamRoleId(e.target.value)}
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                >
                  {roles.filter((r) => r.id !== 'membre').map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[#a1a1aa]">
                  Spécialité / Poste
                </label>
                <input
                  type="text"
                  value={newTeamSpecialty}
                  onChange={(e) => setNewTeamSpecialty(e.target.value)}
                  placeholder="Ex : Arbitrage RP & Tickets"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[#a1a1aa]">
                  URL Photo / GIF (optionnel)
                </label>
                <input
                  type="url"
                  value={newTeamAvatarUrl}
                  onChange={(e) => setNewTeamAvatarUrl(e.target.value)}
                  placeholder="https://... (vide = avatar par défaut)"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={creatingTeamMember}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {creatingTeamMember ? 'Ajout...' : 'Ajouter à l’équipe'}
              </button>
            </div>
          </form>
          )}

          {/* Existing Team Members List (Editable) */}
          <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 sm:p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-white pb-3 border-b border-[#1f1f26]">
              Membres actuels sur la page Équipe ({teamMembers.length})
            </h3>

            {teamMembers.length === 0 ? (
              <p className="text-xs text-[#a1a1aa]">
                Aucun membre enregistré pour le moment. Utilisez le formulaire ci-dessus pour en
                ajouter.
              </p>
            ) : (
              <div className="space-y-4">
                {teamMembers.map((member) => {
                  const draft = teamDrafts[member.id] || {
                    name: member.name,
                    role_id: member.role_id,
                    specialty: member.specialty || '',
                    avatar_url: member.avatar_url || '',
                  };
                  const isSaving = savingTeamMemberId === member.id;
                  const customUrl = /^https?:\/\//i.test(draft.avatar_url.trim())
                    ? draft.avatar_url.trim()
                    : '';
                  const fallbackAvatar =
                    member.is_founder || draft.name.trim().toLowerCase() === 'ruben'
                      ? rubenFounderImg
                      : anonymousAvatarImg;

                  return (
                    <div
                      key={member.id}
                      className="rounded-xl border border-[#1f1f26] bg-[#050507] p-4 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-12 h-12 rounded-full border border-[#1f1f26] bg-[#0c0c0f] overflow-hidden shrink-0">
                            <ResilientImage
                              src={customUrl || fallbackAvatar}
                              alt={`Aperçu de ${draft.name}`}
                              className="w-full h-full object-cover object-top"
                              fallbackLabel={draft.name}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-white">
                                <StyledRoleText text={member.name} html={member.role_name_html} />
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getRoleBadgeClasses(
                                  member.role_color
                                )}`}
                              >
                                {member.is_founder && <Crown className="w-3 h-3" />}
                                <StyledRoleText
                                  text={member.role_name}
                                  html={member.role_name_html}
                                />
                              </span>
                            </div>
                            <p className="text-xs text-[#a1a1aa] truncate">
                              {member.specialty || 'Aucune spécialité'}
                            </p>
                          </div>
                        </div>

                        {canTeamDelete && (
                          confirmDeleteTeamMemberId === member.id ? (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={isSaving}
                                onClick={() => handleDeleteTeamMember(member.id)}
                                className="rounded-lg bg-rose-700 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                              >
                                Confirmer
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteTeamMemberId(null)}
                                className="rounded-lg border border-zinc-800 bg-[#121216] px-2.5 py-1 text-xs text-[#e4e4e7] cursor-pointer"
                              >
                                Annuler
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTeamMemberId(member.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 cursor-pointer shrink-0 self-start sm:self-auto"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Retirer
                            </button>
                          )
                        )}
                      </div>

                      {canTeamEdit && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 text-xs">
                          <input
                            type="text"
                            value={draft.name}
                            onChange={(e) =>
                              setTeamDrafts((prev) => ({
                                ...prev,
                                [member.id]: { ...draft, name: e.target.value },
                              }))
                            }
                            placeholder="Nom / Pseudo"
                            className="lg:col-span-3 rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                          />
                          <select
                            value={draft.role_id}
                            onChange={(e) =>
                              setTeamDrafts((prev) => ({
                                ...prev,
                                [member.id]: { ...draft, role_id: e.target.value },
                              }))
                            }
                            className="lg:col-span-2 rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none cursor-pointer"
                          >
                            {roles.filter((r) => r.id !== 'membre').map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={draft.specialty}
                            onChange={(e) =>
                              setTeamDrafts((prev) => ({
                                ...prev,
                                [member.id]: { ...draft, specialty: e.target.value },
                              }))
                            }
                            placeholder="Spécialité / Poste"
                            className="lg:col-span-3 rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                          />
                          <input
                            type="url"
                            value={draft.avatar_url}
                            onChange={(e) =>
                              setTeamDrafts((prev) => ({
                                ...prev,
                                [member.id]: { ...draft, avatar_url: e.target.value },
                              }))
                            }
                            placeholder="URL Photo / GIF (optionnel)"
                            className="lg:col-span-3 rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => handleSaveTeamMember(member.id)}
                            className="lg:col-span-1 inline-flex items-center justify-center gap-1 rounded-xl bg-amber-600 hover:bg-amber-700 px-3 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
                            title="Enregistrer les modifications"
                          >
                            <Save className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'rules' && hasPerm('rules_manage') && adminToken && (
        <AdminRulesTab token={adminToken} />
      )}

      {activeTab === 'players' && hasPerm('players_manage') && adminToken && (
        <AdminPlayersTab token={adminToken} onSummaryChanged={refreshSummary} />
      )}

      {activeTab === 'badges' && hasBadgesTabAccess && adminToken && (
        <AdminBadgesTab
          token={adminToken}
          canConfigure={hasPerm('badges_manage')}
          onSummaryChanged={refreshSummary}
        />
      )}

      {activeTab === 'staff_dossiers' && hasStaffDossierAccess && adminToken && (
        <AdminStaffDossiersTab
          token={adminToken}
          currentAdminId={admin.id}
          canSanction={hasPerm('staff_dossiers_sanction')}
        />
      )}

      {activeTab === 'logs' && (hasPerm('logs_view') || hasPerm('roles_manage')) && adminToken && (
        <AdminLogsTab token={adminToken} canViewStaffLogs={hasPerm('logs_view')} />
      )}

      {activeTab === 'webhooks' && hasPerm('roles_manage') && adminToken && (
        <AdminWebhooksTab token={adminToken} />
      )}

      {/* Personal Staff Recovery Key Modal */}
      {staffSecurityModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="staff-recovery-modal-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#1f1f26]">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#d97706]">
                  Sécurité du compte staff
                </p>
                <h3
                  id="staff-recovery-modal-title"
                  className="font-display text-lg font-bold text-white mt-1"
                >
                  Clé de sécurité secrète
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setStaffSecurityModalOpen(false)}
                aria-label="Fermer la fenêtre"
                className="rounded-lg border border-zinc-800 bg-[#121216] p-1.5 text-[#a1a1aa] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-4 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-white">Statut de votre clé</span>
                <span
                  className={`font-semibold ${
                    admin.has_recovery_key ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {admin.has_recovery_key ? 'Configurée' : 'Non configurée'}
                </span>
              </div>
              <p className="text-[#a1a1aa] leading-relaxed">
                Cette clé secrète personnelle vous permet de réinitialiser votre mot de passe staff en cas d’oubli depuis l’écran de connexion Admin.
                {admin.has_recovery_key && admin.recovery_key_updated_at
                  ? ` Dernière génération : ${formatDate(admin.recovery_key_updated_at)}.`
                  : ''}
              </p>
            </div>

            {staffRecoveryError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
                {staffRecoveryError}
              </div>
            )}

            {generatedStaffRecoveryKey && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                  <ShieldCheck className="w-4 h-4" />
                  Votre nouvelle clé de sécurité staff (affichage unique)
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <code className="flex-1 rounded-lg border border-emerald-500/30 bg-[#050507] px-3 py-2 font-mono text-sm font-bold tracking-wider text-emerald-200 select-all break-all">
                    {generatedStaffRecoveryKey}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyStaffRecoveryKey}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer shrink-0"
                  >
                    {copiedStaffRecoveryKey ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Copiée
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copier
                      </>
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-amber-200/90">
                  Copiez et conservez cette clé en lieu sûr : elle ne sera plus jamais réaffichée après fermeture.
                </p>
              </div>
            )}

            <form onSubmit={handleRegenerateStaffRecoveryKey} className="space-y-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="staff-recovery-pw"
                  className="block text-xs font-medium text-neutral-300"
                >
                  Mot de passe staff actuel *
                </label>
                <input
                  id="staff-recovery-pw"
                  type="password"
                  required
                  value={staffRecoveryPassword}
                  onChange={(e) => setStaffRecoveryPassword(e.target.value)}
                  placeholder="Confirmez votre mot de passe"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStaffSecurityModalOpen(false);
                    setGeneratedStaffRecoveryKey(null);
                  }}
                  className="rounded-xl border border-zinc-800 bg-[#121216] px-4 py-2 text-xs font-semibold text-[#e4e4e7] hover:text-white cursor-pointer"
                >
                  Fermer
                </button>
                <button
                  type="submit"
                  disabled={staffRecoveryBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  {staffRecoveryBusy
                    ? 'Génération...'
                    : admin.has_recovery_key
                    ? 'Régénérer ma clé'
                    : 'Générer ma clé'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
