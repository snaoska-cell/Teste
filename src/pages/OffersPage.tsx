import { useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, Lock, Send } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import {
  PART_A_CRITERIA,
  PART_B_CRITERIA,
  SCORING_CRITERIA,
  type ScoringCriterionKey,
} from '../lib/scoring';
import type { Offer, PageRoute, UserProfile } from '../types';

interface OffersPageProps {
  user: UserProfile | null;
  token: string | null;
  preselectedOfferId: string | null;
  onSelectOfferForAuth: (offerId: string) => void;
  onNavigate: (route: PageRoute) => void;
}

type QuestionAnswersMap = Record<ScoringCriterionKey, string>;

function createEmptyAnswers(): QuestionAnswersMap {
  return Object.fromEntries(SCORING_CRITERIA.map((c) => [c.key, ''])) as QuestionAnswersMap;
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

  // 1. Informations de profil (non notées — 0 point)
  const [age, setAge] = useState('');
  const [discord, setDiscord] = useState('');
  const [hasMicrophone, setHasMicrophone] = useState('');
  const [availability, setAvailability] = useState('');
  const [wasStaffBefore, setWasStaffBefore] = useState('');
  const [experience, setExperience] = useState('');

  // 2 & 3. 20 questions notées (0 à 5 points chacune = 100 points)
  const [answers, setAnswers] = useState<QuestionAnswersMap>(() => createEmptyAnswers());

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingOffers(true);
    apiFetch<{ offers: Offer[] }>('/api/offers', { token })
      .then((res) => {
        if (!active) return;
        setOffers(res.offers);
        setSelectedOffer((prev) => {
          if (prev) {
            return res.offers.find((o) => o.id === prev.id) || prev;
          }
          if (preselectedOfferId) {
            return res.offers.find((o) => o.id === preselectedOfferId) || null;
          }
          return null;
        });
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
  }, [preselectedOfferId, token]);

  const handleOpenOffer = (offer: Offer) => {
    if (!offer.is_open) return;
    if (offer.eligibility && !offer.eligibility.eligible) return;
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

  const handleAnswerChange = (key: ScoringCriterionKey, value: string) => {
    setAnswers((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOffer || !token) return;
    setSubmitError(null);
    setSubmitting(true);

    const trimmedAnswers = Object.fromEntries(
      SCORING_CRITERIA.map((c) => [c.key, answers[c.key].trim()])
    ) as QuestionAnswersMap;

    try {
      const res = await apiFetch<{ message: string }>('/api/applications', {
        method: 'POST',
        token,
        body: {
          position: selectedOffer.title,
          age: age.trim() ? Number(age) : null,
          discord: discord.trim(),
          has_microphone: hasMicrophone,
          availability: availability.trim(),
          was_staff_before: wasStaffBefore,
          experience: experience.trim(),
          ...trimmedAnswers,
        },
      });
      setSubmitSuccess(res.message);
      setOffers((prev) =>
        prev.map((o) =>
          o.id === selectedOffer.id
            ? {
                ...o,
                eligibility: {
                  eligible: false,
                  reason: 'pending',
                  message: `Vous avez déjà une candidature en cours d’examen pour le poste « ${selectedOffer.title} ». Veuillez attendre la réponse de notre équipe.`,
                },
              }
            : o
        )
      );
      setAge('');
      setDiscord('');
      setHasMicrophone('');
      setAvailability('');
      setWasStaffBefore('');
      setExperience('');
      setAnswers(createEmptyAnswers());
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setSubmitError(
        err instanceof ApiError ? err.message : "Impossible d'envoyer votre candidature."
      );
    } finally {
      setSubmitting(false);
    }
  };

  // --- Inline Application View ---
  if (selectedOffer) {
    return (
      <div className="mx-auto max-w-3xl px-4 sm:px-6 py-10 sm:py-14 space-y-6">
        <button
          type="button"
          onClick={handleBackToOffers}
          className="inline-flex items-center gap-2 rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-4 py-2 text-xs font-semibold text-[#e4e4e7] hover:border-amber-700/45 hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Retour aux postes
        </button>

        <div className="surface-panel rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="pb-5 border-b border-[#1f1f26] space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className={selectedOffer.is_open ? 'text-emerald-400' : 'text-rose-400'}>
                {selectedOffer.is_open ? 'Recrutement ouvert' : 'Recrutement fermé'}
              </span>
              <span className="text-[#a1a1aa]" aria-hidden="true">·</span>
              <span className="text-[#d97706]">{selectedOffer.department}</span>
              <span className="text-[#a1a1aa]" aria-hidden="true">·</span>
              <span className="text-[#a1a1aa]">{selectedOffer.slots}</span>
              {selectedOffer.commitment?.trim() && (
                <>
                  <span className="text-[#a1a1aa]" aria-hidden="true">·</span>
                  <span className="text-neutral-300">{selectedOffer.commitment}</span>
                </>
              )}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Candidature — {selectedOffer.title}
            </h1>
          </div>

          {!selectedOffer.is_open ? (
            <div className="py-8 space-y-5 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-400">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-2 max-w-md mx-auto">
                <h2 className="font-display text-lg font-semibold text-white">
                  Recrutement actuellement fermé
                </h2>
                <p className="text-sm text-[#a1a1aa] leading-relaxed">
                  Les candidatures pour le poste de{' '}
                  <strong className="text-white">{selectedOffer.title}</strong> sont fermées par
                  l’administration pour le moment.
                </p>
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleBackToOffers}
                  className="rounded-xl border border-[#1f1f26] bg-[#121216] px-4 py-2.5 text-sm font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white cursor-pointer"
                >
                  Retour aux postes
                </button>
              </div>
            </div>
          ) : !user || !token ? (
            <div className="py-8 space-y-5 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-amber-700/35 bg-amber-600/10 text-[#d97706]">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-2 max-w-md mx-auto">
                <h2 className="font-display text-lg font-semibold text-white">
                  Connexion requise pour postuler
                </h2>
                <p className="text-sm text-[#a1a1aa] leading-relaxed">
                  Vous devez être connecté à votre Espace Membre vérifié afin de déposer une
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
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-500 px-5 py-2.5 text-sm font-semibold text-[#050507] transition-colors duration-150 cursor-pointer"
                >
                  Se connecter / S’inscrire
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleBackToOffers}
                  className="rounded-xl border border-[#1f1f26] bg-[#121216] px-4 py-2.5 text-sm font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white cursor-pointer"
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
              <div className="mx-auto max-w-lg rounded-xl border border-yellow-500/45 bg-yellow-500/10 px-4 py-3.5 text-left text-xs text-yellow-100 flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Inutile de contacter le staff en privé, sur les salons ou par ticket : toutes les
                  candidatures sont étudiées et traitées par notre équipe. Suivez l’avancement
                  directement depuis votre Espace Membre.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('/espace-joueur')}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-500 px-5 py-2.5 text-sm font-semibold text-[#050507] transition-colors duration-150 cursor-pointer"
                >
                  Suivre mes candidatures
                </button>
                <button
                  type="button"
                  onClick={handleBackToOffers}
                  className="rounded-xl border border-[#1f1f26] bg-[#121216] px-4 py-2.5 text-sm font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white cursor-pointer"
                >
                  Retour aux postes
                </button>
              </div>
            </div>
          ) : selectedOffer.eligibility && !selectedOffer.eligibility.eligible ? (
            <div className="py-8 space-y-5 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-amber-700/35 bg-amber-600/10 text-[#d97706]">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-2 max-w-lg mx-auto">
                <h2 className="font-display text-lg font-semibold text-white">
                  {selectedOffer.eligibility.reason === 'accepted'
                    ? 'Candidature déjà acceptée'
                    : selectedOffer.eligibility.reason === 'cooldown'
                      ? `Nouvelle candidature disponible dans ${selectedOffer.eligibility.remaining_days ?? 10} jour${(selectedOffer.eligibility.remaining_days ?? 10) > 1 ? 's' : ''}`
                      : 'Candidature déjà en attente'}
                </h2>
                <p className="text-sm text-[#a1a1aa] leading-relaxed">
                  {selectedOffer.eligibility.message}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('/espace-joueur')}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-500 px-5 py-2.5 text-sm font-semibold text-[#050507] transition-colors duration-150 cursor-pointer"
                >
                  Suivre mes candidatures
                </button>
                <button
                  type="button"
                  onClick={handleBackToOffers}
                  className="rounded-xl border border-[#1f1f26] bg-[#121216] px-4 py-2.5 text-sm font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white cursor-pointer"
                >
                  Retour aux postes
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitApplication} className="space-y-8">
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
                    Informatif uniquement (non noté — 0 point)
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
                  <label htmlFor="app-availability" className="block text-xs font-medium text-neutral-300">
                    Disponibilités (horaires et présence par semaine, non noté) *
                  </label>
                  <input
                    id="app-availability"
                    type="text"
                    required
                    minLength={2}
                    maxLength={500}
                    value={availability}
                    onChange={(e) => setAvailability(e.target.value)}
                    placeholder="Ex : 12h à 15h par semaine (soirs 19h–23h et week-ends)"
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                  />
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
                    maxLength={2000}
                    value={experience}
                    onChange={(e) => setExperience(e.target.value)}
                    placeholder="Expliquez vos éventuelles expériences passées (serveurs, grade, durée), ou indiquez « Aucune expérience » si vous débutez..."
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                  />
                </div>
              </div>

              {/* 2. Partie A — 10 Questions de Motivation & Personnalité (50 points) */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#1f1f26]">
                  <h2 className="text-sm font-semibold text-white">
                    Partie A — 10 Questions de Motivation &amp; Personnalité
                  </h2>
                  <span className="text-[11px] font-medium text-[#d97706]">
                    0 à 5 points par question (50 points)
                  </span>
                </div>

                <div className="space-y-4">
                  {PART_A_CRITERIA.map((criterion) => (
                    <div key={criterion.key} className="space-y-1.5">
                      <label
                        htmlFor={`app-${criterion.key}`}
                        className="block text-xs font-medium text-neutral-200 leading-relaxed"
                      >
                        <span className="font-semibold text-[#d97706]">
                          {criterion.number}. {criterion.shortTitle} :
                        </span>{' '}
                        {criterion.question} *
                      </label>
                      <textarea
                        id={`app-${criterion.key}`}
                        rows={3}
                        required
                        minLength={10}
                        maxLength={2000}
                        value={answers[criterion.key]}
                        onChange={(e) => handleAnswerChange(criterion.key, e.target.value)}
                        placeholder={criterion.placeholder}
                        className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* 3. Partie B — 10 Mises en situation concrètes (50 points) */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#1f1f26]">
                  <h2 className="text-sm font-semibold text-white">
                    Partie B — 10 Mises en situation concrètes
                  </h2>
                  <span className="text-[11px] font-medium text-[#d97706]">
                    0 à 5 points par question (50 points · Total /100)
                  </span>
                </div>

                <div className="space-y-4">
                  {PART_B_CRITERIA.map((criterion) => (
                    <div key={criterion.key} className="space-y-1.5">
                      <label
                        htmlFor={`app-${criterion.key}`}
                        className="block text-xs font-medium text-neutral-200 leading-relaxed"
                      >
                        <span className="font-semibold text-[#d97706]">
                          {criterion.number}. {criterion.shortTitle} :
                        </span>{' '}
                        {criterion.question} *
                      </label>
                      <textarea
                        id={`app-${criterion.key}`}
                        rows={3}
                        required
                        minLength={10}
                        maxLength={2000}
                        value={answers[criterion.key]}
                        onChange={(e) => handleAnswerChange(criterion.key, e.target.value)}
                        placeholder={criterion.placeholder}
                        className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-yellow-500/45 bg-yellow-500/10 px-4 py-3.5 text-sm text-yellow-100 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-yellow-400 shrink-0 mt-0.5" />
                <div className="space-y-1 leading-relaxed">
                  <p className="font-semibold text-yellow-300 text-xs uppercase tracking-wider">
                    Inutile de relancer l’équipe
                  </p>
                  <p className="text-xs sm:text-sm text-yellow-100/95">
                    Merci de ne pas contacter le staff en privé, dans les salons ou par ticket au
                    sujet de votre candidature. Toutes les candidatures sont examinées et traitées
                    avec attention : la réponse apparaîtra directement dans votre Espace Membre.
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-[#1f1f26] flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleBackToOffers}
                  className="rounded-xl border border-[#1f1f26] bg-[#121216] px-4 py-2.5 text-sm font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-500 px-5 py-2.5 text-sm font-semibold text-[#050507] disabled:opacity-50 transition-colors duration-150 cursor-pointer"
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

  // --- Modern Recruitment Cards Grid ---
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16 space-y-12">
      {/* Header */}
      <div className="max-w-2xl space-y-3 pb-8 border-b border-white/[0.08]">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-400">
          Nous rejoindre · Recrutement Nocturna
        </p>
        <h1
          className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white"
          style={{ textWrap: 'balance' }}
        >
          Rejoindre l’équipe du serveur
        </h1>
        <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">
          Choisissez le poste correspondant à votre profil pour remplir le formulaire de candidature.
          La connexion à votre Espace Membre est requise pour postuler.
        </p>
      </div>

      {/* Loading / Error / Grid */}
      {loadingOffers ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-56 rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] animate-pulse p-6"
            />
          ))}
        </div>
      ) : offersError ? (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-200">
          {offersError}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {offers.map((offer, index) => {
            const elig = offer.eligibility;
            const isBlockedByEligibility = Boolean(offer.is_open && elig && !elig.eligible);
            return (
              <article
                key={offer.id}
                className="relative overflow-hidden surface-panel surface-panel-hover rounded-2xl p-6 sm:p-8 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2 text-[#a1a1aa]">
                      <span className="font-mono font-semibold text-[#d97706] tabular-nums">
                        0{index + 1}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{offer.department}</span>
                    </div>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                        offer.is_open
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400'
                          : 'border-rose-500/35 bg-rose-500/10 text-rose-400'
                      }`}
                    >
                      {offer.is_open ? 'Recrutement ouvert' : 'Recrutement fermé'}
                    </span>
                  </div>

                  <h2 className="font-display text-2xl font-bold text-white">{offer.title}</h2>

                  {offer.commitment?.trim() ? (
                    <p className="text-xs text-[#a1a1aa]">{offer.commitment}</p>
                  ) : null}

                  {isBlockedByEligibility && elig?.message && (
                    <p
                      className={`text-xs leading-relaxed pt-1 ${
                        elig.reason === 'accepted'
                          ? 'text-emerald-300'
                          : elig.reason === 'cooldown'
                            ? 'text-rose-300'
                            : 'text-amber-300'
                      }`}
                    >
                      {elig.message}
                    </p>
                  )}
                </div>

                <div className="pt-6 mt-6 border-t border-[#1f1f26] flex items-center justify-between gap-4">
                  <span className="text-xs text-[#a1a1aa]">
                    {!offer.is_open
                      ? 'Candidatures fermées'
                      : isBlockedByEligibility
                        ? elig?.reason === 'accepted'
                          ? 'Candidature acceptée'
                          : elig?.reason === 'cooldown'
                            ? `Disponible dans ${elig.remaining_days ?? 10} j`
                            : 'En attente de réponse'
                        : user
                          ? `Connecté : ${user.pseudo}`
                          : 'Connexion requise'}
                  </span>
                  {!offer.is_open ? (
                    <button
                      type="button"
                      disabled
                      className="inline-flex items-center gap-2 rounded-xl border border-[#1f1f26] bg-[#121216] px-4 py-2 text-xs font-semibold text-neutral-500 whitespace-nowrap shrink-0 cursor-not-allowed"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      Fermé
                    </button>
                  ) : isBlockedByEligibility ? (
                    <button
                      type="button"
                      disabled
                      className="inline-flex items-center gap-2 rounded-xl border border-[#1f1f26] bg-[#121216] px-4 py-2 text-xs font-semibold text-neutral-400 whitespace-nowrap shrink-0 cursor-not-allowed"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      {elig?.reason === 'accepted'
                        ? 'Acceptée'
                        : elig?.reason === 'cooldown'
                          ? `Attendre ${elig.remaining_days ?? 10}j`
                          : 'En attente'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleOpenOffer(offer)}
                      className="btn-primary-amber inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Postuler
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
