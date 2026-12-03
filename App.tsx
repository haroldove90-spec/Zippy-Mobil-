import React, { useState, useEffect } from 'react';
import {
  User,
  Car,
  ShieldCheck,
  Briefcase,
  Eye,
  EyeOff,
  Loader2,
  ChevronRight,
  X,
} from 'lucide-react';
import { UserRole } from './types';
import PassengerApp from './components/PassengerApp';
import DriverApp from './components/DriverApp';
import AdminDashboard from './components/AdminDashboard';
import ProviderApp from './components/ProviderApp';
import InstallPwaPopup from './components/InstallPwaPopup';
import GlobalDialogHost from './components/GlobalDialogHost';
import LiveTrackView from './components/LiveTrackView';
import { supabase } from './services/supabase';
import { ZIPPY_LOGO_URL, ZIPPY_CATHEDRAL_BG_URL } from './services/branding';

const ZippyCornerAccents: React.FC = () => (
  <>
    {/* Top-left golden sweeping curve + subtle taxi checkered accent */}
    <svg
      aria-hidden="true"
      viewBox="0 0 260 220"
      className="pointer-events-none select-none absolute top-0 left-0 w-44 sm:w-56 md:w-64 h-auto z-[2]"
      fill="none"
    >
      <defs>
        <linearGradient id="zippyGoldTL" x1="0" y1="0" x2="220" y2="180" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE14D" />
          <stop offset="55%" stopColor="#F5B901" />
          <stop offset="100%" stopColor="#B87E00" stopOpacity="0.1" />
        </linearGradient>
      </defs>
      <path d="M0 0 H150 C105 55 58 90 0 132 Z" fill="url(#zippyGoldTL)" />
      <path
        d="M0 156 C55 104 115 62 195 0"
        stroke="#F5B901"
        strokeWidth="4.5"
        strokeOpacity="0.85"
      />
      <g opacity="0.28" transform="rotate(-22 36 122)">
        <rect x="10" y="106" width="14" height="14" fill="#F5B901" />
        <rect x="38" y="106" width="14" height="14" fill="#F5B901" />
        <rect x="66" y="106" width="14" height="14" fill="#F5B901" />
        <rect x="24" y="120" width="14" height="14" fill="#F5B901" />
        <rect x="52" y="120" width="14" height="14" fill="#F5B901" />
        <rect x="80" y="120" width="14" height="14" fill="#F5B901" />
      </g>
    </svg>

    {/* Bottom-right golden sweeping curve + subtle taxi checkered accent */}
    <svg
      aria-hidden="true"
      viewBox="0 0 260 220"
      className="pointer-events-none select-none absolute bottom-0 right-0 w-44 sm:w-56 md:w-64 h-auto z-[2]"
      fill="none"
    >
      <defs>
        <linearGradient id="zippyGoldBR" x1="260" y1="220" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE14D" />
          <stop offset="55%" stopColor="#F5B901" />
          <stop offset="100%" stopColor="#B87E00" stopOpacity="0.1" />
        </linearGradient>
      </defs>
      <path d="M260 220 H110 C162 172 208 134 260 86 Z" fill="url(#zippyGoldBR)" />
      <path
        d="M260 66 C202 120 144 166 72 220"
        stroke="#F5B901"
        strokeWidth="4.5"
        strokeOpacity="0.85"
      />
      <g opacity="0.34" transform="rotate(-18 190 176)">
        <rect x="150" y="168" width="14" height="14" fill="#F5B901" />
        <rect x="178" y="168" width="14" height="14" fill="#F5B901" />
        <rect x="206" y="168" width="14" height="14" fill="#F5B901" />
        <rect x="164" y="182" width="14" height="14" fill="#F5B901" />
        <rect x="192" y="182" width="14" height="14" fill="#F5B901" />
      </g>
    </svg>
  </>
);

const ZippyLoadingRing: React.FC = () => (
  <div className="relative w-12 h-12 flex items-center justify-center" role="status" aria-label="Cargando Zippy Taxi">
    <svg viewBox="0 0 56 56" className="w-12 h-12 animate-zippy-ring drop-shadow-[0_0_12px_rgba(245,185,1,0.5)]">
      <defs>
        <linearGradient id="zippyRingArc" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFE047" />
          <stop offset="100%" stopColor="#F5B901" />
        </linearGradient>
      </defs>
      {/* Dark track ring */}
      <circle
        cx="28"
        cy="28"
        r="21"
        fill="none"
        stroke="#3F3F46"
        strokeWidth="6"
      />
      {/* Bright golden rounded progress arc */}
      <circle
        cx="28"
        cy="28"
        r="21"
        fill="none"
        stroke="url(#zippyRingArc)"
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray="68 132"
        strokeDashoffset="12"
      />
    </svg>
  </div>
);

function App() {
  const [trackingRideId, setTrackingRideId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const track = params.get('track');
    return track && track.trim() ? track.trim() : null;
  });
  const [showSplash, setShowSplash] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return !params.get('track');
  });
  const [splashExiting, setSplashExiting] = useState(false);
  const [role, setRole] = useState<UserRole | null>(null);
  const [showAdminLogin, setShowAdminLogin] = useState(false);

  // Admin credentials state
  const [adminUser, setAdminUser] = useState('');
  const [adminPass, setAdminPass] = useState('');
  const [adminError, setAdminError] = useState<string | null>(null);
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // 1. Splash screen timer (2.8s total with smooth fade-out into menu/map)
    const exitTimer = setTimeout(() => {
      setSplashExiting(true);
    }, 2350);

    const hideTimer = setTimeout(() => {
      setShowSplash(false);
    }, 2800);

    // 2. Load Saved Theme (palette: #000000, #F5B901)
    localStorage.removeItem('zippy-theme');
    const savedTheme = localStorage.getItem('zippy-theme-v2');
    if (savedTheme) {
      try {
        const theme = JSON.parse(savedTheme);
        const root = document.documentElement;
        root.style.setProperty('--zippy-main', theme.main);
        root.style.setProperty('--zippy-dark', theme.dark);
        root.style.setProperty('--zippy-light', '#1A1A1A');
        root.style.setProperty('--zippy-accent', theme.accent);
      } catch (e) {
        console.error('Error loading theme', e);
      }
    }

    // 3. Request Notification Permission globally only if not already decided
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }

    // 4. SESSION PERSISTENCE (RESTORE SESSION ON REFRESH)
    const restoreSession = async () => {
      localStorage.removeItem('zippy-admin-logged');

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', session.user.id)
          .single();
        if (profile && profile.role) {
          if (profile.role === 'PASSENGER') setRole(UserRole.PASSENGER);
          else if (profile.role === 'DRIVER') setRole(UserRole.DRIVER);
          else if (profile.role === 'PROVIDER') setRole(UserRole.PROVIDER);
          else if (profile.role === 'ADMIN') setRole(UserRole.ADMIN);
        }
      }
    };
    restoreSession();

    return () => {
      clearTimeout(exitTimer);
      clearTimeout(hideTimer);
    };
  }, []);

  if (trackingRideId) {
    return (
      <>
        <LiveTrackView
          rideId={trackingRideId}
          onExit={() => {
            window.history.replaceState({}, '', '/');
            setTrackingRideId(null);
            setShowSplash(false);
          }}
        />
        <GlobalDialogHost />
      </>
    );
  }

  if (showSplash) {
    return (
      <div
        className={`fixed inset-0 z-[100] bg-black flex flex-col justify-end overflow-hidden transition-all duration-500 ease-out ${
          splashExiting ? 'opacity-0 scale-[1.03] pointer-events-none' : 'opacity-100 scale-100'
        }`}
      >
        <ZippyCornerAccents />

        {/* Full-bleed Splash Artwork (includes Zippy Taxis logo & Iglesia de Tuxtepec) */}
        <div className="absolute inset-0 z-[1] flex items-center justify-center overflow-hidden pointer-events-none">
          <img
            src={ZIPPY_CATHEDRAL_BG_URL}
            alt="Zippy Taxis — Tuxtepec, Oaxaca"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover md:object-contain object-center animate-zippy-logo"
          />
          {/* Subtle animated pin illumination beacon over the upper logo pin */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[21%] left-[57%] -translate-x-1/2 w-16 h-16 flex items-center justify-center z-10"
          >
            <span className="absolute w-14 h-14 rounded-full border-2 border-[#FFE047]/70 bg-[#F5B901]/15 animate-zippy-pin-glow" />
            <span className="w-3.5 h-3.5 rounded-full bg-[#FFE866] blur-[4px] animate-zippy-pin-core" />
          </div>
          {/* Bottom dark scrim for crisp loading indicator & city label */}
          <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black via-black/80 to-transparent" />
        </div>

        {/* Bottom Custom Circular Loading Indicator + Tuxtepec, Oaxaca */}
        <div className="relative z-10 pb-[calc(2rem+env(safe-area-inset-bottom))] px-6 flex flex-col items-center gap-3">
          <ZippyLoadingRing />
          <div className="flex items-center gap-3.5 w-full max-w-xs justify-center">
            <span className="h-[1.5px] flex-1 bg-gradient-to-r from-transparent to-[#F5B901]/90" />
            <span className="text-sm sm:text-base font-semibold italic text-white/95 tracking-wide whitespace-nowrap drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
              Tuxtepec, Oaxaca
            </span>
            <span className="h-[1.5px] flex-1 bg-gradient-to-l from-transparent to-[#F5B901]/90" />
          </div>
        </div>
      </div>
    );
  }

  const handleAdminLogin = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    setAdminError(null);
    const trimmedUser = adminUser.trim().replace(/\s+/g, '_');

    if (!trimmedUser || !adminPass) {
      setAdminError('Ingresa usuario y contraseña.');
      return;
    }

    setLoading(true);
    try {
      const lower = trimmedUser.toLowerCase();
      const normalizedEmail =
        lower === 'admin_1' || lower === 'admin_1@zippy.app' || lower === 'admin_1@zippy.admin'
          ? 'admin_1@zippy.admin'
          : lower.includes('@')
          ? lower
          : `${lower}@zippy.admin`;

      // 1. Autenticación primaria contra Supabase Auth (JWT real para RLS)
      let { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password: adminPass,
      });

      if (authError && adminPass !== adminPass.trim()) {
        const retry = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password: adminPass.trim(),
        });
        authData = retry.data;
        authError = retry.error;
      }

      if (!authError && authData.user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', authData.user.id)
          .single();

        if (profile?.role === 'ADMIN') {
          setRole(UserRole.ADMIN);
          setShowAdminLogin(false);
          setAdminPass('');
          return;
        }

        await supabase.auth.signOut();
        setAdminError('Esta cuenta no tiene permisos de administrador.');
        return;
      }

      // 2. Respaldo validado en servidor vía RPC segura (pgcrypto)
      const { data: rpcAdmin, error: rpcError } = await supabase.rpc('verify_admin_login', {
        p_username: lower.replace(/@zippy\.app$/, '@zippy.admin'),
        p_password: adminPass.trim(),
      });

      if (!rpcError && Array.isArray(rpcAdmin) && rpcAdmin.length > 0 && rpcAdmin[0]?.role === 'ADMIN') {
        setRole(UserRole.ADMIN);
        setShowAdminLogin(false);
        setAdminPass('');
        return;
      }

      setAdminError('Usuario o contraseña de Administrador incorrectos.');
    } catch (err: unknown) {
      console.error('Error en inicio de sesión admin:', err);
      setAdminError('Error de conexión al validar credenciales. Intenta nuevamente.');
    } finally {
      setLoading(false);
    }
  };

  const handleBackToHome = async (): Promise<void> => {
    localStorage.removeItem('zippy-admin-logged');
    try {
      await supabase.auth.signOut();
    } catch (err: unknown) {
      console.error('Error al cerrar sesión:', err);
    }
    setAdminUser('');
    setAdminPass('');
    setAdminError(null);
    setShowAdminLogin(false);
    setRole(null);
  };

  const handleSwitchToProvider = async (): Promise<void> => {
    try {
      await supabase.auth.signOut();
    } catch (err: unknown) {
      console.error('Error al cambiar a modo proveedor:', err);
    }
    setRole(UserRole.PROVIDER);
  };

  const renderContent = () => {
    if (role === UserRole.PASSENGER) {
      return <PassengerApp onBack={handleBackToHome} onOpenProvider={handleSwitchToProvider} />;
    }
    if (role === UserRole.DRIVER) return <DriverApp onBack={handleBackToHome} />;
    if (role === UserRole.ADMIN) return <AdminDashboard onBack={handleBackToHome} />;
    if (role === UserRole.PROVIDER) return <ProviderApp onBack={handleBackToHome} />;

    return (
      <div className="fixed inset-0 w-full h-[100dvh] bg-black flex flex-col items-center justify-between overflow-y-auto animate-fade-in">
        <ZippyCornerAccents />

        {/* Upper Atmospheric Cathedral Backdrop */}
        <div className="pointer-events-none fixed inset-x-0 top-0 h-[44vh] sm:h-[46vh] overflow-hidden z-[1]">
          <img
            src={ZIPPY_CATHEDRAL_BG_URL}
            alt="Catedral de Tuxtepec"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-bottom opacity-75"
          />
          {/* Left-to-right & bottom-to-top dark scrims so Tuxtepec glows on the upper-right while text stays razor-sharp */}
          <div className="absolute inset-0 bg-gradient-to-r from-black/95 via-black/45 to-black/15" />
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/55 to-black/20" />
        </div>

        {/* Main Content Container */}
        <div className="relative z-10 w-full max-w-md lg:max-w-2xl mx-auto flex-1 flex flex-col justify-center px-5 sm:px-8 pt-10 pb-8">
          {/* Logo & Welcome Headline */}
          <div className="text-center mb-7 flex flex-col items-center">
            <img
              src={ZIPPY_LOGO_URL}
              alt="Zippy Taxis"
              referrerPolicy="no-referrer"
              className="h-24 sm:h-28 md:h-32 w-auto object-contain mb-4 drop-shadow-[0_12px_28px_rgba(0,0,0,0.9)]"
            />
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold italic text-white tracking-tight leading-tight drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)]">
              Bienvenido a <span className="text-[#F5B901]">Zippy Taxi</span>
            </h1>
            <div className="mt-2.5 flex items-center justify-center gap-3 w-full max-w-xs sm:max-w-sm">
              <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent to-[#F5B901]/80" />
              <p className="text-white/90 font-bold uppercase text-[10px] sm:text-[11px] tracking-[3.5px] whitespace-nowrap">
                El Taxi que va contigo
              </p>
              <span className="h-[1px] flex-1 bg-gradient-to-l from-transparent to-[#F5B901]/80" />
            </div>
          </div>

          {/* 4 Role Access Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 w-full animate-slide-up">
            <button
              type="button"
              onClick={() => setRole(UserRole.PASSENGER)}
              className="group w-full min-h-[72px] flex items-center justify-between px-4 py-3.5 bg-[#0B0B0E]/92 hover:bg-[#161510] border border-[#F5B901]/70 hover:border-[#FFD84D] rounded-[20px] transition-all duration-200 active:scale-[0.985] shadow-[0_10px_28px_rgba(0,0,0,0.65)] hover:shadow-[0_0_24px_rgba(245,185,1,0.25)]"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-12 h-12 bg-[#F5B901] text-black rounded-full flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(245,185,1,0.45)] group-hover:scale-105 transition-transform">
                  <User size={23} strokeWidth={2.3} />
                </div>
                <div className="text-left min-w-0">
                  <h3 className="font-extrabold italic text-white text-lg leading-tight truncate">
                    Soy Pasajero
                  </h3>
                  <p className="text-xs text-white/65 font-medium mt-0.5 truncate">
                    Solicita viajes rápidos
                  </p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[#F5B901] shrink-0 group-hover:translate-x-1 transition-transform" />
            </button>

            <button
              type="button"
              onClick={() => setRole(UserRole.DRIVER)}
              className="group w-full min-h-[72px] flex items-center justify-between px-4 py-3.5 bg-[#0B0B0E]/92 hover:bg-[#161510] border border-[#F5B901]/65 hover:border-[#FFD84D] rounded-[20px] transition-all duration-200 active:scale-[0.985] shadow-[0_10px_28px_rgba(0,0,0,0.65)] hover:shadow-[0_0_24px_rgba(245,185,1,0.28)]"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-12 h-12 bg-black border-2 border-[#F5B901] text-[#F5B901] rounded-full flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(245,185,1,0.3)] group-hover:scale-105 transition-transform">
                  <Car size={23} strokeWidth={2.2} />
                </div>
                <div className="text-left min-w-0">
                  <h3 className="font-extrabold italic text-white text-lg leading-tight truncate">
                    Soy Conductor
                  </h3>
                  <p className="text-xs text-white/65 font-medium mt-0.5 truncate">
                    Gana dinero manejando
                  </p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[#F5B901] shrink-0 group-hover:translate-x-1 transition-transform" />
            </button>

            <button
              type="button"
              onClick={() => setRole(UserRole.PROVIDER)}
              className="group w-full min-h-[72px] flex items-center justify-between px-4 py-3.5 bg-[#0B0B0E]/92 hover:bg-[#17171B] border border-[#F5B901]/65 hover:border-[#FFD84D] rounded-[20px] transition-all duration-200 active:scale-[0.985] shadow-[0_10px_28px_rgba(0,0,0,0.65)] hover:shadow-[0_0_24px_rgba(245,185,1,0.2)]"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-12 h-12 bg-white text-black rounded-full flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(255,255,255,0.2)] group-hover:scale-105 transition-transform">
                  <Briefcase size={22} strokeWidth={2.2} />
                </div>
                <div className="text-left min-w-0">
                  <h3 className="font-extrabold italic text-white text-lg leading-tight truncate">
                    Soy Proveedor
                  </h3>
                  <p className="text-xs text-white/65 font-medium mt-0.5 truncate">
                    Empresas con convenio
                  </p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[#F5B901] shrink-0 group-hover:translate-x-1 transition-transform" />
            </button>

            <button
              type="button"
              onClick={() => setShowAdminLogin(true)}
              className="group w-full min-h-[72px] flex items-center justify-between px-4 py-3.5 bg-[#0B0B0E]/92 hover:bg-[#17171B] border border-[#F5B901]/65 hover:border-[#FFD84D] rounded-[20px] transition-all duration-200 active:scale-[0.985] shadow-[0_10px_28px_rgba(0,0,0,0.65)] hover:shadow-[0_0_24px_rgba(245,185,1,0.2)]"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-12 h-12 bg-[#1D1D22] border border-white/15 text-[#F5B901] rounded-full flex items-center justify-center shrink-0 shadow-lg group-hover:scale-105 transition-transform">
                  <ShieldCheck size={23} strokeWidth={2.2} />
                </div>
                <div className="text-left min-w-0">
                  <h3 className="font-extrabold italic text-white text-lg leading-tight truncate">
                    Administrador
                  </h3>
                  <p className="text-xs text-white/65 font-medium mt-0.5 truncate">
                    Gestión y control
                  </p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[#F5B901] shrink-0 group-hover:translate-x-1 transition-transform" />
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="relative z-10 w-full max-w-xs mx-auto px-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex items-center justify-center gap-3">
          <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent to-[#F5B901]/70" />
          <p className="text-[11px] font-bold text-white/65 uppercase tracking-[2.5px] whitespace-nowrap">
            © 2026 Zippy Taxi
          </p>
          <span className="h-[1px] flex-1 bg-gradient-to-l from-transparent to-[#F5B901]/70" />
        </div>

        {/* ADMIN LOGIN MODAL */}
        {showAdminLogin && (
          <div className="fixed inset-0 z-[110] bg-black/90 backdrop-blur-xl flex items-center justify-center p-6 animate-fade-in">
            <div className="bg-[#111115] border border-[#F5B901]/40 w-full max-w-sm rounded-[32px] p-8 shadow-2xl relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-[#FFD84D] via-[#F5B901] to-[#B87E00]" />
              <button
                type="button"
                onClick={() => setShowAdminLogin(false)}
                aria-label="Cerrar"
                className="absolute top-5 right-5 w-10 h-10 rounded-full bg-white/5 border border-white/10 text-white/70 hover:text-white hover:border-[#F5B901]/60 flex items-center justify-center transition-colors"
              >
                <X size={18} />
              </button>

              <div className="flex flex-col items-center mb-6">
                <div className="w-12 h-12 rounded-full bg-[#F5B901]/15 border border-[#F5B901]/50 text-[#F5B901] flex items-center justify-center mb-3">
                  <ShieldCheck size={24} />
                </div>
                <h2 className="text-xl font-extrabold text-white text-center uppercase tracking-widest">
                  Admin Control
                </h2>
              </div>

              <form onSubmit={handleAdminLogin} className="space-y-4">
                <input
                  required
                  placeholder="Usuario Admin"
                  className="w-full p-4 bg-black/60 border border-white/15 rounded-2xl outline-none focus:border-[#F5B901] font-semibold text-white placeholder:text-white/40"
                  value={adminUser}
                  onChange={(e) => {
                    setAdminUser(e.target.value);
                    if (adminError) setAdminError(null);
                  }}
                />
                <div className="relative">
                  <input
                    required
                    type={showPass ? 'text' : 'password'}
                    placeholder="Contraseña"
                    className="w-full p-4 pr-12 bg-black/60 border border-white/15 rounded-2xl outline-none focus:border-[#F5B901] font-semibold text-white placeholder:text-white/40"
                    value={adminPass}
                    onChange={(e) => {
                      setAdminPass(e.target.value);
                      if (adminError) setAdminError(null);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-white/50 hover:text-[#F5B901]"
                  >
                    {showPass ? <EyeOff size={20} /> : <Eye size={20} />}
                  </button>
                </div>
                {adminError && (
                  <p className="text-xs font-bold text-red-400 text-center bg-red-500/10 border border-red-500/30 rounded-xl py-2.5 px-3">
                    {adminError}
                  </p>
                )}
                <button
                  disabled={loading}
                  className="w-full bg-gradient-to-r from-[#FFD629] to-[#F5B901] text-black font-black py-4 rounded-2xl shadow-[0_8px_24px_rgba(245,185,1,0.35)] hover:brightness-105 transition-all flex items-center justify-center gap-2 disabled:opacity-60 uppercase tracking-wider text-sm"
                >
                  {loading ? <Loader2 className="animate-spin" /> : 'Acceder al Panel'}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {renderContent()}
      <InstallPwaPopup />
      <GlobalDialogHost />
    </>
  );
}

export default App;
