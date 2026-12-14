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
    <header className="sticky top-0 z-40 border-b border-[#1f1f26]/90 bg-[#08080b]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-4 sm:px-6">
        {/* Zone 1: Brand Lockup (Original position, modern gradient badge) */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleLinkClick('/');
          }}
          className="inline-flex items-center gap-3 group whitespace-nowrap shrink-0"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-800 text-[#050507] shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] transition-transform duration-200 group-hover:scale-[1.03]">
            <Shield className="w-4 h-4 stroke-[2.4]" />
          </span>
          <span className="flex flex-col leading-none">
            <span className="font-display text-base sm:text-lg font-bold tracking-tight text-white">
              Nocturna Roleplay
            </span>
            <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#d97706]">
              SERVEUR RP
            </span>
          </span>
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
                      ? 'text-[#d97706]'
                      : 'text-neutral-500 hover:text-[#a1a1aa]'
                    : isActive
                      ? 'text-[#d97706]'
                      : 'text-[#a1a1aa] hover:text-white'
                }`}
              >
                {item.label}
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
                className="max-w-[160px] truncate text-sm font-semibold text-white hover:text-[#d97706] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title={user.pseudo}
              >
                <StyledRoleText text={user.pseudo} html={user.role_name_html} />
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-2 rounded-xl border border-[#1f1f26] bg-[#121216] px-3.5 py-2 text-xs font-semibold text-[#e4e4e7] hover:border-amber-700/45 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Déconnexion
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => handleLinkClick('/espace-joueur')}
              className="rounded-xl bg-amber-600 hover:bg-amber-500 px-4 py-2 text-xs font-semibold text-[#050507] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Espace Joueur
            </button>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="md:hidden inline-flex items-center justify-center rounded-xl border border-[#1f1f26] bg-[#121216] p-2 text-[#e4e4e7] hover:border-zinc-700 cursor-pointer"
          aria-label={mobileOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#1f1f26] bg-[#08080b]/95 backdrop-blur-xl px-4 py-4 space-y-2">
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
                      ? 'bg-amber-600/10 text-[#d97706] border border-amber-700/30'
                      : item.discreet
                        ? 'text-neutral-500 hover:bg-[#121216] hover:text-white'
                        : 'text-[#a1a1aa] hover:bg-[#121216] hover:text-white'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </div>

          <div className="pt-3 border-t border-[#1f1f26] space-y-2.5">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => handleLinkClick('/espace-joueur')}
                  className="w-full rounded-xl bg-amber-600 hover:bg-amber-500 px-4 py-2.5 text-sm font-semibold text-[#050507] transition-colors cursor-pointer truncate"
                >
                  <StyledRoleText text={user.pseudo} html={user.role_name_html} /> · Espace Joueur
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onLogout();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#1f1f26] bg-[#121216] px-4 py-2.5 text-xs font-semibold text-[#e4e4e7] hover:border-zinc-700 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Déconnexion
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleLinkClick('/espace-joueur')}
                className="w-full rounded-xl bg-amber-600 hover:bg-amber-500 px-4 py-2.5 text-sm font-semibold text-[#050507] transition-colors cursor-pointer"
              >
                Espace Joueur
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
