import { useEffect, useState } from 'react';
import { CheckCircle2, Mail, Send } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import type { UserProfile } from '../types';

interface ContactPageProps {
  user: UserProfile | null;
}

const CATEGORIES = [
  'Question générale',
  'Support technique',
  'Partenariat & Factions',
  'Signalement / Litige',
  'Autre demande',
];

export function ContactPage({ user }: ContactPageProps) {
  const [name, setName] = useState(user?.pseudo || '');
  const [email, setEmail] = useState(user?.email || '');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setName((prev) => prev || user.pseudo);
      setEmail((prev) => prev || user.email);
    }
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);

    try {
      const res = await apiFetch<{ message: string }>('/api/contact', {
        method: 'POST',
        body: {
          name: name.trim(),
          email: email.trim(),
          category,
          subject: subject.trim(),
          message: message.trim(),
        },
      });
      setSuccess(res.message);
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible d'envoyer votre message.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
        {/* Left column: context */}
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-medium tracking-wider text-[#2dd4bf]">Contact Aetheria RP</p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#f4f4f7]">
              Écrire à l’administration
            </h1>
            <p className="text-sm sm:text-base text-[#9898a8] leading-relaxed">
              Une question sur le règlement, une demande de partenariat ou besoin d’assistance ?
              Envoyez-nous un message : notre équipe vous répondra directement par e-mail.
            </p>
          </div>

          <div className="space-y-5 pt-4 border-t border-white/8">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#f4f4f7]">Délai de réponse moyen</p>
              <p className="text-sm text-[#9898a8]">Sous 24 heures ouvrées par e-mail.</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#f4f4f7]">Suivi des candidatures</p>
              <p className="text-sm text-[#9898a8]">
                Pour les candidatures staff, consultez directement l’onglet « Mes candidatures »
                dans votre Espace Joueur.
              </p>
            </div>
          </div>
        </div>

        {/* Right column: form */}
        <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#16161e] p-6 sm:p-8">
          {success ? (
            <div className="py-10 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h2 className="font-display text-xl font-semibold text-[#f4f4f7]">
                Message enregistré
              </h2>
              <p className="text-sm text-[#9898a8] max-w-md mx-auto">{success}</p>
              <button
                type="button"
                onClick={() => setSuccess(null)}
                className="inline-flex items-center gap-2 rounded-lg border border-white/12 px-4 py-2 text-xs font-semibold text-[#f4f4f7] hover:border-[#2dd4bf]/50 hover:text-[#2dd4bf] transition-colors cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5" />
                Envoyer un autre message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {error && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="contact-name" className="block text-xs font-medium text-[#c4c4d4]">
                    Nom / Pseudo
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Votre nom ou pseudo RP"
                    className="w-full rounded-lg border border-white/12 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#f4f4f7] placeholder:text-[#5c5c70] focus:border-[#2dd4bf] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="contact-email" className="block text-xs font-medium text-[#c4c4d4]">
                    Adresse e-mail
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="vous@exemple.com"
                    className="w-full rounded-lg border border-white/12 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#f4f4f7] placeholder:text-[#5c5c70] focus:border-[#2dd4bf] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="contact-category"
                    className="block text-xs font-medium text-[#c4c4d4]"
                  >
                    Catégorie
                  </label>
                  <select
                    id="contact-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-lg border border-white/12 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#f4f4f7] focus:border-[#2dd4bf] focus:outline-none"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="contact-subject"
                    className="block text-xs font-medium text-[#c4c4d4]"
                  >
                    Sujet
                  </label>
                  <input
                    id="contact-subject"
                    type="text"
                    required
                    minLength={3}
                    maxLength={150}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Objet de votre message"
                    className="w-full rounded-lg border border-white/12 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#f4f4f7] placeholder:text-[#5c5c70] focus:border-[#2dd4bf] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="contact-message"
                  className="block text-xs font-medium text-[#c4c4d4]"
                >
                  Message
                </label>
                <textarea
                  id="contact-message"
                  rows={5}
                  required
                  minLength={10}
                  maxLength={5000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Détaillez votre demande avec précision..."
                  className="w-full rounded-lg border border-white/12 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#f4f4f7] placeholder:text-[#5c5c70] focus:border-[#2dd4bf] focus:outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#2dd4bf] px-5 py-2.5 text-sm font-semibold text-[#081111] hover:bg-[#5eead4] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {submitting ? 'Envoi en cours...' : 'Envoyer le message'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
