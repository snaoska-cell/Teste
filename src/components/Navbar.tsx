import { useState } from 'react';
import { LogOut, Menu, Shield, X } from 'lucide-react';
import type { PageRoute, UserProfile } from '../types';
import { StyledRoleText } from './StyledRoleText';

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
    { label: 'Qui sommes-nous', route: '/qui-sommes-nous' },
    { label: 'Équipe', route: '/equipe' },
    { label: 'Règlement', route: '/reglement' },
    { label: 'Nous rejoindre', route: '/nous-rejoindre' },
    { label: 'Nous contacter', route: '/contact' },
    { label: 'Admin', route: '/admin', discreet: true },
  ];

  const handleLinkClick = (route: PageRoute) => {
    setMobileOpen(false);
    onNavigate(route);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#060609]/80 backdrop-blur-2xl supports-[backdrop-filter]:bg-[#060609]/70">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        {/* Zone 1: Brand Lockup */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleLinkClick('/');
          }}
          className="inline-flex items-center gap-3 group whitespace-nowrap shrink-0"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-600 text-[#07070a] transition-transform duration-200 group-hover:scale-[1.04] group-hover:bg-amber-500">
            <Shield className="w-4 h-4 stroke-[2.4]" />
          </span>
          <span className="flex flex-col leading-none">
            <span className="font-display text-base sm:text-lg font-bold tracking-tight text-white">
              Nocturna
            </span>
            <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-amber-400/90">
              COMMUNAUTÉ HORREUR
            </span>
          </span>
        </a>

        {/* Zone 2: Primary navigation links */}
        <nav className="hidden md:flex items-center gap-3.5 lg:gap-6" aria-label="Navigation principale">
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
                className={`relative py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  item.discreet
                    ? isActive
                      ? 'text-amber-400'
                      : 'text-zinc-500 hover:text-zinc-300'
                    : isActive
                      ? 'text-white'
                      : 'text-zinc-400 hover:text-white'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 -bottom-[17px] h-[2px] rounded-full bg-amber-500"
                  />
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
                className="max-w-[160px] truncate text-sm font-semibold text-white hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title={user.pseudo}
              >
                <StyledRoleText text={user.pseudo} html={user.role_name_html} />
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="btn-obsidian inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Déconnexion
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => handleLinkClick('/espace-joueur')}
              className="btn-primary-amber rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Espace Membre
            </button>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="md:hidden btn-obsidian inline-flex items-center justify-center rounded-xl p-2 cursor-pointer"
          aria-label={mobileOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-white/[0.07] bg-[#08090d]/95 backdrop-blur-2xl px-4 py-4 space-y-2">
          <div className="space-y-1">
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
                  className={`block rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-amber-500/12 text-amber-400 border border-amber-500/30'
                      : item.discreet
                        ? 'text-zinc-500 hover:bg-white/[0.04] hover:text-white'
                        : 'text-zinc-300 hover:bg-white/[0.04] hover:text-white'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </div>

          <div className="pt-3 border-t border-white/[0.07] space-y-2.5">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => handleLinkClick('/espace-joueur')}
                  className="btn-primary-amber w-full rounded-xl px-4 py-2.5 text-sm font-semibold cursor-pointer truncate"
                >
                  <StyledRoleText text={user.pseudo} html={user.role_name_html} /> · Espace Membre
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onLogout();
                  }}
                  className="btn-obsidian w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Déconnexion
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleLinkClick('/espace-joueur')}
                className="btn-primary-amber w-full rounded-xl px-4 py-2.5 text-sm font-semibold cursor-pointer"
              >
                Espace Membre
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
