import { useEffect, useState } from 'react';
import { Navbar } from './components/Navbar';
import { HomePage } from './pages/HomePage';
import { TeamPage } from './pages/TeamPage';
import { OffersPage } from './pages/OffersPage';
import { ContactPage } from './pages/ContactPage';
import { PlayerSpacePage } from './pages/PlayerSpacePage';
import { AdminPage } from './pages/AdminPage';
import type { AdminProfile, PageRoute, UserProfile } from './types';

function normalizePath(pathname: string): PageRoute {
  if (pathname === '/equipe') return '/equipe';
  if (pathname === '/offres') return '/offres';
  if (pathname === '/contact') return '/contact';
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
    setUserToken(null);
    setUser(null);
    setPendingOfferId(null);
    if (route === '/espace-joueur') {
      navigate('/');
    }
  };

  const handleAdminLogin = (token: string, profile: AdminProfile) => {
    setAdminToken(token);
    setAdmin(profile);
  };

  const handleAdminLogout = () => {
    setAdminToken(null);
    setAdmin(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0f0f14] text-[#f4f4f7]">
      <Navbar
        currentRoute={route}
        onNavigate={navigate}
        user={user}
        onLogout={handlePlayerLogout}
      />

      <main className="flex-1">
        {route === '/' && <HomePage onNavigate={navigate} user={user} />}
        {route === '/equipe' && <TeamPage onNavigate={navigate} />}
        {route === '/offres' && (
          <OffersPage
            user={user}
            token={userToken}
            preselectedOfferId={pendingOfferId}
            onSelectOfferForAuth={(offerId) => setPendingOfferId(offerId)}
            onNavigate={navigate}
          />
        )}
        {route === '/contact' && <ContactPage user={user} />}
        {route === '/espace-joueur' && (
          <PlayerSpacePage
            user={user}
            token={userToken}
            pendingOfferId={pendingOfferId}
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
            onAdminLogout={handleAdminLogout}
          />
        )}
      </main>

      <footer className="border-t border-white/8 bg-[#0c0c10]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#7c7c92]">
          <div className="flex items-center gap-3">
            <span className="font-display font-semibold text-[#d4d4e0]">Aetheria RP</span>
            <span aria-hidden="true">·</span>
            <span>Tous droits réservés</span>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
              className="hover:text-[#f4f4f7] transition-colors"
            >
              Accueil
            </a>
            <a
              href="/equipe"
              onClick={(e) => {
                e.preventDefault();
                navigate('/equipe');
              }}
              className="hover:text-[#f4f4f7] transition-colors"
            >
              Équipe
            </a>
            <a
              href="/offres"
              onClick={(e) => {
                e.preventDefault();
                navigate('/offres');
              }}
              className="hover:text-[#f4f4f7] transition-colors"
            >
              Offres
            </a>
            <a
              href="/contact"
              onClick={(e) => {
                e.preventDefault();
                navigate('/contact');
              }}
              className="hover:text-[#f4f4f7] transition-colors"
            >
              Contact
            </a>
            <a
              href="/espace-joueur"
              onClick={(e) => {
                e.preventDefault();
                navigate('/espace-joueur');
              }}
              className="hover:text-[#f4f4f7] transition-colors"
            >
              Espace Joueur
            </a>
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                navigate('/admin');
              }}
              className="text-[#5e5e73] hover:text-[#2dd4bf] transition-colors"
            >
              Admin
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
