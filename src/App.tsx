import { useEffect, useState } from 'react';
import { Navbar } from './components/Navbar';
import { HomePage } from './pages/HomePage';
import { TeamPage } from './pages/TeamPage';
import { RulesPage } from './pages/RulesPage';
import { OffersPage } from './pages/OffersPage';
import { TicketsPage } from './pages/TicketsPage';
import { PlayerSpacePage } from './pages/PlayerSpacePage';
import { AdminPage } from './pages/AdminPage';
import { apiFetch } from './lib/api';
import type { AdminProfile, PageRoute, UserProfile } from './types';

// Lien d'invitation Discord du serveur (facile à modifier)
const DISCORD_URL = 'https://discord.gg';

function normalizePath(pathname: string): PageRoute {
  if (pathname === '/equipe') return '/equipe';
  if (pathname === '/reglement') return '/reglement';
  if (pathname === '/nous-rejoindre' || pathname === '/offres') return '/nous-rejoindre';
  if (pathname === '/contact' || pathname === '/nous-contacter' || pathname === '/tickets') return '/contact';
  if (pathname === '/espace-joueur') return '/espace-joueur';
  if (pathname === '/admin') return '/admin';
  return '/';
}

export default function App() {
  const [route, setRoute] = useState<PageRoute>(() => normalizePath(window.location.pathname));

  // Auth tokens kept strictly in React memory
  const [userToken, setUserToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [pendingOfferId, setPendingOfferId] = useState<string | null>(null);
  const [pendingTicketAuth, setPendingTicketAuth] = useState(false);

  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [admin, setAdmin] = useState<AdminProfile | null>(null);

  useEffect(() => {
    const handlePopState = () => {
      setRoute(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = (nextRoute: PageRoute) => {
    if (window.location.pathname !== nextRoute) {
      window.history.pushState({}, '', nextRoute);
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePlayerAuthSuccess = (token: string, profile: UserProfile) => {
    setUserToken(token);
    setUser(profile);
  };

  const handlePlayerLogout = () => {
    const tokenToRevoke = userToken;
    setUserToken(null);
    setUser(null);
    setPendingOfferId(null);
    setPendingTicketAuth(false);
    if (tokenToRevoke) {
      apiFetch('/api/logout', { method: 'POST', token: tokenToRevoke }).catch(() => {});
    }
    if (route === '/espace-joueur') {
      navigate('/');
    }
  };

  const handleAdminLogin = (token: string, profile: AdminProfile) => {
    setAdminToken(token);
    setAdmin(profile);
  };

  const handleAdminLogout = () => {
    const tokenToRevoke = adminToken;
    setAdminToken(null);
    setAdmin(null);
    if (tokenToRevoke) {
      apiFetch('/api/logout', { method: 'POST', token: tokenToRevoke }).catch(() => {});
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#050507] text-white">
      <Navbar
        currentRoute={route}
        onNavigate={navigate}
        user={user}
        onLogout={handlePlayerLogout}
      />

      <main className="flex-1">
        {route === '/' && <HomePage onNavigate={navigate} user={user} />}
        {route === '/equipe' && <TeamPage onNavigate={navigate} />}
        {route === '/reglement' && <RulesPage />}
        {route === '/nous-rejoindre' && (
          <OffersPage
            user={user}
            token={userToken}
            preselectedOfferId={pendingOfferId}
            onSelectOfferForAuth={(offerId) => setPendingOfferId(offerId)}
            onNavigate={navigate}
          />
        )}
        {route === '/contact' && (
          <TicketsPage
            user={user}
            onRequireAuthForTickets={() => {
              setPendingOfferId(null);
              setPendingTicketAuth(true);
            }}
            onNavigate={navigate}
          />
        )}
        {route === '/espace-joueur' && (
          <PlayerSpacePage
            user={user}
            token={userToken}
            pendingOfferId={pendingOfferId}
            pendingTicketAuth={pendingTicketAuth}
            onClearPendingTicketAuth={() => setPendingTicketAuth(false)}
            onAuthSuccess={handlePlayerAuthSuccess}
            onUserUpdated={(updated) => setUser(updated)}
            onNavigate={navigate}
          />
        )}
        {route === '/admin' && (
          <AdminPage
            admin={admin}
            adminToken={adminToken}
            onAdminLogin={handleAdminLogin}
            onAdminUpdated={(updated) => setAdmin(updated)}
            onAdminLogout={handleAdminLogout}
          />
        )}
      </main>

      <footer className="border-t border-[#1f1f26] bg-[#050507]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 flex flex-col md:flex-row items-center justify-between gap-6 text-xs text-[#a1a1aa] text-center md:text-left">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5">
            <span className="font-display font-semibold text-white">Nocturna Roleplay</span>
            <span aria-hidden="true">·</span>
            <span>© {new Date().getFullYear()} Tous droits réservés</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2.5">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
              className="hover:text-[#d97706] transition-colors"
            >
              Accueil
            </a>
            <a
              href="/equipe"
              onClick={(e) => {
                e.preventDefault();
                navigate('/equipe');
              }}
              className="hover:text-[#d97706] transition-colors"
            >
              Équipe
            </a>
            <a
              href="/reglement"
              onClick={(e) => {
                e.preventDefault();
                navigate('/reglement');
              }}
              className="hover:text-[#d97706] transition-colors"
            >
              Règlement
            </a>
            <a
              href="/nous-rejoindre"
              onClick={(e) => {
                e.preventDefault();
                navigate('/nous-rejoindre');
              }}
              className="hover:text-[#d97706] transition-colors"
            >
              Nous rejoindre
            </a>
            <a
              href="/contact"
              onClick={(e) => {
                e.preventDefault();
                navigate('/contact');
              }}
              className="hover:text-[#d97706] transition-colors"
            >
              Nous contacter
            </a>
            <a
              href="/espace-joueur"
              onClick={(e) => {
                e.preventDefault();
                navigate('/espace-joueur');
              }}
              className="hover:text-[#d97706] transition-colors"
            >
              Espace Joueur
            </a>
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                navigate('/admin');
              }}
              className="text-neutral-500 hover:text-[#d97706] transition-colors"
            >
              Admin
            </a>
          </div>

          <div className="flex items-center justify-center">
            <a
              href={DISCORD_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Rejoindre le serveur Discord de Nocturna Roleplay"
              title="Rejoindre notre Discord"
              className="inline-flex items-center justify-center rounded-xl border border-zinc-800 bg-[#121216] p-2.5 text-[#a1a1aa] hover:border-amber-700/60 hover:bg-amber-600/10 hover:text-[#d97706] transition-colors duration-200"
            >
              <svg
                className="w-5 h-5"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189z" />
              </svg>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
