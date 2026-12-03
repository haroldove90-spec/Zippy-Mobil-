import React from 'react';
import {
  X,
  User,
  History,
  CreditCard,
  LogOut,
  Map,
  Wrench,
  Siren,
  Car,
  Clock,
  AlertTriangle,
  ChevronRight,
  Star,
} from 'lucide-react';
import { ZIPPY_LOGO_URL, ZIPPY_CATHEDRAL_BG_URL } from '../services/branding';

interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onLogout: () => void;
  currentView: string;
  onChangeView: (view: 'home' | 'profile' | 'history' | 'payment' | 'services') => void;
  onOpenEmergency: () => void;
  onOpenDriverReg: () => void;
  userName?: string;
  driverApplicationStatus: string | null;
  onOpenDriverStatus: () => void;
  onOpenProvider?: () => void;
}

const Drawer: React.FC<DrawerProps> = ({
  isOpen,
  onClose,
  onLogout,
  onChangeView,
  onOpenEmergency,
  onOpenDriverReg,
  currentView,
  userName = 'Usuario',
  driverApplicationStatus,
  onOpenDriverStatus,
}) => {
  const handleNav = (view: 'home' | 'profile' | 'history' | 'payment' | 'services') => {
    onChangeView(view);
    onClose();
  };

  const navItemClass = (active: boolean) =>
    active
      ? 'w-full min-h-[48px] flex items-center justify-between px-4 py-3 rounded-2xl bg-gradient-to-r from-[#FFD629] via-[#F5B901] to-[#E5A800] text-black font-extrabold shadow-[0_6px_22px_rgba(245,185,1,0.35)] transition-all active:scale-[0.985]'
      : 'w-full min-h-[48px] flex items-center justify-between px-4 py-3 rounded-2xl bg-[#141418] hover:bg-[#1E1E24] border border-white/12 hover:border-[#F5B901]/50 text-white font-semibold transition-all active:scale-[0.985]';

  const renderDriverButton = () => {
    switch (driverApplicationStatus) {
      case 'pending':
      case 'pending_revision':
        return (
          <button
            type="button"
            onClick={() => {
              onOpenDriverStatus();
              onClose();
            }}
            className="w-full min-h-[48px] flex items-center justify-between px-4 py-3 rounded-2xl bg-[#1F1A08] border border-[#F5B901]/60 hover:bg-[#2A230B] text-[#FFD84D] font-bold transition-all active:scale-[0.985]"
          >
            <span className="flex items-center gap-3.5 min-w-0">
              <Clock className="w-5 h-5 text-[#F5B901] shrink-0" />
              <span className="truncate text-sm">Solicitud en Revisión</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#F5B901] shrink-0" />
          </button>
        );
      case 'rejected':
        return (
          <button
            type="button"
            onClick={() => {
              onOpenDriverStatus();
              onClose();
            }}
            className="w-full min-h-[48px] flex items-center justify-between px-4 py-3 rounded-2xl bg-red-950/50 border border-red-500/40 hover:bg-red-950/80 text-red-300 font-bold transition-all active:scale-[0.985]"
          >
            <span className="flex items-center gap-3.5 min-w-0">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
              <span className="truncate text-sm">Solicitud Rechazada</span>
            </span>
            <ChevronRight className="w-4 h-4 text-red-400 shrink-0" />
          </button>
        );
      case 'verified':
        return null;
      case 'unverified':
      default:
        return (
          <button
            type="button"
            onClick={() => {
              onOpenDriverReg();
              onClose();
            }}
            className={navItemClass(false)}
          >
            <span className="flex items-center gap-3.5 min-w-0">
              <Car className="w-5 h-5 text-[#F5B901] shrink-0" />
              <span className="truncate text-sm">Quiero ser Conductor</span>
            </span>
            <ChevronRight className="w-4 h-4 text-white/70 shrink-0" />
          </button>
        );
    }
  };

  return (
    <>
      <div
        className={`fixed inset-0 bg-black/70 backdrop-blur-sm z-[55] transition-opacity duration-300 ${
          isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onClose}
      />

      <aside
        aria-label="Menú principal"
        className={`fixed top-0 left-0 w-[84%] max-w-[330px] h-full bg-[#060608] z-[60] transform transition-transform duration-300 ease-out shadow-[8px_0_40px_rgba(0,0,0,0.85)] border-r border-[#F5B901]/25 flex flex-col overflow-hidden ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Top Cathedral Hero Header */}
        <div className="relative overflow-hidden bg-black pt-[calc(1rem+env(safe-area-inset-top))] pb-6 px-5 shrink-0">
          {/* Tuxtepec Cathedral Image on the right side */}
          <img
            src={ZIPPY_CATHEDRAL_BG_URL}
            alt="Catedral de Tuxtepec"
            referrerPolicy="no-referrer"
            className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-right-bottom opacity-80"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black via-black/75 to-black/15" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060608] via-transparent to-black/35" />

          {/* Sweeping golden curve accent at bottom of hero header */}
          <svg
            aria-hidden="true"
            viewBox="0 0 330 38"
            preserveAspectRatio="none"
            className="pointer-events-none absolute bottom-0 left-0 w-full h-7"
            fill="none"
          >
            <path
              d="M0 36 Q180 34 330 4 L330 18 Q210 38 0 38 Z"
              fill="#F5B901"
            />
          </svg>

          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar menú"
            className="absolute top-[calc(0.85rem+env(safe-area-inset-top))] right-4 z-20 w-10 h-10 rounded-full bg-black/80 border border-white/25 text-white hover:border-[#F5B901] hover:text-[#F5B901] flex items-center justify-center transition-colors shadow-lg"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Logo + Tagline */}
          <div className="relative z-10 pr-10">
            <img
              src={ZIPPY_LOGO_URL}
              alt="Zippy Taxis"
              referrerPolicy="no-referrer"
              className="w-36 h-auto object-contain drop-shadow-[0_6px_18px_rgba(0,0,0,0.9)]"
            />
            <p className="mt-1 text-xs font-bold italic text-white/95 drop-shadow">
              Tu taxi, más cerca de ti
            </p>
          </div>

          {/* User Profile Summary */}
          <button
            type="button"
            onClick={() => handleNav('profile')}
            className="relative z-10 mt-4 w-full flex items-center gap-3.5 text-left group"
          >
            <div className="w-12 h-12 rounded-full bg-[#141418] border-2 border-[#F5B901] overflow-hidden shrink-0 shadow-[0_0_14px_rgba(245,185,1,0.35)] flex items-center justify-center">
              <img
                src={`https://ui-avatars.com/api/?name=${encodeURIComponent(userName)}&background=141418&color=F5B901&bold=true`}
                alt={userName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-white text-base leading-tight truncate group-hover:text-[#F5B901] transition-colors">
                {userName}
              </h3>
              <p className="mt-0.5 text-xs font-semibold text-[#F5B901] flex items-center gap-1">
                <Star className="w-3.5 h-3.5 fill-[#F5B901] text-[#F5B901]" />
                <span>5.0</span>
                <span aria-hidden="true" className="text-white/50">·</span>
                <span className="text-white/90">Pasajero VIP</span>
              </p>
            </div>
          </button>
        </div>

        {/* Scrollable Navigation */}
        <div className="flex-1 overflow-y-auto px-4 pt-3 pb-4 flex flex-col">
          <nav className="space-y-2.5 flex-1">
            <button
              type="button"
              onClick={() => handleNav('home')}
              className={navItemClass(currentView === 'home')}
            >
              <span className="flex items-center gap-3.5 min-w-0">
                <Map
                  className={`w-5 h-5 shrink-0 ${
                    currentView === 'home' ? 'text-black' : 'text-[#F5B901]'
                  }`}
                />
                <span className="truncate text-sm">Mapa / Viaje</span>
              </span>
              <ChevronRight
                className={`w-4 h-4 shrink-0 ${
                  currentView === 'home' ? 'text-black' : 'text-white/70'
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => handleNav('services')}
              className={navItemClass(currentView === 'services')}
            >
              <span className="flex items-center gap-3.5 min-w-0">
                <Wrench
                  className={`w-5 h-5 shrink-0 ${
                    currentView === 'services' ? 'text-black' : 'text-[#F5B901]'
                  }`}
                />
                <span className="truncate text-sm">Asistencia y Servicios</span>
              </span>
              <ChevronRight
                className={`w-4 h-4 shrink-0 ${
                  currentView === 'services' ? 'text-black' : 'text-white/70'
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenEmergency();
                onClose();
              }}
              className="w-full min-h-[48px] flex items-center justify-between px-4 py-3 rounded-2xl bg-[#141418] hover:bg-red-950/40 border border-white/12 hover:border-red-500/50 text-white font-semibold transition-all active:scale-[0.985]"
            >
              <span className="flex items-center gap-3.5 min-w-0">
                <Siren className="w-5 h-5 text-red-500 shrink-0" />
                <span className="truncate text-sm">Números de Emergencia</span>
              </span>
              <ChevronRight className="w-4 h-4 text-white/70 shrink-0" />
            </button>

            <div className="h-px bg-white/10 my-2" />

            <button
              type="button"
              onClick={() => handleNav('profile')}
              className={navItemClass(currentView === 'profile')}
            >
              <span className="flex items-center gap-3.5 min-w-0">
                <User
                  className={`w-5 h-5 shrink-0 ${
                    currentView === 'profile' ? 'text-black' : 'text-[#F5B901]'
                  }`}
                />
                <span className="truncate text-sm">Mi Perfil</span>
              </span>
              <ChevronRight
                className={`w-4 h-4 shrink-0 ${
                  currentView === 'profile' ? 'text-black' : 'text-white/70'
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => handleNav('history')}
              className={navItemClass(currentView === 'history')}
            >
              <span className="flex items-center gap-3.5 min-w-0">
                <History
                  className={`w-5 h-5 shrink-0 ${
                    currentView === 'history' ? 'text-black' : 'text-[#F5B901]'
                  }`}
                />
                <span className="truncate text-sm">Mis Viajes</span>
              </span>
              <ChevronRight
                className={`w-4 h-4 shrink-0 ${
                  currentView === 'history' ? 'text-black' : 'text-white/70'
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => handleNav('payment')}
              className={navItemClass(currentView === 'payment')}
            >
              <span className="flex items-center gap-3.5 min-w-0">
                <CreditCard
                  className={`w-5 h-5 shrink-0 ${
                    currentView === 'payment' ? 'text-black' : 'text-[#F5B901]'
                  }`}
                />
                <span className="truncate text-sm">Pago y Billetera</span>
              </span>
              <ChevronRight
                className={`w-4 h-4 shrink-0 ${
                  currentView === 'payment' ? 'text-black' : 'text-white/70'
                }`}
              />
            </button>

            {driverApplicationStatus !== 'verified' && (
              <div className="pt-2">
                <div className="h-px bg-white/10 mb-2.5" />
                <p className="text-[11px] font-bold text-white/55 uppercase tracking-[1.8px] px-1 mb-2">
                  Trabaja con Zippy
                </p>
                {renderDriverButton()}
              </div>
            )}
          </nav>

          {/* Bottom Logout & Version */}
          <div className="mt-5 pt-3 pb-[env(safe-area-inset-bottom)]">
            <button
              type="button"
              onClick={onLogout}
              className="w-full min-h-[48px] flex items-center justify-center gap-2.5 px-4 py-3 rounded-full border-2 border-[#F5B901] text-[#F5B901] hover:bg-[#F5B901] hover:text-black font-extrabold text-sm transition-all active:scale-[0.985]"
            >
              <LogOut className="w-5 h-5" />
              <span>Cerrar Sesión</span>
            </button>
            <div className="mt-3.5 flex items-center justify-center gap-3">
              <span className="h-px flex-1 bg-white/15" />
              <p className="text-[11px] italic font-medium text-white/55 whitespace-nowrap">
                Zippy Taxis v2.4.0
              </p>
              <span className="h-px flex-1 bg-white/15" />
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};

export default Drawer;
