import { useCallback, useEffect, useState } from 'react';
import { History, RefreshCw, Search } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { StyledRoleText } from './StyledRoleText';
import type { AdminLogCategory, AdminLogEntry } from '../types';

interface AdminLogsTabProps {
  token: string;
}

const CATEGORY_OPTIONS: { value: '' | AdminLogCategory; label: string }[] = [
  { value: '', label: 'Toutes' },
  { value: 'applications', label: 'Candidatures' },
  { value: 'tickets', label: 'Tickets' },
  { value: 'rules', label: 'Règlement' },
  { value: 'players', label: 'Joueurs' },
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

function formatLogDate(dateStr?: string) {
  if (!dateStr) return '';
  const parsed = new Date(dateStr.replace(' ', 'T') + (dateStr.includes('T') ? '' : 'Z'));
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

export function AdminLogsTab({ token }: AdminLogsTabProps) {
  const [logs, setLogs] = useState<AdminLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<'' | AdminLogCategory>('');
  const [searchInput, setSearchInput] = useState('');

  const loadLogs = useCallback(
    async (selectedCategory = category, query = searchInput) => {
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
    [token, category, searchInput]
  );

  useEffect(() => {
    loadLogs(category, searchInput);
  }, [category, token]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadLogs(category, searchInput);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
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

      {/* Logs Feed */}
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
    </div>
  );
}
