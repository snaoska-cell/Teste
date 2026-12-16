export type PageRoute =
  | '/'
  | '/presentation'
  | '/qui-sommes-nous'
  | '/equipe'
  | '/reglement'
  | '/nous-rejoindre'
  | '/contact'
  | '/espace-joueur'
  | '/admin';

export type SocialChannelId =
  | 'general'
  | 'medias-rp'
  | 'horreur-survie'
  | 'horreur-histoires'
  | 'horreur-observations'
  | 'horreur-theories';

export interface SocialChannel {
  id: SocialChannelId | string;
  category: string;
  name: string;
  description: string;
  channel_type: 'feed' | 'horror_choice' | 'horror_story' | 'horror_sighting' | 'horror_theory' | string;
  is_horror: boolean;
  is_closed?: boolean;
  closed_reason?: string;
  closed_by_name?: string;
  closed_at?: string | null;
  sort_order: number;
  posts_count?: number;
  can_view?: boolean;
  can_send?: boolean;
}

export interface ChannelRolePermission {
  channel_id: string;
  role_id: string;
  can_view: boolean;
  can_send: boolean;
}

export interface ChannelPermissionsPayload {
  channels: SocialChannel[];
  roles: StaffRole[];
  permissions: ChannelRolePermission[];
}

export interface SocialPollOption {
  id: number;
  label: string;
  votes: number;
}

export interface SocialReaction {
  emoji: string;
  count: number;
  reacted: boolean;
}

export interface SocialPostReply {
  id: number;
  post_id: number;
  author_type: 'user' | 'admin';
  author_id: number;
  author_name: string;
  role_id: string;
  role_name: string;
  role_name_html: string;
  is_founder: boolean;
  content: string;
  created_at: string;
}

export interface SocialPost {
  id: number;
  channel_id: string;
  author_type: 'user' | 'admin';
  author_id: number;
  author_name: string;
  role_id: string;
  role_name: string;
  role_name_html: string;
  is_founder: boolean;
  title: string;
  content: string;
  horror_genre: string;
  horror_intensity: string;
  is_pinned: boolean;
  is_locked: boolean;
  poll_options: SocialPollOption[];
  total_votes: number;
  viewer_vote_option_id: number | null;
  reactions: SocialReaction[];
  replies: SocialPostReply[];
  created_at: string;
}

export interface CommunityMember {
  key: string;
  name: string;
  role_id: string;
  role_name: string;
  role_name_html: string;
  is_founder: boolean;
  is_staff: boolean;
  role_sort: number;
}

export interface CommunityOverview {
  server: {
    name: string;
    subtitle: string;
    members_count: number;
    active_count: number;
  };
  channels: SocialChannel[];
  members: CommunityMember[];
  viewer?: {
    can_manage_channels: boolean;
    can_moderate: boolean;
  };
}

export type AccountStandingStatus = 'good' | 'limited' | 'very_at_risk' | 'suspended';

export type SanctionAppealStatus = 'none' | 'pending' | 'accepted' | 'rejected';

export interface UserWarningRecord {
  id: number;
  user_id: number;
  admin_id: number | null;
  admin_name: string;
  severity: 'Mineur' | 'Modéré' | 'Grave' | string;
  reason: string;
  is_active: boolean;
  expires_at?: string | null;
  appeal_status?: SanctionAppealStatus;
  appeal_message?: string;
  appeal_reply?: string;
  appeal_created_at?: string | null;
  appeal_reviewed_by?: string;
  appeal_reviewed_at?: string | null;
  created_at: string;
}

export interface UserStaffNoteRecord {
  id: number;
  user_id: number;
  admin_id: number | null;
  admin_name: string;
  content: string;
  created_at: string;
}

export interface UserProfile {
  id: number;
  pseudo: string;
  email: string;
  role_id?: string;
  role_name?: string;
  role_name_html?: string;
  is_verified?: boolean;
  is_suspended?: boolean;
  self_suspended?: boolean;
  two_factor_enabled?: boolean;
  has_recovery_key?: boolean;
  recovery_key_updated_at?: string | null;
  active_sessions_count?: number;
  suspension_reason?: string;
  suspended_until?: string | null;
  suspended_at?: string | null;
  suspended_by_name?: string;
  suspension_appeal_status?: SanctionAppealStatus;
  suspension_appeal_message?: string;
  suspension_appeal_reply?: string;
  suspension_appeal_created_at?: string | null;
  suspension_appeal_reviewed_by?: string;
  suspension_appeal_reviewed_at?: string | null;
  active_warnings_count?: number;
  warn_threshold?: number;
  standing_status?: AccountStandingStatus;
  standing_label?: string;
  warnings?: UserWarningRecord[];
  badges?: UserEarnedBadgeBrief[];
  created_at: string;
}

export type BadgeIconKey =
  | 'award'
  | 'crown'
  | 'flame'
  | 'shield'
  | 'star'
  | 'sparkles'
  | 'heart'
  | 'ticket'
  | 'clock'
  | 'check';

export type BadgeColorKey = 'amber' | 'emerald' | 'sky' | 'rose' | 'violet';

export type BadgeAttributionMode = 'manual' | 'claimable' | 'automatic';

export type BadgeRuleType =
  | 'manual'
  | 'event_claim_window'
  | 'account_early_weeks'
  | 'account_before_date'
  | 'account_age_days'
  | 'verified_account'
  | 'clean_record'
  | 'tickets_rated'
  | 'application_accepted';

export interface BadgeDefinition {
  id: number;
  slug: string;
  name: string;
  description: string;
  icon: BadgeIconKey;
  color: BadgeColorKey;
  attribution_mode: BadgeAttributionMode;
  rule_type: BadgeRuleType;
  rule_value: number;
  rule_ref_date: string;
  rule_end_date: string;
  rule_summary: string;
  is_active: boolean;
  sort_order: number;
  holders_count: number;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface UserEarnedBadgeBrief {
  id: number;
  slug: string;
  name: string;
  description: string;
  icon: BadgeIconKey;
  color: BadgeColorKey;
  attribution_mode: BadgeAttributionMode;
  rule_type: BadgeRuleType;
  awarded_source: 'manual' | 'claim' | 'auto';
  awarded_by_name: string;
  award_note: string;
  awarded_at: string;
}

export interface PlayerBadgeStatusItem extends BadgeDefinition {
  earned: boolean;
  awarded_at: string | null;
  awarded_source: 'manual' | 'claim' | 'auto' | null;
  awarded_by_name: string;
  award_note: string;
  eligible: boolean;
  can_claim: boolean;
  eligibility_reason: string;
}

export interface AdminBadgeHolderItem {
  user_id: number;
  pseudo: string;
  email: string;
  role_name: string;
  role_name_html: string;
  awarded_source: 'manual' | 'claim' | 'auto';
  awarded_by_name: string;
  award_note: string;
  awarded_at: string;
}

export type PermissionKey =
  | 'tickets_view'
  | 'tickets_reply'
  | 'tickets_close'
  | 'tickets_delete'
  | 'apps_view'
  | 'apps_review'
  | 'apps_delete'
  | 'offers_manage'
  | 'team_manage'
  | 'team_add'
  | 'team_edit'
  | 'team_delete'
  | 'rules_manage'
  | 'channels_manage'
  | 'players_manage'
  | 'badges_manage'
  | 'logs_view'
  | 'roles_manage'
  | 'staff_dossiers_view'
  | 'staff_dossiers_sanction';

export type RolePermissions = Record<PermissionKey, boolean>;

export interface StaffRole {
  id: string;
  name: string;
  color: string;
  name_html: string;
  permissions: RolePermissions;
  is_founder: boolean;
  is_system: boolean;
  sort_order: number;
  users_count?: number;
}

export interface StaffMemberAccount {
  id: number;
  name: string;
  email: string;
  specialty: string;
  show_on_team: boolean;
  role_id: string;
  role_name: string;
  role_color: string;
  role_name_html: string;
  is_founder: boolean;
  created_at: string;
}

export interface TeamMemberItem {
  id: number;
  name: string;
  role_id: string;
  role_name: string;
  role_color: string;
  role_name_html: string;
  is_founder: boolean;
  specialty: string;
  avatar_url: string;
  sort_order: number;
}

export interface RulesLastModified {
  updated_at: string;
  updated_by_name: string;
  updated_by_role_name?: string;
  updated_by_role_html?: string;
}

export interface RuleItemRecord {
  id: string;
  section_id: string;
  title: string;
  shortDesc: string;
  details: string;
  sanction: string;
  sort_order: number;
  updated_at?: string;
  updated_by_name?: string;
  updated_by_role_name?: string;
  updated_by_role_html?: string;
}

export interface RuleCategoryRecord {
  id: string;
  index: string;
  title: string;
  subtitle: string;
  sort_order?: number;
  updated_at?: string;
  updated_by_name?: string;
  updated_by_role_name?: string;
  updated_by_role_html?: string;
  rules: RuleItemRecord[];
}

export interface RulesPayload {
  categories: RuleCategoryRecord[];
  last_modified: RulesLastModified | null;
}

export interface AdminPlayerRecord {
  id: number;
  pseudo: string;
  email: string;
  role_id: string;
  role_name: string;
  role_name_html: string;
  is_verified: boolean;
  is_suspended: boolean;
  self_suspended?: boolean;
  two_factor_enabled?: boolean;
  suspension_reason: string;
  suspended_until: string | null;
  suspended_at: string | null;
  suspended_by_name: string;
  suspension_appeal_status: SanctionAppealStatus;
  suspension_appeal_message: string;
  suspension_appeal_reply: string;
  suspension_appeal_created_at: string | null;
  suspension_appeal_reviewed_by: string;
  suspension_appeal_reviewed_at: string | null;
  active_warnings_count: number;
  total_warnings_count: number;
  pending_appeals_count: number;
  notes_count: number;
  badges_count?: number;
  warn_threshold: number;
  standing_status: AccountStandingStatus;
  standing_label: string;
  created_at: string;
}

export interface AdminPlayerGroupOption {
  id: string;
  name: string;
  name_html: string;
  users_count?: number;
}

export interface AdminPlayersPayload {
  players: AdminPlayerRecord[];
  groups: AdminPlayerGroupOption[];
}

export interface AdminPlayerDetailPayload {
  player: AdminPlayerRecord;
  warnings: UserWarningRecord[];
  notes: UserStaffNoteRecord[];
  badges?: PlayerBadgeStatusItem[];
}

export interface DiscordWebhookSettings {
  enabled: boolean;
  default_webhook_url: string;
  applications_webhook_url: string;
  tickets_webhook_url: string;
  sanctions_webhook_url: string;
  notify_applications: boolean;
  notify_tickets: boolean;
  notify_sanctions: boolean;
  updated_at?: string;
}

export interface AdminSummaryStats {
  pending_applications: number;
  pending_app_appeals: number;
  open_tickets: number;
  players_total: number;
  players_suspended: number;
  players_warned: number;
  pending_sanction_appeals: number;
  open_offers: number;
  total_offers: number;
}

export type AdminLogCategory =
  | 'applications'
  | 'tickets'
  | 'offers'
  | 'rules'
  | 'team'
  | 'players'
  | 'badges'
  | 'roles'
  | 'staff';

export interface AdminLogEntry {
  id: number;
  actor_id: number | null;
  actor_name: string;
  actor_role_name: string;
  actor_role_html: string;
  category: AdminLogCategory;
  action: string;
  details: string;
  created_at: string;
}

export interface MysqlErrorEntry {
  id: string;
  first_seen_at: string;
  last_seen_at: string;
  occurrences: number;
  operation: string;
  code: string;
  errno: number | null;
  sql_state: string;
  message: string;
  sql_preview: string;
  route: string;
  host: string;
  port: number;
  database: string;
  stack_preview: string;
}

export interface MysqlErrorStats {
  total_unique: number;
  total_occurrences: number;
  distinct_codes: string[];
  last_error_at: string | null;
  last_error_code: string | null;
  last_error_message: string | null;
  log_file: string;
}

export interface MysqlDbStatus {
  ready: boolean;
  host: string;
  port: number;
  user: string;
  database: string;
  lastError: string | null;
}

export interface MysqlDiagnosticsResponse {
  errors: MysqlErrorEntry[];
  stats: MysqlErrorStats;
  db_status: MysqlDbStatus;
  db_offline_cache_auth?: boolean;
  ping?: {
    ok: boolean;
    latency_ms: number;
    error: string | null;
    code?: string;
  };
  message?: string;
}

export interface AdminProfile {
  id: number;
  email: string;
  name: string;
  role_id: string;
  role_name: string;
  role_color: string;
  role_name_html: string;
  is_founder: boolean;
  permissions: RolePermissions;
  has_recovery_key?: boolean;
  recovery_key_updated_at?: string | null;
  created_at?: string;
}

export interface OfferEligibility {
  eligible: boolean;
  reason?: 'pending' | 'accepted' | 'cooldown';
  message?: string;
  remaining_days?: number;
  retry_at?: string;
}

export interface Offer {
  id: string;
  title: string;
  department: string;
  commitment: string;
  slots: string;
  summary: string;
  requirements: string[];
  is_open: boolean;
  eligibility?: OfferEligibility;
}

export type ApplicationStatus = 'En attente' | 'Acceptée' | 'Refusée';

export interface ApplicationRecord {
  id: number;
  user_id: number;
  pseudo: string;
  email: string;
  position: string;
  age: number | null;
  discord: string;
  has_microphone: string;
  was_staff_before: string;
  rp_seniority: string;
  rules_read: string;
  availability: string;
  experience: string;
  conflict_situation: string;
  impartiality_situation: string;
  urgency_situation: string;
  why_aetheria: string;
  strengths_weaknesses: string;
  motivation: string;
  q1_motivation: string;
  q2_why_you: string;
  q3_qualities: string;
  q4_flaws: string;
  q5_server_interest: string;
  q6_team_contribution: string;
  q7_composure: string;
  q8_teamwork: string;
  q9_helper_role: string;
  q10_ambition: string;
  q11_insults: string;
  q12_sanction_error: string;
  q13_staff_abuse: string;
  q14_deathmatch: string;
  q15_combat_log: string;
  q16_friend_impartiality: string;
  q17_aggressive_player: string;
  q18_ticket_surge: string;
  q19_new_player: string;
  q20_colleague_disagreement: string;
  status: ApplicationStatus;
  refusal_reason?: string | null;
  scores_json?: string | null;
  total_score?: number | null;
  appeal_message?: string | null;
  appeal_status?: 'none' | 'pending' | 'accepted' | 'rejected' | 'replied' | string | null;
  appeal_reply?: string | null;
  reviewed_at?: string | null;
  created_at: string;
}

export type TicketStatus = 'Ouvert' | 'En cours' | 'Répondu' | 'Fermé';

export interface TicketMessageItem {
  id: number;
  ticket_id: number;
  sender_role: 'player' | 'admin';
  sender_name: string;
  admin_id?: number | null;
  message: string;
  created_at: string;
}

export interface TicketRecord {
  id: number;
  user_id: number;
  pseudo: string;
  email: string;
  category: string;
  subject: string;
  status: TicketStatus;
  handled_by_admin_id?: number | null;
  handled_by_admin_name?: string;
  auto_close_at?: string | null;
  closing_initiated_by?: string;
  rating?: number | null;
  rating_comment?: string;
  rated_at?: string | null;
  rated_staff_name?: string;
  rating_expires_at?: string | null;
  rating_dismissed?: boolean;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  messages_count?: number;
  last_sender_role?: 'player' | 'admin' | null;
  messages?: TicketMessageItem[];
}

export type StaffSanctionType = 'Avertissement' | 'Blâme' | 'Rétrogradation' | 'Suspension';

export interface StaffTicketRatingRecord {
  id: number;
  ticket_id: number;
  ticket_subject: string;
  ticket_category: string;
  staff_admin_id: number | null;
  staff_name: string;
  user_id: number;
  player_pseudo: string;
  rating: number;
  comment: string;
  created_at: string;
}

export interface StaffSanctionRecord {
  id: number;
  staff_admin_id: number;
  type: StaffSanctionType;
  severity: 'Mineur' | 'Modéré' | 'Grave' | string;
  reason: string;
  duration_label: string;
  expires_at: string | null;
  is_active: boolean;
  issued_by_id: number | null;
  issued_by_name: string;
  resolved_by_name: string;
  resolved_at: string | null;
  created_at: string;
}

export interface StaffDossierNoteRecord {
  id: number;
  staff_admin_id: number;
  author_admin_id: number | null;
  author_name: string;
  content: string;
  created_at: string;
}

export interface StaffDossierRecord {
  id: number;
  name: string;
  email: string;
  specialty: string;
  show_on_team: boolean;
  role_id: string;
  role_name: string;
  role_color: string;
  role_name_html: string;
  is_founder: boolean;
  created_at: string;
  tickets_handled_count: number;
  tickets_closed_count: number;
  tickets_7d_count: number;
  messages_sent_count: number;
  avg_response_minutes: number | null;
  ratings_count: number;
  positive_ratings_count: number;
  average_rating: number | null;
  actions_count: number;
  actions_7d_count: number;
  active_sanctions_count: number;
  total_sanctions_count: number;
  is_staff_suspended: boolean;
  notes_count: number;
}

export interface StaffDossierDetailPayload {
  staff: StaffDossierRecord;
  ratings: StaffTicketRatingRecord[];
  sanctions: StaffSanctionRecord[];
  notes: StaffDossierNoteRecord[];
  recent_logs: AdminLogEntry[];
}

export interface TicketMacro {
  id: number;
  title: string;
  category: string;
  content: string;
  created_by_name: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}
