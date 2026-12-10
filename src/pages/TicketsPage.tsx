import { ArrowRight, CheckCircle2, Lock, ShieldCheck, Ticket } from 'lucide-react';
import { TICKET_CATEGORIES } from '../components/PlayerTicketsPanel';
import type { PageRoute, UserProfile } from '../types';

interface TicketsPageProps {
  user: UserProfile | null;
  onRequireAuthForTickets: () => void;
  onNavigate: (route: PageRoute) => void;
}

export function TicketsPage({
  user,
  onRequireAuthForTickets,
  onNavigate,
}: TicketsPageProps) {
  const handleGoToAccountTickets = () => {
    onRequireAuthForTickets();
    onNavigate('/espace-joueur');
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16 space-y-12">
      <div className="max-w-2xl space-y-3 pb-8 border-b border-[#1f1f26]">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d97706]">
          Support Nocturna Roleplay
        </p>
        <h1
          className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white"
          style={{ textWrap: 'balance' }}
        >
          Nous contacter par ticket
        </h1>
        <p className="text-sm sm:text-base text-[#a1a1aa] leading-relaxed">
          Toutes vos demandes d’assistance, signalements ou questions s’ouvrent directement depuis
          l’onglet « Mes tickets » de votre Espace Joueur pour un suivi rapide et centralisé.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Orientation info & supported categories */}
        <div className="lg:col-span-5 surface-panel rounded-2xl p-6 sm:p-7 space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#d97706]">
              Catégories prises en charge
            </p>
            <ul className="space-y-2.5 text-sm text-[#e4e4e7]">
              {TICKET_CATEGORIES.map((cat) => (
                <li key={cat} className="flex items-center gap-2.5">
                  <Ticket className="w-3.5 h-3.5 text-[#d97706] shrink-0" />
                  <span>{cat}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-6 border-t border-[#1f1f26] space-y-3.5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white">
              Comment contacter le staff ?
            </p>
            <ol className="space-y-3 text-sm text-[#a1a1aa]">
              <li className="flex items-start gap-3">
                <span className="font-mono text-xs font-semibold text-[#d97706] tabular-nums mt-0.5">
                  01.
                </span>
                <span>Connectez-vous ou créez votre compte dans l’Espace Joueur.</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-mono text-xs font-semibold text-[#d97706] tabular-nums mt-0.5">
                  02.
                </span>
                <span>Ouvrez l’onglet « Mes tickets » puis cliquez sur « Nouveau ticket ».</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-mono text-xs font-semibold text-[#d97706] tabular-nums mt-0.5">
                  03.
                </span>
                <span>Consultez les réponses de l’équipe en direct sous 24 heures.</span>
              </li>
            </ol>
          </div>
        </div>

        {/* Direction card to Mon compte -> Mes tickets */}
        <div className="lg:col-span-7 surface-panel rounded-2xl p-8 sm:p-10 space-y-6">

          <div className="relative flex h-12 w-12 items-center justify-center rounded-xl border border-amber-700/35 bg-amber-600/10 text-[#d97706]">
            {user ? <ShieldCheck className="w-6 h-6" /> : <Lock className="w-5 h-5" />}
          </div>

          {user ? (
            <div className="relative space-y-3">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Connecté en tant que {user.pseudo}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                Ouvrir un ticket dans votre compte
              </h2>
              <p className="text-sm sm:text-base text-[#a1a1aa] leading-relaxed">
                Les tickets s’ouvrent et se gèrent exclusivement depuis votre Espace Joueur.
                Accédez directement à votre onglet « Mes tickets » pour créer une nouvelle demande ou
                suivre les échanges avec le staff.
              </p>
            </div>
          ) : (
            <div className="relative space-y-3">
              <p className="text-xs font-semibold text-[#d97706]">Espace Joueur requis</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                Connectez-vous pour ouvrir un ticket
              </h2>
              <p className="text-sm sm:text-base text-[#a1a1aa] leading-relaxed">
                Les tickets sont rattachés à votre compte Nocturna Roleplay. Connectez-vous ou
                inscrivez-vous pour accéder à l’onglet « Mes tickets » et contacter notre équipe.
              </p>
            </div>
          )}

          <div className="relative pt-5 border-t border-[#1f1f26] grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-white">Échanges centralisés</p>
              <p className="text-xs text-[#a1a1aa] leading-relaxed">
                Historique complet de vos messages et statuts (Ouvert, En cours, Répondu, Fermé).
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-white">Prise en charge sous 24h</p>
              <p className="text-xs text-[#a1a1aa] leading-relaxed">
                Traitement direct par l’administration dans votre compte, sans dépendre des e-mails.
              </p>
            </div>
          </div>

          <div className="relative flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleGoToAccountTickets}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-500 px-6 py-3 text-sm font-semibold text-[#050507] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] transition-colors duration-150 cursor-pointer"
            >
              {user ? 'Accéder à « Mes tickets »' : 'Se connecter pour ouvrir un ticket'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
