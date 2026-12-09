import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Lock, Send } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import type { Offer, PageRoute, UserProfile } from '../types';

interface OffersPageProps {
  user: UserProfile | null;
  token: string | null;
  preselectedOfferId: string | null;
  onSelectOfferForAuth: (offerId: string) => void;
  onNavigate: (route: PageRoute) => void;
}

export function OffersPage({
  user,
  token,
  preselectedOfferId,
  onSelectOfferForAuth,
  onNavigate,
}: OffersPageProps) {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loadingOffers, setLoadingOffers] = useState(true);
  const [offersError, setOffersError] = useState<string | null>(null);
  const [selectedOffer, setSelectedOffer] = useState<Offer | null>(null);

  // Application form fields — Profile (non-scored)
  const [age, setAge] = useState('');
  const [discord, setDiscord] = useState('');
  const [hasMicrophone, setHasMicrophone] = useState('');
  const [wasStaffBefore, setWasStaffBefore] = useState('');
  const [experience, setExperience] = useState('');

  // Application form fields — 6 Scored Open & Situational Questions (/100)
  const [availability, setAvailability] = useState('');
  const [whyAetheria, setWhyAetheria] = useState('');
  const [motivation, setMotivation] = useState('');
  const [conflictSituation, setConflictSituation] = useState('');
  const [impartialitySituation, setImpartialitySituation] = useState('');
  const [urgencySituation, setUrgencySituation] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingOffers(true);
    apiFetch<{ offers: Offer[] }>('/api/offers')
      .then((res) => {
        if (!active) return;
        setOffers(res.offers);
        if (preselectedOfferId) {
          const found = res.offers.find((o) => o.id === preselectedOfferId);
          if (found) setSelectedOffer(found);
        }
      })
      .catch((err) => {
        if (!active) return;
        setOffersError(err instanceof Error ? err.message : 'Erreur de chargement des postes.');
      })
      .finally(() => {
        if (active) setLoadingOffers(false);
      });
    return () => {
      active = false;
    };
  }, [preselectedOfferId]);

  const handleOpenOffer = (offer: Offer) => {
    setSelectedOffer(offer);
    setSubmitError(null);
    setSubmitSuccess(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToOffers = () => {
    setSelectedOffer(null);
    setSubmitError(null);
    setSubmitSuccess(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOffer || !token) return;
    setSubmitError(null);
    setSubmitting(true);

    try {
      const res = await apiFetch<{ message: string }>('/api/applications', {
        method: 'POST',
        token,
        body: {
          position: selectedOffer.title,
          age: age.trim() ? Number(age) : null,
          discord: discord.trim(),
          has_microphone: hasMicrophone,
          was_staff_before: wasStaffBefore,
          experience: experience.trim(),
          availability: availability.trim(),
          why_aetheria: whyAetheria.trim(),
          motivation: motivation.trim(),
          conflict_situation: conflictSituation.trim(),
          impartiality_situation: impartialitySituation.trim(),
          urgency_situation: urgencySituation.trim(),
        },
      });
      setSubmitSuccess(res.message);
      setAge('');
      setDiscord('');
      setHasMicrophone('');
      setWasStaffBefore('');
      setExperience('');
      setAvailability('');
      setWhyAetheria('');
      setMotivation('');
      setConflictSituation('');
      setImpartialitySituation('');
      setUrgencySituation('');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setSubmitError(
        err instanceof ApiError ? err.message : "Impossible d'envoyer votre candidature."
      );
    } finally {
      setSubmitting(false);
    }
  };

  // --- Inline Application View (Header & Footer remain visible) ---
  if (selectedOffer) {
    return (
      <div className="mx-auto max-w-3xl px-4 sm:px-6 py-10 sm:py-14 space-y-6">
        <button
          type="button"
          onClick={handleBackToOffers}
          className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-[#121216] px-4 py-2 text-xs font-semibold text-[#e4e4e7] hover:border-zinc-700 hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Retour aux postes
        </button>

        <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-6 sm:p-8 space-y-6">
          <div className="pb-5 border-b border-[#1f1f26] space-y-2">
            <span className="inline-block rounded-md border border-amber-700/35 bg-amber-600/10 px-2.5 py-0.5 text-xs font-medium text-[#d97706]">
              Recrutement ouvert
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Candidature — {selectedOffer.title}
            </h1>
            <p className="text-sm text-[#a1a1aa] leading-relaxed">{selectedOffer.summary}</p>
          </div>

          {!user || !token ? (
            <div className="py-8 space-y-5 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-amber-700/35 bg-amber-600/10 text-[#d97706]">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-2 max-w-md mx-auto">
                <h2 className="font-display text-lg font-semibold text-white">
                  Connexion requise pour postuler
                </h2>
                <p className="text-sm text-[#a1a1aa] leading-relaxed">
                  Vous devez être connecté à votre Espace Joueur vérifié afin de déposer une
                  candidature pour le poste de{' '}
                  <strong className="text-white">{selectedOffer.title}</strong>. Votre pseudo et
                  votre e-mail seront pré-remplis automatiquement.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onSelectOfferForAuth(selectedOffer.id);
                    onNavigate('/espace-joueur');
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 px-5 py-2.5 text-sm font-semibold text-[#050507] transition-colors duration-200 cursor-pointer"
                >
                  Se connecter / S’inscrire
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleBackToOffers}
                  className="rounded-xl border border-zinc-800 bg-[#121216] px-4 py-2.5 text-sm font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white cursor-pointer"
                >
                  Retour aux postes
                </button>
              </div>
            </div>
          ) : submitSuccess ? (
            <div className="py-8 space-y-5 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-2 max-w-md mx-auto">
                <h2 className="font-display text-xl font-semibold text-white">
                  Candidature envoyée
                </h2>
                <p className="text-sm text-[#a1a1aa]">{submitSuccess}</p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('/espace-joueur')}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 px-5 py-2.5 text-sm font-semibold text-[#050507] transition-colors duration-200 cursor-pointer"
                >
                  Suivre mes candidatures
                </button>
                <button
                  type="button"
                  onClick={handleBackToOffers}
                  className="rounded-xl border border-zinc-800 bg-[#121216] px-4 py-2.5 text-sm font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white cursor-pointer"
                >
                  Retour aux postes
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitApplication} className="space-y-6">
              {submitError && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                  {submitError}
                </div>
              )}

              {/* 1. Informations de profil (non notées — 0 pt) */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#1f1f26]">
                  <h2 className="text-sm font-semibold text-white">
                    1. Informations de profil
                  </h2>
                  <span className="text-[11px] text-[#a1a1aa]">
                    Informatif uniquement (non noté, égalité débutants / anciens staffs)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#a1a1aa]">
                      Pseudo (compte connecté)
                    </label>
                    <input
                      type="text"
                      value={user.pseudo}
                      readOnly
                      className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-neutral-300 cursor-not-allowed"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#a1a1aa]">
                      E-mail (compte connecté)
                    </label>
                    <input
                      type="email"
                      value={user.email}
                      readOnly
                      className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-neutral-300 cursor-not-allowed"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-neutral-300">
                      Poste visé
                    </label>
                    <input
                      type="text"
                      value={selectedOffer.title}
                      readOnly
                      className="w-full rounded-xl border border-amber-700/40 bg-[#050507] px-3.5 py-2.5 text-sm font-semibold text-[#d97706]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="app-age" className="block text-xs font-medium text-neutral-300">
                      Âge *
                    </label>
                    <input
                      id="app-age"
                      type="number"
                      min={13}
                      max={99}
                      required
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      placeholder="Ex : 20"
                      className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="app-discord" className="block text-xs font-medium text-neutral-300">
                      Identifiant Discord *
                    </label>
                    <input
                      id="app-discord"
                      type="text"
                      required
                      value={discord}
                      onChange={(e) => setDiscord(e.target.value)}
                      placeholder="Ex : pseudo"
                      className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="app-mic" className="block text-xs font-medium text-neutral-300">
                      Microphone fonctionnel ? *
                    </label>
                    <select
                      id="app-mic"
                      required
                      value={hasMicrophone}
                      onChange={(e) => setHasMicrophone(e.target.value)}
                      className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white focus:border-amber-600 focus:outline-none"
                    >
                      <option value="">Sélectionner Oui ou Non</option>
                      <option value="Oui">Oui</option>
                      <option value="Non">Non</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="app-was-staff" className="block text-xs font-medium text-neutral-300">
                      Déjà été staff sur un serveur ? *
                    </label>
                    <select
                      id="app-was-staff"
                      required
                      value={wasStaffBefore}
                      onChange={(e) => setWasStaffBefore(e.target.value)}
                      className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white focus:border-amber-600 focus:outline-none"
                    >
                      <option value="">Sélectionner Oui ou Non</option>
                      <option value="Oui">Oui</option>
                      <option value="Non">Non</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="app-experience" className="block text-xs font-medium text-neutral-300">
                    Expérience Staff (à titre informatif, non noté) *
                  </label>
                  <textarea
                    id="app-experience"
                    rows={3}
                    required
                    minLength={3}
                    value={experience}
                    onChange={(e) => setExperience(e.target.value)}
                    placeholder="Expliquez vos éventuelles expériences passées (serveurs, grade, durée), ou indiquez « Aucune expérience » si vous débutez..."
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                  />
                </div>
              </div>

              {/* 2. Questions ouvertes & Mises en situation (notées sur 100 points) */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#1f1f26]">
                  <h2 className="text-sm font-semibold text-white">
                    2. Questions ouvertes & Mises en situation
                  </h2>
                  <span className="text-[11px] font-medium text-[#d97706]">
                    Évaluées équitablement sur 100 points (seuil : 70/100)
                  </span>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="app-availability" className="block text-xs font-medium text-neutral-300">
                    1. Disponibilités & Investissement (horaires et présence par semaine) *
                  </label>
                  <input
                    id="app-availability"
                    type="text"
                    required
                    value={availability}
                    onChange={(e) => setAvailability(e.target.value)}
                    placeholder="Ex : 12h à 15h par semaine (soirs 19h–23h et week-ends)"
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="app-why-aetheria" className="block text-xs font-medium text-neutral-300">
                    2. Pourquoi Aetheria RP ? (intérêt et connaissance du serveur) *
                  </label>
                  <textarea
                    id="app-why-aetheria"
                    rows={3}
                    required
                    minLength={10}
                    value={whyAetheria}
                    onChange={(e) => setWhyAetheria(e.target.value)}
                    placeholder="Expliquez pourquoi vous souhaitez vous investir sur Aetheria RP plutôt qu'ailleurs..."
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="app-motivation" className="block text-xs font-medium text-neutral-300">
                    3. Motivation générale (minimum 20 caractères) *
                  </label>
                  <textarea
                    id="app-motivation"
                    rows={4}
                    required
                    minLength={20}
                    value={motivation}
                    onChange={(e) => setMotivation(e.target.value)}
                    placeholder="Présentez votre motivation, votre sérieux et ce que vous souhaitez apporter à la communauté..."
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="app-conflict" className="block text-xs font-medium text-neutral-300">
                    4. Mise en situation 1 (Conflit joueurs) : Deux joueurs s’insultent en ticket ou en jeu, comment réagis-tu ? *
                  </label>
                  <textarea
                    id="app-conflict"
                    rows={3}
                    required
                    minLength={10}
                    value={conflictSituation}
                    onChange={(e) => setConflictSituation(e.target.value)}
                    placeholder="Décrivez votre attitude, votre méthode d’écoute et les actions concrètes à entreprendre..."
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="app-impartiality" className="block text-xs font-medium text-neutral-300">
                    5. Mise en situation 2 (Impartialité) : Un joueur conteste une sanction ou est un ami proche à toi qui a enfreint une règle, que fais-tu ? *
                  </label>
                  <textarea
                    id="app-impartiality"
                    rows={3}
                    required
                    minLength={10}
                    value={impartialitySituation}
                    onChange={(e) => setImpartialitySituation(e.target.value)}
                    placeholder="Expliquez comment vous garantissez la neutralité et le respect strict du règlement..."
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="app-urgency" className="block text-xs font-medium text-neutral-300">
                    6. Mise en situation 3 (Gestion de l’urgence) : Plusieurs tickets arrivent en même temps et tu es seul connecté en staff, comment gères-tu la situation ? *
                  </label>
                  <textarea
                    id="app-urgency"
                    rows={3}
                    required
                    minLength={10}
                    value={urgencySituation}
                    onChange={(e) => setUrgencySituation(e.target.value)}
                    placeholder="Décrivez votre organisation, vos priorités et votre communication envers les joueurs..."
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#1f1f26] flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleBackToOffers}
                  className="rounded-xl border border-zinc-800 bg-[#121216] px-4 py-2.5 text-sm font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 px-5 py-2.5 text-sm font-semibold text-[#050507] disabled:opacity-50 transition-colors duration-200 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {submitting ? 'Envoi en cours...' : 'Envoyer ma candidature'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  // --- Clean, Uncluttered Job Cards Grid ---
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16 space-y-12">
      {/* Header */}
      <div className="max-w-2xl space-y-3">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d97706]">
          Nous rejoindre · Recrutement Aetheria RP
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
          Rejoindre l’équipe du serveur
        </h1>
        <p className="text-sm sm:text-base text-[#a1a1aa] leading-relaxed">
          Choisissez le poste correspondant à votre profil pour remplir le formulaire de candidature.
          La connexion à votre Espace Joueur est requise pour postuler.
        </p>
      </div>

      {/* Loading / Error / Grid */}
      {loadingOffers ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-52 rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] animate-pulse p-6"
            />
          ))}
        </div>
      ) : offersError ? (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-200">
          {offersError}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {offers.map((offer) => (
            <article
              key={offer.id}
              className="flex flex-col justify-between rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-6 sm:p-7 hover:border-amber-700/50 transition-colors"
            >
              <div className="space-y-3.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-block rounded-md border border-amber-700/35 bg-amber-600/10 px-2.5 py-0.5 text-xs font-medium text-[#d97706]">
                    Recrutement ouvert
                  </span>
                </div>

                <h2 className="font-display text-2xl font-bold text-white">{offer.title}</h2>

                <p className="text-sm text-[#a1a1aa] leading-relaxed line-clamp-3">
                  {offer.summary}
                </p>
              </div>

              <div className="pt-6 mt-6 border-t border-[#1f1f26] flex items-center justify-between gap-4">
                <span className="text-xs text-[#a1a1aa]">
                  {user ? `Connecté : ${user.pseudo}` : 'Connexion requise'}
                </span>
                <button
                  type="button"
                  onClick={() => handleOpenOffer(offer)}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Postuler
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
