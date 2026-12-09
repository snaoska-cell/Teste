import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Lock, Send, X } from 'lucide-react';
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

  // Application form fields
  const [age, setAge] = useState('');
  const [discord, setDiscord] = useState('');
  const [availability, setAvailability] = useState('');
  const [experience, setExperience] = useState('');
  const [motivation, setMotivation] = useState('');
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
        setOffersError(err instanceof Error ? err.message : 'Erreur de chargement des offres.');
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
  };

  const handleCloseModal = () => {
    setSelectedOffer(null);
    setSubmitError(null);
    setSubmitSuccess(null);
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
          availability: availability.trim(),
          experience: experience.trim(),
          motivation: motivation.trim(),
        },
      });
      setSubmitSuccess(res.message);
      setAge('');
      setDiscord('');
      setAvailability('');
      setExperience('');
      setMotivation('');
    } catch (err) {
      setSubmitError(
        err instanceof ApiError ? err.message : "Impossible d'envoyer votre candidature."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16 space-y-12">
      {/* Header */}
      <div className="max-w-2xl space-y-3">
        <p className="text-xs font-medium tracking-wider text-[#2dd4bf]">
          Recrutement Aetheria RP
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#f4f4f7]">
          Rejoindre l’équipe du serveur
        </h1>
        <p className="text-sm sm:text-base text-[#9898a8] leading-relaxed">
          Sélectionnez le poste correspondant à votre profil pour consulter les prérequis et
          déposer votre candidature. La connexion à votre Espace Joueur est requise pour postuler.
        </p>
      </div>

      {/* Loading / Error / Grid */}
      {loadingOffers ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-72 rounded-2xl border border-white/8 bg-[#16161e] animate-pulse p-6"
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
              className="flex flex-col justify-between rounded-2xl border border-white/8 bg-[#16161e] p-6 sm:p-7 hover:border-[#2dd4bf]/35 transition-colors"
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#9898a8]">
                  <span className="font-medium text-[#2dd4bf]">{offer.department}</span>
                  <span aria-hidden="true">·</span>
                  <span>{offer.commitment}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{offer.slots}</span>
                </div>

                <h2 className="font-display text-2xl font-bold text-[#f4f4f7]">{offer.title}</h2>

                <p className="text-sm text-[#b4b4c4] leading-relaxed">{offer.summary}</p>

                <div className="pt-2 space-y-2 border-t border-white/8">
                  <p className="text-xs font-semibold text-[#f4f4f7]">Prérequis principaux</p>
                  <ul className="space-y-1.5">
                    {offer.requirements.map((reqItem, idx) => (
                      <li
                        key={idx}
                        className="text-xs sm:text-sm text-[#9898a8] leading-snug flex items-start gap-2"
                      >
                        <span className="text-[#2dd4bf] select-none mt-0.5">—</span>
                        <span>{reqItem}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-6 mt-6 border-t border-white/8 flex items-center justify-between gap-4">
                <span className="text-xs text-[#848498]">
                  {user ? `Postuler en tant que ${user.pseudo}` : 'Connexion requise'}
                </span>
                <button
                  type="button"
                  onClick={() => handleOpenOffer(offer)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#2dd4bf] px-4 py-2 text-xs font-semibold text-[#081111] hover:bg-[#5eead4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Postuler
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Application Modal */}
      {selectedOffer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="application-modal-title"
        >
          <div className="relative w-full max-w-2xl rounded-2xl border border-white/12 bg-[#16161e] p-6 sm:p-8 my-8 shadow-2xl">
            <div className="flex items-start justify-between gap-4 pb-5 border-b border-white/8">
              <div>
                <p className="text-xs font-medium text-[#2dd4bf]">{selectedOffer.department}</p>
                <h2
                  id="application-modal-title"
                  className="font-display text-2xl font-bold text-[#f4f4f7] mt-1"
                >
                  Candidature — {selectedOffer.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                className="rounded-lg border border-white/10 p-2 text-[#9898a8] hover:text-[#f4f4f7] hover:border-white/25 transition-colors cursor-pointer"
                aria-label="Fermer la fenêtre"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!user || !token ? (
              <div className="py-8 space-y-5 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#2dd4bf]/30 bg-[#2dd4bf]/10 text-[#2dd4bf]">
                  <Lock className="w-5 h-5" />
                </div>
                <div className="space-y-2 max-w-md mx-auto">
                  <h3 className="font-display text-lg font-semibold text-[#f4f4f7]">
                    Connexion requise pour postuler
                  </h3>
                  <p className="text-sm text-[#9898a8] leading-relaxed">
                    Vous devez être connecté à votre Espace Joueur vérifié afin de déposer une
                    candidature pour le poste de <strong className="text-[#f4f4f7]">{selectedOffer.title}</strong>.
                    Votre pseudo et votre e-mail seront pré-remplis automatiquement.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectOfferForAuth(selectedOffer.id);
                      onNavigate('/espace-joueur');
                    }}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#2dd4bf] px-5 py-2.5 text-sm font-semibold text-[#081111] hover:bg-[#5eead4] transition-colors cursor-pointer"
                  >
                    Se connecter / S’inscrire
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    className="rounded-lg border border-white/12 px-4 py-2.5 text-sm font-medium text-[#d0d0de] hover:border-white/25 cursor-pointer"
                  >
                    Annuler
                  </button>
                </div>
              </div>
            ) : submitSuccess ? (
              <div className="py-8 space-y-5 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="space-y-2 max-w-md mx-auto">
                  <h3 className="font-display text-xl font-semibold text-[#f4f4f7]">
                    Candidature envoyée
                  </h3>
                  <p className="text-sm text-[#9898a8]">{submitSuccess}</p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleCloseModal();
                      onNavigate('/espace-joueur');
                    }}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#2dd4bf] px-5 py-2.5 text-sm font-semibold text-[#081111] hover:bg-[#5eead4] transition-colors cursor-pointer"
                  >
                    Suivre mes candidatures
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    className="rounded-lg border border-white/12 px-4 py-2.5 text-sm font-medium text-[#d0d0de] hover:border-white/25 cursor-pointer"
                  >
                    Fermer
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitApplication} className="pt-6 space-y-5">
                {submitError && (
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                    {submitError}
                  </div>
                )}

                {/* Auto-filled Account Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#9898a8]">
                      Pseudo (compte connecté)
                    </label>
                    <input
                      type="text"
                      value={user.pseudo}
                      readOnly
                      className="w-full rounded-lg border border-white/10 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#c4c4d4] cursor-not-allowed"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#9898a8]">
                      E-mail (compte connecté)
                    </label>
                    <input
                      type="email"
                      value={user.email}
                      readOnly
                      className="w-full rounded-lg border border-white/10 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#c4c4d4] cursor-not-allowed"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#c4c4d4]">
                      Poste sélectionné
                    </label>
                    <input
                      type="text"
                      value={selectedOffer.title}
                      readOnly
                      className="w-full rounded-lg border border-[#2dd4bf]/30 bg-[#0f0f14] px-3.5 py-2.5 text-sm font-medium text-[#2dd4bf]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="app-age" className="block text-xs font-medium text-[#c4c4d4]">
                      Âge
                    </label>
                    <input
                      id="app-age"
                      type="number"
                      min={13}
                      max={99}
                      required
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      placeholder="Ex: 21"
                      className="w-full rounded-lg border border-white/12 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#f4f4f7] placeholder:text-[#5c5c70] focus:border-[#2dd4bf] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="app-discord" className="block text-xs font-medium text-[#c4c4d4]">
                      Identifiant Discord
                    </label>
                    <input
                      id="app-discord"
                      type="text"
                      required
                      value={discord}
                      onChange={(e) => setDiscord(e.target.value)}
                      placeholder="Ex: pseudo#0000"
                      className="w-full rounded-lg border border-white/12 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#f4f4f7] placeholder:text-[#5c5c70] focus:border-[#2dd4bf] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="app-availability" className="block text-xs font-medium text-[#c4c4d4]">
                    Disponibilités hebdomadaires
                  </label>
                  <input
                    id="app-availability"
                    type="text"
                    required
                    value={availability}
                    onChange={(e) => setAvailability(e.target.value)}
                    placeholder="Ex: Soirs de semaine 19h–23h et week-ends"
                    className="w-full rounded-lg border border-white/12 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#f4f4f7] placeholder:text-[#5c5c70] focus:border-[#2dd4bf] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="app-experience" className="block text-xs font-medium text-[#c4c4d4]">
                    Expériences passées (RP / Staff / Technique)
                  </label>
                  <textarea
                    id="app-experience"
                    rows={3}
                    value={experience}
                    onChange={(e) => setExperience(e.target.value)}
                    placeholder="Décrivez vos expériences pertinentes sur d'autres serveurs ou projets..."
                    className="w-full rounded-lg border border-white/12 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#f4f4f7] placeholder:text-[#5c5c70] focus:border-[#2dd4bf] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="app-motivation" className="block text-xs font-medium text-[#c4c4d4]">
                    Motivations (minimum 20 caractères)
                  </label>
                  <textarea
                    id="app-motivation"
                    rows={4}
                    required
                    minLength={20}
                    value={motivation}
                    onChange={(e) => setMotivation(e.target.value)}
                    placeholder="Expliquez pourquoi vous souhaitez rejoindre l'équipe d'Aetheria RP à ce poste..."
                    className="w-full rounded-lg border border-white/12 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#f4f4f7] placeholder:text-[#5c5c70] focus:border-[#2dd4bf] focus:outline-none"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    className="rounded-lg border border-white/12 px-4 py-2.5 text-sm font-medium text-[#d0d0de] hover:border-white/25 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#2dd4bf] px-5 py-2.5 text-sm font-semibold text-[#081111] hover:bg-[#5eead4] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    {submitting ? 'Envoi en cours...' : 'Envoyer ma candidature'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
