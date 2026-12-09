import { useState } from 'react';
import { LogOut, Menu, X } from 'lucide-react';
import type { PageRoute, UserProfile } from '../types';

interface NavbarProps {
  currentRoute: PageRoute;
  onNavigate: (route: PageRoute) => void;
  user: UserProfile | null;
  onLogout: () => void;
}

export function Navbar({ currentRoute, onNavigate, user, onLogout }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { label: string; route: PageRoute; discreet?: boolean }[] = [
    { label: 'Accueil', route: '/' },
    { label: 'Offres', route: '/offres' },
    { label: 'Contact', route: '/contact' },
    { label: 'Espace Joueur', route: '/espace-joueur' },
    { label: 'Admin', route: '/admin', discreet: true },
  ];

  const handleLinkClick = (route: PageRoute) => {
    setMobileOpen(false);
    onNavigate(route);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/8 bg-[#0f0f14]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
        {/* Zone 1: Brand wordmark (single text element) */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleLinkClick('/');
          }}
          className="font-display text-lg font-bold tracking-tight text-[#f4f4f7] hover:text-[#2dd4bf] transition-colors whitespace-nowrap shrink-0"
        >
          Aetheria RP
        </a>

        {/* Zone 2: Primary navigation links */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Navigation principale">
          {navItems.map((item) => {
            const isActive = currentRoute === item.route;
            return (
              <a
                key={item.route}
                href={item.route}
                onClick={(e) => {
                  e.preventDefault();
                  handleLinkClick(item.route);
                }}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  item.discreet
                    ? isActive
                      ? 'text-[#2dd4bf]'
                      : 'text-[#6c6c80] hover:text-[#a6a6b8]'
                    : isActive
                      ? 'text-[#2dd4bf]'
                      : 'text-[#b5b5c4] hover:text-[#f4f4f7]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute inset-x-0 -bottom-[19px] h-[2px] bg-[#2dd4bf]" />
                )}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action / Connected account control */}
        <div className="hidden md:flex items-center gap-3 shrink-0">
          {user ? (
            <>
              <button
                type="button"
                onClick={() => handleLinkClick('/espace-joueur')}
                className="max-w-[160px] truncate text-sm font-medium text-[#f4f4f7] hover:text-[#2dd4bf] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title={user.pseudo}
              >
                {user.pseudo}
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-2 rounded-lg border border-white/12 bg-[#16161e] px-3.5 py-2 text-xs font-semibold text-[#f4f4f7] hover:border-[#2dd4bf]/50 hover:text-[#2dd4bf] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Déconnexion
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => handleLinkClick('/espace-joueur')}
              className="rounded-lg bg-[#2dd4bf] px-4 py-2 text-xs font-semibold text-[#081111] hover:bg-[#5eead4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Connexion
            </button>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="md:hidden inline-flex items-center justify-center rounded-lg border border-white/10 bg-[#16161e] p-2 text-[#f4f4f7] hover:border-[#2dd4bf]/50 cursor-pointer"
          aria-label={mobileOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-white/8 bg-[#13131a] px-4 py-4 space-y-2">
          {navItems.map((item) => {
            const isActive = currentRoute === item.route;
            return (
              <a
                key={item.route}
                href={item.route}
                onClick={(e) => {
                  e.preventDefault();
                  handleLinkClick(item.route);
                }}
                className={`block rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#2dd4bf]/12 text-[#2dd4bf]'
                    : item.discreet
                      ? 'text-[#7b7b90] hover:bg-white/5 hover:text-[#c7c7d4]'
                      : 'text-[#d4d4df] hover:bg-white/5 hover:text-[#f4f4f7]'
                }`}
              >
                {item.label}
              </a>
            );
          })}
          <div className="pt-2 border-t border-white/8 flex items-center justify-between gap-3">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => handleLinkClick('/espace-joueur')}
                  className="text-sm font-medium text-[#2dd4bf] truncate cursor-pointer"
                >
                  {user.pseudo}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onLogout();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-3 py-2 text-xs font-semibold text-[#f4f4f7] cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Déconnexion
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleLinkClick('/espace-joueur')}
                className="w-full rounded-lg bg-[#2dd4bf] px-4 py-2.5 text-sm font-semibold text-[#081111] cursor-pointer"
              >
                Connexion
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
