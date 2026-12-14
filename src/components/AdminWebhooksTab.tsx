import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  RefreshCw,
  Save,
  Send,
  ShieldAlert,
  Ticket,
  Users,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import type { DiscordWebhookSettings } from '../types';

interface AdminWebhooksTabProps {
  token: string;
}

const DEFAULT_SETTINGS: DiscordWebhookSettings = {
  enabled: false,
  default_webhook_url: '',
  applications_webhook_url: '',
  tickets_webhook_url: '',
  sanctions_webhook_url: '',
  notify_applications: true,
  notify_tickets: true,
  notify_sanctions: true,
};

export function AdminWebhooksTab({ token }: AdminWebhooksTabProps) {
  const [settings, setSettings] = useState<DiscordWebhookSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingCategory, setTestingCategory] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ settings: DiscordWebhookSettings }>('/api/admin/webhooks', {
        token,
      });
      setSettings(res.settings || DEFAULT_SETTINGS);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de charger la configuration des webhooks Discord.'
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const res = await apiFetch<{ message: string; settings: DiscordWebhookSettings }>(
        '/api/admin/webhooks',
        {
          method: 'PUT',
          token,
          body: settings,
        }
      );
      setSettings(res.settings);
      setSuccess(res.message);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Erreur lors de la sauvegarde des webhooks Discord.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (
    category: 'default' | 'applications' | 'tickets' | 'sanctions',
    overrideUrl: string
  ) => {
    setError(null);
    setSuccess(null);
    setTestingCategory(category);
    try {
      const resolvedUrl = (overrideUrl || settings.default_webhook_url || '').trim();
      const res = await apiFetch<{ message: string }>('/api/admin/webhooks/test', {
        method: 'POST',
        token,
        body: {
          category,
          webhook_url: resolvedUrl,
        },
      });
      setSuccess(res.message);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible d’envoyer le message de test sur Discord.'
      );
    } finally {
      setTestingCategory(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Bell className="w-4 h-4 text-[#d97706]" />
            Webhooks Discord automatiques
          </div>
          <p className="text-xs text-[#a1a1aa]">
            Recevez automatiquement une notification embed sur vos salons Discord lors des
            nouvelles candidatures, tickets et sanctions/contestations.
          </p>
        </div>

        <button
          type="button"
          onClick={loadSettings}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] px-3.5 py-2 text-xs font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white transition-colors cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualiser
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-8 text-center text-xs text-[#a1a1aa]">
          Chargement de la configuration Discord...
        </div>
      ) : (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 sm:p-6 space-y-6"
        >
          {/* Global Toggle & Default Webhook */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#1f1f26]">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Activation globale des notifications Discord
              </h3>
              <p className="text-xs text-[#a1a1aa] mt-0.5">
                Désactivez temporairement sans perdre vos URLs configurées ci-dessous.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSettings((prev) => ({ ...prev, enabled: !prev.enabled }))}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors cursor-pointer self-start sm:self-auto ${
                settings.enabled
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-zinc-700 bg-[#121216] text-[#a1a1aa]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  settings.enabled ? 'bg-emerald-400' : 'bg-zinc-500'
                }`}
              />
              {settings.enabled ? 'Webhooks activés' : 'Webhooks désactivés'}
            </button>
          </div>

          {/* Default Webhook */}
          <div className="space-y-2">
            <label
              htmlFor="webhook-default-url"
              className="block text-xs font-semibold text-white"
            >
              Webhook par défaut (utilisé si un canal spécifique est vide)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="webhook-default-url"
                type="url"
                value={settings.default_webhook_url}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, default_webhook_url: e.target.value }))
                }
                placeholder="https://discord.com/api/webhooks/..."
                className="flex-1 rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
              />
              <button
                type="button"
                disabled={testingCategory !== null}
                onClick={() => handleTest('default', settings.default_webhook_url)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] hover:border-amber-600/50 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5 text-[#d97706]" />
                {testingCategory === 'default' ? 'Test...' : 'Tester le webhook'}
              </button>
            </div>
          </div>

          {/* Per-category Channels */}
          <div className="grid grid-cols-1 gap-4 pt-2 border-t border-[#1f1f26]">
            {/* Applications */}
            <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#d97706]" />
                  <div>
                    <p className="text-xs font-semibold text-white">Candidatures</p>
                    <p className="text-[11px] text-[#71717a]">
                      Nouvelles candidatures et contestations de refus
                    </p>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-[#e4e4e7] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.notify_applications}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        notify_applications: e.target.checked,
                      }))
                    }
                    className="accent-amber-600 cursor-pointer"
                  />
                  Actif
                </label>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={settings.applications_webhook_url}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      applications_webhook_url: e.target.value,
                    }))
                  }
                  placeholder="Salon dédié Candidatures (optionnel — sinon webhook par défaut)"
                  className="flex-1 rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={testingCategory !== null}
                  onClick={() => handleTest('applications', settings.applications_webhook_url)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] hover:border-amber-600/50 px-3 py-2 text-xs font-medium text-[#e4e4e7] disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Send className="w-3 h-3 text-[#d97706]" />
                  {testingCategory === 'applications' ? 'Test...' : 'Tester'}
                </button>
              </div>
            </div>

            {/* Tickets */}
            <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Ticket className="w-4 h-4 text-sky-400" />
                  <div>
                    <p className="text-xs font-semibold text-white">Tickets Support</p>
                    <p className="text-[11px] text-[#71717a]">
                      Nouveaux tickets ouverts et réponses des joueurs
                    </p>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-[#e4e4e7] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.notify_tickets}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        notify_tickets: e.target.checked,
                      }))
                    }
                    className="accent-amber-600 cursor-pointer"
                  />
                  Actif
                </label>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={settings.tickets_webhook_url}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      tickets_webhook_url: e.target.value,
                    }))
                  }
                  placeholder="Salon dédié Tickets (optionnel — sinon webhook par défaut)"
                  className="flex-1 rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={testingCategory !== null}
                  onClick={() => handleTest('tickets', settings.tickets_webhook_url)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] hover:border-amber-600/50 px-3 py-2 text-xs font-medium text-[#e4e4e7] disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Send className="w-3 h-3 text-[#d97706]" />
                  {testingCategory === 'tickets' ? 'Test...' : 'Tester'}
                </button>
              </div>
            </div>

            {/* Sanctions */}
            <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-400" />
                  <div>
                    <p className="text-xs font-semibold text-white">
                      Sanctions &amp; Contestations
                    </p>
                    <p className="text-[11px] text-[#71717a]">
                      Avertissements, suspensions, levées et contestations de sanctions
                    </p>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-[#e4e4e7] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.notify_sanctions}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        notify_sanctions: e.target.checked,
                      }))
                    }
                    className="accent-amber-600 cursor-pointer"
                  />
                  Actif
                </label>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={settings.sanctions_webhook_url}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      sanctions_webhook_url: e.target.value,
                    }))
                  }
                  placeholder="Salon dédié Sanctions (optionnel — sinon webhook par défaut)"
                  className="flex-1 rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={testingCategory !== null}
                  onClick={() => handleTest('sanctions', settings.sanctions_webhook_url)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] hover:border-amber-600/50 px-3 py-2 text-xs font-medium text-[#e4e4e7] disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Send className="w-3 h-3 text-[#d97706]" />
                  {testingCategory === 'sanctions' ? 'Test...' : 'Tester'}
                </button>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-[#1f1f26]">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-5 py-2.5 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Enregistrement...' : 'Enregistrer la configuration'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
