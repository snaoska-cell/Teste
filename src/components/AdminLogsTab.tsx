import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  History,
  RefreshCw,
  Search,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { StyledRoleText } from './StyledRoleText';
import type {
  AdminLogCategory,
  AdminLogEntry,
  MysqlDbStatus,
  MysqlDiagnosticsResponse,
  MysqlErrorEntry,
  MysqlErrorStats,
} from '../types';

interface AdminLogsTabProps {
  token: string;
  canViewStaffLogs?: boolean;
}

const CATEGORY_OPTIONS: { value: '' | AdminLogCategory; label: string }[] = [
  { value: '', label: 'Toutes' },
  { value: 'applications', label: 'Candidatures' },
  { value: 'tickets', label: 'Tickets' },
  { value: 'rules', label: 'Règlement' },
  { value: 'players', label: 'Joueurs' },
  { value: 'badges', label: 'Badges' },
  { value: 'offers', label: 'Postes' },
  { value: 'team', label: 'Équipe' },
  { value: 'roles', label: 'Groupes' },
  { value: 'staff', label: 'Staff' },
];

const CATEGORY_META: Record<AdminLogCategory, { label: string; badgeClass: string }> = {
  applications: {
    label: 'Candidatures',
    badgeClass: 'border-amber-500/35 bg-amber-500/10 text-amber-300',
  },
  tickets: {
    label: 'Tickets',
    badgeClass: 'border-sky-500/35 bg-sky-500/10 text-sky-300',
  },
  rules: {
    label: 'Règlement',
    badgeClass: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300',
  },
  players: {
    label: 'Joueurs',
    badgeClass: 'border-violet-500/35 bg-violet-500/10 text-violet-300',
  },
  badges: {
    label: 'Badges',
    badgeClass: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  },
  offers: {
    label: 'Postes',
    badgeClass: 'border-orange-500/35 bg-orange-500/10 text-orange-300',
  },
  team: {
    label: 'Équipe',
    badgeClass: 'border-cyan-500/35 bg-cyan-500/10 text-cyan-300',
  },
  roles: {
    label: 'Groupes',
    badgeClass: 'border-fuchsia-500/35 bg-fuchsia-500/10 text-fuchsia-300',
  },
  staff: {
    label: 'Staff',
    badgeClass: 'border-rose-500/35 bg-rose-500/10 text-rose-300',
  },
};

function formatLogDate(dateStr?: string | null) {
  if (!dateStr) return '';
  const parsed = new Date(
    dateStr.includes('T') ? dateStr : `${dateStr.replace(' ', 'T')}Z`
  );
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function AdminLogsTab({ token, canViewStaffLogs = true }: AdminLogsTabProps) {
  const [subTab, setSubTab] = useState<'staff' | 'mysql'>(
    canViewStaffLogs ? 'staff' : 'mysql'
  );

  // Staff audit logs state
  const [logs, setLogs] = useState<AdminLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<'' | AdminLogCategory>('');
  const [searchInput, setSearchInput] = useState('');

  // MySQL error logs state
  const [mysqlErrors, setMysqlErrors] = useState<MysqlErrorEntry[]>([]);
  const [mysqlStats, setMysqlStats] = useState<MysqlErrorStats | null>(null);
  const [dbStatus, setDbStatus] = useState<MysqlDbStatus | null>(null);
  const [mysqlLoading, setMysqlLoading] = useState(false);
  const [mysqlPinging, setMysqlPinging] = useState(false);
  const [mysqlClearing, setMysqlClearing] = useState(false);
  const [mysqlErrorMsg, setMysqlErrorMsg] = useState<string | null>(null);
  const [mysqlPingResult, setMysqlPingResult] = useState<{
    ok: boolean;
    latency_ms: number;
    error: string | null;
  } | null>(null);
  const [mysqlCodeFilter, setMysqlCodeFilter] = useState('');
  const [mysqlSearchInput, setMysqlSearchInput] = useState('');

  const loadLogs = useCallback(
    async (selectedCategory = category, query = searchInput) => {
      if (!canViewStaffLogs) return;
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (selectedCategory) params.set('category', selectedCategory);
        if (query.trim()) params.set('q', query.trim());
        const qs = params.toString();
        const data = await apiFetch<{ logs: AdminLogEntry[] }>(
          `/api/admin/logs${qs ? `?${qs}` : ''}`,
          { token }
        );
        setLogs(data.logs || []);
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : "Impossible de charger le journal d'activité."
        );
      } finally {
        setLoading(false);
      }
    },
    [token, category, searchInput, canViewStaffLogs]
  );

  const loadMysqlErrors = useCallback(
    async (selectedCode = mysqlCodeFilter, query = mysqlSearchInput) => {
      setMysqlLoading(true);
      setMysqlErrorMsg(null);
      try {
        const params = new URLSearchParams();
        if (selectedCode) params.set('code', selectedCode);
        if (query.trim()) params.set('q', query.trim());
        const qs = params.toString();
        const data = await apiFetch<MysqlDiagnosticsResponse>(
          `/api/admin/mysql-errors${qs ? `?${qs}` : ''}`,
          { token }
        );
        setMysqlErrors(data.errors || []);
        setMysqlStats(data.stats || null);
        setDbStatus(data.db_status || null);
      } catch (err) {
        setMysqlErrorMsg(
          err instanceof ApiError
            ? err.message
            : 'Impossible de charger les erreurs MySQL enregistrées.'
        );
      } finally {
        setMysqlLoading(false);
      }
    },
    [token, mysqlCodeFilter, mysqlSearchInput]
  );

  useEffect(() => {
    if (canViewStaffLogs) {
      void loadLogs(category, searchInput);
    }
  }, [category, token, canViewStaffLogs]);

  useEffect(() => {
    void loadMysqlErrors(mysqlCodeFilter, mysqlSearchInput);
  }, [mysqlCodeFilter, token]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void loadLogs(category, searchInput);
  };

  const handleMysqlSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void loadMysqlErrors(mysqlCodeFilter, mysqlSearchInput);
  };

  const handlePingMysql = async () => {
    setMysqlPinging(true);
    setMysqlErrorMsg(null);
    try {
      const data = await apiFetch<MysqlDiagnosticsResponse>('/api/admin/mysql-errors/ping', {
        method: 'POST',
        token,
      });
      if (data.ping) setMysqlPingResult(data.ping);
      if (data.db_status) setDbStatus(data.db_status);
      if (data.stats) setMysqlStats(data.stats);
      if (data.errors) setMysqlErrors(data.errors);
    } catch (err) {
      setMysqlErrorMsg(
        err instanceof ApiError ? err.message : 'Échec du test de connexion MySQL.'
      );
    } finally {
      setMysqlPinging(false);
    }
  };

  const handleClearMysqlErrors = async () => {
    setMysqlClearing(true);
    setMysqlErrorMsg(null);
    try {
      const data = await apiFetch<MysqlDiagnosticsResponse>('/api/admin/mysql-errors', {
        method: 'DELETE',
        token,
      });
      setMysqlErrors(data.errors || []);
      setMysqlStats(data.stats || null);
      setDbStatus(data.db_status || null);
    } catch (err) {
      setMysqlErrorMsg(
        err instanceof ApiError ? err.message : 'Impossible de vider les erreurs MySQL.'
      );
    } finally {
      setMysqlClearing(false);
    }
  };

  const mysqlCount = mysqlStats?.total_unique ?? mysqlErrors.length;

  return (
    <div className="space-y-5">
      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {canViewStaffLogs && (
          <button
            type="button"
            onClick={() => setSubTab('staff')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              subTab === 'staff'
                ? 'bg-amber-600 text-[#050507]'
                : 'border border-zinc-800 bg-[#121216] text-[#a1a1aa] hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Journal Staff ({logs.length})
          </button>
        )}

        <button
          type="button"
          onClick={() => setSubTab('mysql')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            subTab === 'mysql'
              ? 'bg-rose-600 text-white'
              : 'border border-zinc-800 bg-[#121216] text-[#a1a1aa] hover:text-white'
          }`}
        >
          <Database className="w-3.5 h-3.5" />
          Erreurs MySQL
          {mysqlCount > 0 && (
            <span
              className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                subTab === 'mysql'
                  ? 'bg-black/25 text-white'
                  : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
              }`}
            >
              {mysqlCount}
            </span>
          )}
        </button>
      </div>

      {subTab === 'staff' && canViewStaffLogs && (
        <>
          {/* Staff Logs Header */}
          <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <History className="w-4 h-4 text-[#d97706]" />
                Journal d’activité staff ({logs.length})
              </div>
              <p className="text-xs text-[#a1a1aa]">
                Historique en temps réel des actions effectuées par les membres du staff sur le panel.
              </p>
            </div>

            <button
              type="button"
              onClick={() => loadLogs(category, searchInput)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] px-3.5 py-2 text-xs font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white transition-colors cursor-pointer self-start sm:self-auto"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualiser
            </button>
          </div>

          {/* Filters */}
          <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORY_OPTIONS.map((opt) => (
                <button
                  key={opt.value || 'all'}
                  type="button"
                  onClick={() => setCategory(opt.value)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    category === opt.value
                      ? 'bg-amber-600 text-[#050507]'
                      : 'border border-[#1f1f26] bg-[#050507] text-[#a1a1aa] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSearchSubmit} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Rechercher un membre staff, une action ou un détail..."
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] pl-9 pr-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl border border-zinc-800 bg-[#121216] px-4 py-2 text-xs font-semibold text-white hover:border-zinc-700 transition-colors cursor-pointer"
              >
                Filtrer
              </button>
            </form>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* Staff Logs Feed */}
          <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] divide-y divide-[#1f1f26]">
            {loading ? (
              <div className="p-8 text-center text-xs text-[#a1a1aa]">
                Chargement du journal d’activité...
              </div>
            ) : logs.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#a1a1aa]">
                Aucune action enregistrée pour ces filtres.
              </div>
            ) : (
              logs.map((log) => {
                const cat = CATEGORY_META[log.category] || {
                  label: log.category,
                  badgeClass: 'border-zinc-700 bg-zinc-900 text-zinc-300',
                };
                return (
                  <div
                    key={log.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#111116] transition-colors"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${cat.badgeClass}`}
                        >
                          {cat.label}
                        </span>
                        <span className="text-xs font-semibold text-white">
                          <StyledRoleText text={log.actor_name} html={log.actor_role_html} />
                        </span>
                        {log.actor_role_name && (
                          <span className="inline-flex items-center rounded-md border border-zinc-700/80 bg-zinc-900/80 px-2 py-0.5 text-[10px] font-semibold text-white">
                            <StyledRoleText
                              text={log.actor_role_name}
                              html={log.actor_role_html}
                            />
                          </span>
                        )}
                        <span className="text-xs text-[#e4e4e7]">{log.action}</span>
                      </div>

                      {log.details && (
                        <p className="text-[11px] text-[#a1a1aa] break-words">{log.details}</p>
                      )}
                    </div>

                    <div className="text-[11px] font-mono text-[#71717a] shrink-0">
                      {formatLogDate(log.created_at)}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}

      {subTab === 'mysql' && (
        <>
          {/* MySQL Diagnostics Header */}
          <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <Database className="w-4 h-4 text-rose-400" />
                <span className="text-sm font-semibold text-white">
                  Journal persistant des erreurs MySQL
                </span>
                {dbStatus && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                      dbStatus.ready
                        ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                        : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                    }`}
                  >
                    {dbStatus.ready ? (
                      <Wifi className="w-3 h-3" />
                    ) : (
                      <WifiOff className="w-3 h-3" />
                    )}
                    {dbStatus.ready ? 'MySQL connecté' : 'MySQL hors ligne'}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#a1a1aa]">
                Toutes les erreurs MySQL (connexion, requêtes, transactions, schéma) sont enregistrées localement sur disque (
                <span className="font-mono text-zinc-300">
                  {mysqlStats?.log_file || 'logs/mysql-errors.jsonl'}
                </span>
                ) pour rester consultables même si le serveur MySQL tombe en panne.
              </p>
              {dbStatus && (
                <p className="text-[11px] font-mono text-zinc-400">
                  Cible : {dbStatus.user}@{dbStatus.host}:{dbStatus.port}/{dbStatus.database}
                  {mysqlStats
                    ? ` · ${mysqlStats.total_unique} erreur(s) distincte(s) · ${mysqlStats.total_occurrences} occurrence(s)`
                    : ''}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handlePingMysql}
                disabled={mysqlPinging}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${mysqlPinging ? 'animate-spin' : ''}`} />
                {mysqlPinging ? 'Test en cours...' : 'Tester MySQL'}
              </button>

              <button
                type="button"
                onClick={() => loadMysqlErrors(mysqlCodeFilter, mysqlSearchInput)}
                disabled={mysqlLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] px-3.5 py-2 text-xs font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${mysqlLoading ? 'animate-spin' : ''}`} />
                Actualiser
              </button>

              {mysqlErrors.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearMysqlErrors}
                  disabled={mysqlClearing}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Effacer
                </button>
              )}
            </div>
          </div>

          {mysqlPingResult && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs flex items-center gap-2.5 ${
                mysqlPingResult.ok
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
              }`}
            >
              {mysqlPingResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>
                {mysqlPingResult.ok
                  ? `Connexion MySQL opérationnelle (SELECT 1 exécuté en ${mysqlPingResult.latency_ms} ms).`
                  : `Échec du test MySQL (${mysqlPingResult.latency_ms} ms) : ${mysqlPingResult.error}`}
              </span>
            </div>
          )}

          {/* Filters */}
          <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-4 space-y-3">
            {mysqlStats && mysqlStats.distinct_codes.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMysqlCodeFilter('')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    mysqlCodeFilter === ''
                      ? 'bg-rose-600 text-white'
                      : 'border border-[#1f1f26] bg-[#050507] text-[#a1a1aa] hover:text-white'
                  }`}
                >
                  Tous les codes
                </button>
                {mysqlStats.distinct_codes.map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setMysqlCodeFilter(code)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-mono font-semibold transition-colors cursor-pointer ${
                      mysqlCodeFilter === code
                        ? 'bg-rose-600 text-white'
                        : 'border border-[#1f1f26] bg-[#050507] text-[#a1a1aa] hover:text-white'
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>
            )}

            <form onSubmit={handleMysqlSearchSubmit} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={mysqlSearchInput}
                  onChange={(e) => setMysqlSearchInput(e.target.value)}
                  placeholder="Rechercher un code erreur, une requête SQL, une route ou un message..."
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] pl-9 pr-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl border border-zinc-800 bg-[#121216] px-4 py-2 text-xs font-semibold text-white hover:border-zinc-700 transition-colors cursor-pointer"
              >
                Filtrer
              </button>
            </form>
          </div>

          {mysqlErrorMsg && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              {mysqlErrorMsg}
            </div>
          )}

          {/* MySQL Errors Feed */}
          <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] divide-y divide-[#1f1f26]">
            {mysqlLoading ? (
              <div className="p-8 text-center text-xs text-[#a1a1aa]">
                Chargement du journal d’erreurs MySQL...
              </div>
            ) : mysqlErrors.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <CheckCircle2 className="w-6 h-6 text-emerald-400 mx-auto" />
                <p className="text-xs font-semibold text-white">
                  Aucune erreur MySQL enregistrée
                </p>
                <p className="text-[11px] text-[#a1a1aa]">
                  Si une erreur de connexion, de requête ou de schéma survient, elle apparaîtra automatiquement ici avec tous ses détails.
                </p>
              </div>
            ) : (
              mysqlErrors.map((entry) => (
                <div
                  key={entry.id}
                  className="p-4 space-y-2 hover:bg-[#111116] transition-colors"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded-md border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-300">
                        {entry.code}
                      </span>
                      {entry.errno !== null && (
                        <span className="inline-flex items-center rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                          errno {entry.errno}
                        </span>
                      )}
                      <span className="inline-flex items-center rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                        {entry.operation}
                      </span>
                      {entry.route && (
                        <span className="inline-flex items-center rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] text-sky-300">
                          {entry.route}
                        </span>
                      )}
                      {entry.occurrences > 1 && (
                        <span className="inline-flex items-center rounded-md border border-rose-400/40 bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-200 tabular-nums">
                          ×{entry.occurrences}
                        </span>
                      )}
                    </div>

                    <div className="text-[11px] font-mono text-[#71717a] shrink-0">
                      {formatLogDate(entry.last_seen_at)}
                    </div>
                  </div>

                  <p className="text-xs font-medium text-white break-words">
                    {entry.message}
                  </p>

                  {entry.sql_preview && (
                    <div className="rounded-lg border border-[#1f1f26] bg-[#050507] px-3 py-2 font-mono text-[11px] text-zinc-300 break-all">
                      SQL: {entry.sql_preview}
                    </div>
                  )}

                  {entry.stack_preview && (
                    <p className="font-mono text-[10px] text-zinc-500 break-all">
                      {entry.stack_preview}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
