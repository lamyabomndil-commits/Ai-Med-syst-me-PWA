import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  Mail,
  Moon,
  Sun,
  UserRound,
  X,
} from "lucide-react";
import type { AuthUser } from "../types";
import { signInWithGooglePopup } from "../utils/firebaseAuth";
import { BrandMark } from "./BrandMark";

const AUTH_TIMEOUT_MS = 12_000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const LANG_STORAGE_KEY = "ai_med_systeme_login_lang";

type LoginLang = "fr" | "ar" | "en" | "es";

interface LoginStrings {
  dir: "ltr" | "rtl";
  label: string;
  back: string;
  backAria: string;
  close: string;
  lightMode: string;
  darkMode: string;
  loginTitle: string;
  registerTitle: string;
  emailLabel: string;
  passwordLabel: string;
  passwordPlaceholderRegister: string;
  showPassword: string;
  hidePassword: string;
  submitLogin: string;
  submitRegister: string;
  verifying: string;
  guest: string;
  switchToRegister: string;
  switchToLogin: string;
  selectLangAria: string;
  errInvalidEmail: string;
  errMissingPassword: string;
  errWeakPassword: string;
  errOffline: string;
  errFallback: string;
  errIncomplete: string;
  errTimeout: string;
  errNetwork: string;
  googleButton: string;
  googleConnecting: string;
  orDivider: string;
  errGoogleCancelled: string;
  errGoogleBlocked: string;
  errGoogleFailed: string;
  freeNote: string;
}

const LOGIN_COPY: Record<LoginLang, LoginStrings> = {
  fr: {
    dir: "ltr",
    label: "Français",
    back: "Retour",
    backAria: "Retour à l'écran principal",
    close: "Fermer",
    lightMode: "Mode clair",
    darkMode: "Mode sombre",
    loginTitle: "Connexion",
    registerTitle: "Créer un compte",
    emailLabel: "Adresse e-mail",
    passwordLabel: "Mot de passe",
    passwordPlaceholderRegister: "8 caractères minimum",
    showPassword: "Afficher le mot de passe",
    hidePassword: "Masquer le mot de passe",
    submitLogin: "Se connecter",
    submitRegister: "Créer un compte",
    verifying: "Vérification...",
    guest: "Continuer en tant qu'invité",
    switchToRegister: "Pas encore de compte ? Créer un compte",
    switchToLogin: "Déjà un compte ? Se connecter",
    selectLangAria: "Choisir la langue",
    errInvalidEmail: "Veuillez saisir une adresse e-mail valide.",
    errMissingPassword: "Veuillez saisir votre mot de passe.",
    errWeakPassword: "Le mot de passe doit contenir au moins 8 caractères.",
    errOffline: "Hors ligne — vous pouvez continuer en tant qu'invité.",
    errFallback: "Impossible de vérifier vos identifiants.",
    errIncomplete: "Réponse du serveur incomplète, veuillez réessayer.",
    errTimeout: "Délai de vérification dépassé, veuillez réessayer.",
    errNetwork: "Connexion au serveur impossible, vérifiez le réseau.",
    googleButton: "Continuer avec Google",
    googleConnecting: "Connexion à Google...",
    orDivider: "ou",
    errGoogleCancelled: "Connexion Google annulée.",
    errGoogleBlocked: "Fenêtre pop-up bloquée, autorisez-la puis réessayez.",
    errGoogleFailed: "Connexion avec Google impossible pour le moment.",
    freeNote: "100 % gratuit · sans abonnement",
  },
  ar: {
    dir: "rtl",
    label: "العربية",
    back: "رجوع",
    backAria: "العودة إلى الشاشة الرئيسية",
    close: "إغلاق",
    lightMode: "الوضع الفاتح",
    darkMode: "الوضع الداكن",
    loginTitle: "تسجيل الدخول",
    registerTitle: "إنشاء حساب",
    emailLabel: "البريد الإلكتروني",
    passwordLabel: "كلمة المرور",
    passwordPlaceholderRegister: "8 أحرف على الأقل",
    showPassword: "إظهار كلمة المرور",
    hidePassword: "إخفاء كلمة المرور",
    submitLogin: "دخول",
    submitRegister: "إنشاء حساب",
    verifying: "جارٍ التحقق...",
    guest: "متابعة كضيف",
    switchToRegister: "ليس لديك حساب؟ إنشاء حساب جديد",
    switchToLogin: "لديك حساب بالفعل؟ تسجيل الدخول",
    selectLangAria: "اختيار اللغة",
    errInvalidEmail: "يُرجى إدخال بريد إلكتروني صحيح.",
    errMissingPassword: "يُرجى إدخال كلمة المرور.",
    errWeakPassword: "يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.",
    errOffline: "لا يوجد اتصال حالياً — يمكنك المتابعة كضيف.",
    errFallback: "تعذّر التحقق من بيانات الدخول.",
    errIncomplete: "استجابة الخادم غير مكتملة، يُرجى المحاولة مجدداً.",
    errTimeout: "انتهت مهلة التحقق، يُرجى المحاولة مجدداً.",
    errNetwork: "تعذّر الاتصال بالخادم، تحقّق من الشبكة وأعد المحاولة.",
    googleButton: "المتابعة باستخدام Google",
    googleConnecting: "جارٍ الربط مع Google...",
    orDivider: "أو",
    errGoogleCancelled: "تم إلغاء تسجيل الدخول عبر Google.",
    errGoogleBlocked: "تم حظر النافذة المنبثقة، اسمح بها ثم أعد المحاولة.",
    errGoogleFailed: "تعذّر تسجيل الدخول عبر Google حالياً.",
    freeNote: "مجاني بالكامل · بدون اشتراكات",
  },
  en: {
    dir: "ltr",
    label: "English",
    back: "Back",
    backAria: "Return to main screen",
    close: "Close",
    lightMode: "Light mode",
    darkMode: "Dark mode",
    loginTitle: "Sign in",
    registerTitle: "Create account",
    emailLabel: "Email address",
    passwordLabel: "Password",
    passwordPlaceholderRegister: "At least 8 characters",
    showPassword: "Show password",
    hidePassword: "Hide password",
    submitLogin: "Sign in",
    submitRegister: "Create account",
    verifying: "Verifying...",
    guest: "Continue as guest",
    switchToRegister: "No account yet? Create one",
    switchToLogin: "Already have an account? Sign in",
    selectLangAria: "Select language",
    errInvalidEmail: "Please enter a valid email address.",
    errMissingPassword: "Please enter your password.",
    errWeakPassword: "Password must be at least 8 characters.",
    errOffline: "You are offline — you can continue as a guest.",
    errFallback: "Could not verify your credentials.",
    errIncomplete: "Incomplete server response, please try again.",
    errTimeout: "Verification timed out, please try again.",
    errNetwork: "Could not reach the server, check your connection.",
    googleButton: "Continue with Google",
    googleConnecting: "Connecting to Google...",
    orDivider: "or",
    errGoogleCancelled: "Google sign-in was cancelled.",
    errGoogleBlocked: "Pop-up was blocked — allow pop-ups and try again.",
    errGoogleFailed: "Could not sign in with Google right now.",
    freeNote: "100% free · no subscriptions",
  },
  es: {
    dir: "ltr",
    label: "Español",
    back: "Volver",
    backAria: "Volver a la pantalla principal",
    close: "Cerrar",
    lightMode: "Modo claro",
    darkMode: "Modo oscuro",
    loginTitle: "Iniciar sesión",
    registerTitle: "Crear cuenta",
    emailLabel: "Correo electrónico",
    passwordLabel: "Contraseña",
    passwordPlaceholderRegister: "Mínimo 8 caracteres",
    showPassword: "Mostrar contraseña",
    hidePassword: "Ocultar contraseña",
    submitLogin: "Entrar",
    submitRegister: "Crear cuenta",
    verifying: "Verificando...",
    guest: "Continuar como invitado",
    switchToRegister: "¿No tienes cuenta? Crear una",
    switchToLogin: "¿Ya tienes cuenta? Iniciar sesión",
    selectLangAria: "Elegir idioma",
    errInvalidEmail: "Introduce un correo electrónico válido.",
    errMissingPassword: "Introduce tu contraseña.",
    errWeakPassword: "La contraseña debe tener al menos 8 caracteres.",
    errOffline: "Sin conexión — puedes continuar como invitado.",
    errFallback: "No se pudieron verificar tus credenciales.",
    errIncomplete: "Respuesta incompleta del servidor, inténtalo de nuevo.",
    errTimeout: "Tiempo de verificación agotado, inténtalo de nuevo.",
    errNetwork: "No se pudo conectar con el servidor.",
    googleButton: "Continuar con Google",
    googleConnecting: "Conectando con Google...",
    orDivider: "o",
    errGoogleCancelled: "Se canceló el inicio de sesión con Google.",
    errGoogleBlocked: "Ventana emergente bloqueada, permítela y reintenta.",
    errGoogleFailed: "No se pudo iniciar sesión con Google.",
    freeNote: "100 % gratis · sin suscripciones",
  },
};

const LANG_OPTIONS: Array<{ code: LoginLang; label: string }> = [
  { code: "fr", label: "Français" },
  { code: "ar", label: "العربية" },
  { code: "en", label: "English" },
  { code: "es", label: "Español" },
];

function loadSavedLang(): LoginLang {
  if (typeof window === "undefined") return "fr";
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === "fr" || saved === "ar" || saved === "en" || saved === "es") {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return "fr";
}

interface LoginViewProps {
  isOpen: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
  onClose: () => void;
  onAuthSuccess: (user: AuthUser, token: string) => void;
}

export function LoginView({
  isOpen,
  isDark,
  onToggleTheme,
  onClose,
  onAuthSuccess,
}: LoginViewProps) {
  const [lang, setLang] = useState<LoginLang>(() => loadSavedLang());
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const langMenuRef = useRef<HTMLDivElement>(null);

  const copy = LOGIN_COPY[lang];
  const isRtl = copy.dir === "rtl";

  const clearPendingRequest = () => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  };

  useEffect(() => {
    if (!isOpen) {
      clearPendingRequest();
      setIsSubmitting(false);
      setErrorMsg(null);
      setShowPassword(false);
      setLangMenuOpen(false);
      setMode("login");
      return;
    }

    const focusTimer = window.setTimeout(() => {
      emailInputRef.current?.focus();
    }, 60);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (langMenuOpen) {
          setLangMenuOpen(false);
          return;
        }
        clearPendingRequest();
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleKeyDown);
      clearPendingRequest();
    };
  }, [isOpen, langMenuOpen, onClose]);

  useEffect(() => {
    if (!langMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(event.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [langMenuOpen]);

  if (!isOpen) return null;

  const handleSelectLang = (nextLang: LoginLang) => {
    setLang(nextLang);
    setLangMenuOpen(false);
    setErrorMsg(null);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, nextLang);
    } catch {
      // Ignore storage errors
    }
  };

  const handleClose = () => {
    clearPendingRequest();
    setIsSubmitting(false);
    setIsGoogleLoading(false);
    onClose();
  };

  const handleGoogleSignIn = async () => {
    if (isSubmitting || isGoogleLoading) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setErrorMsg(copy.errOffline);
      return;
    }

    setErrorMsg(null);
    setIsGoogleLoading(true);
    try {
      const result = await signInWithGooglePopup();
      const userEmail = result.user.email || "";
      if (!userEmail) {
        setErrorMsg(copy.errGoogleFailed);
        return;
      }
      setPassword("");
      onAuthSuccess(
        {
          email: userEmail,
          displayName: result.user.displayName || undefined,
          photoURL: result.user.photoURL || undefined,
          provider: "google",
        },
        result.accessToken
      );
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code?: unknown }).code)
          : "";
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        setErrorMsg(copy.errGoogleCancelled);
      } else if (code === "auth/popup-blocked") {
        setErrorMsg(copy.errGoogleBlocked);
      } else {
        setErrorMsg(copy.errGoogleFailed);
      }
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !EMAIL_PATTERN.test(normalizedEmail)) {
      setErrorMsg(copy.errInvalidEmail);
      return;
    }
    if (!password) {
      setErrorMsg(copy.errMissingPassword);
      return;
    }
    if (mode === "register" && password.length < 8) {
      setErrorMsg(copy.errWeakPassword);
      return;
    }

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setErrorMsg(copy.errOffline);
      return;
    }

    clearPendingRequest();
    const controller = new AbortController();
    abortRef.current = controller;
    let didTimeout = false;

    setErrorMsg(null);
    setIsSubmitting(true);

    timeoutRef.current = window.setTimeout(() => {
      didTimeout = true;
      controller.abort();
    }, AUTH_TIMEOUT_MS);

    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          email: normalizedEmail,
          password,
          lang,
        }),
      });

      let payload: { token?: string; user?: { email?: string }; error?: string } = {};
      try {
        payload = (await response.json()) as {
          token?: string;
          user?: { email?: string };
          error?: string;
        };
      } catch {
        payload = {};
      }

      if (!response.ok) {
        setErrorMsg(payload.error || copy.errFallback);
        return;
      }

      if (!payload.token || !payload.user?.email) {
        setErrorMsg(copy.errIncomplete);
        return;
      }

      setPassword("");
      onAuthSuccess({ email: payload.user.email, provider: "password" }, payload.token);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        if (didTimeout) {
          setErrorMsg(copy.errTimeout);
        }
        return;
      }
      setErrorMsg(copy.errNetwork);
    } finally {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-card-title"
      dir={copy.dir}
      className="login-aurora-canvas fixed inset-0 z-50 flex flex-col overflow-y-auto"
    >
      {/* Subtle cool blueprint dot-grid overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none fixed inset-0 login-dot-grid opacity-70"
      />

      {/* Decorative cool geometric arcs, rosettes, and sweeping waves (static, non-interactive) */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none fixed inset-0 overflow-hidden"
      >
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full opacity-90 dark:opacity-75"
        >
          <defs>
            <linearGradient id="orn-wave-1" x1="0" y1="740" x2="1440" y2="620" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.18" />
              <stop offset="45%" stopColor="#3B82F6" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#6366F1" stopOpacity="0.2" />
            </linearGradient>
            <linearGradient id="orn-wave-2" x1="0" y1="810" x2="1440" y2="690" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#14B8A6" stopOpacity="0.16" />
              <stop offset="50%" stopColor="#0EA5E9" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#4F46E5" stopOpacity="0.16" />
            </linearGradient>
            <linearGradient id="orn-arc-top" x1="0" y1="0" x2="480" y2="420" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#6366F1" stopOpacity="0.06" />
            </linearGradient>
            <linearGradient id="orn-arc-corner" x1="1000" y1="0" x2="1440" y2="380" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#14B8A6" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#4F46E5" stopOpacity="0.28" />
            </linearGradient>
            <linearGradient id="orn-star-soft" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#4F46E5" stopOpacity="0.32" />
            </linearGradient>
          </defs>

          {/* Top-left delicate concentric orbital arcs */}
          <circle cx="80" cy="60" r="190" stroke="url(#orn-arc-top)" strokeWidth="1.2" />
          <circle cx="80" cy="60" r="255" stroke="url(#orn-arc-top)" strokeWidth="1" strokeDasharray="5 9" />
          <circle cx="80" cy="60" r="320" stroke="url(#orn-arc-top)" strokeWidth="0.8" />

          {/* Top-right geometric rosette arcs (subtle Islamic-math symmetry) */}
          <circle cx="1360" cy="90" r="175" stroke="url(#orn-arc-corner)" strokeWidth="1.1" />
          <circle cx="1360" cy="90" r="235" stroke="url(#orn-arc-corner)" strokeWidth="1" strokeDasharray="6 10" />
          <rect
            x="1296"
            y="26"
            width="128"
            height="128"
            rx="14"
            transform="rotate(45 1360 90)"
            stroke="url(#orn-arc-corner)"
            strokeWidth="0.9"
            opacity="0.7"
          />

          {/* Fine celestial 4-point cool accents */}
          <path
            d="M220 210C222 222 228 228 240 230C228 232 222 238 220 250C218 238 212 232 200 230C212 228 218 222 220 210Z"
            fill="url(#orn-star-soft)"
          />
          <path
            d="M1190 250C1191.5 259 1196 263.5 1205 265C1196 266.5 1191.5 271 1190 280C1188.5 271 1184 266.5 1175 265C1184 263.5 1188.5 259 1190 250Z"
            fill="url(#orn-star-soft)"
          />
          <path
            d="M150 610C151.5 618 155 621.5 163 623C155 624.5 151.5 628 150 636C148.5 628 145 624.5 137 623C145 621.5 148.5 618 150 610Z"
            fill="url(#orn-star-soft)"
          />
          <path
            d="M1285 600C1287 611 1293 617 1304 619C1293 621 1287 627 1285 638C1283 627 1277 621 1266 619C1277 617 1283 611 1285 600Z"
            fill="url(#orn-star-soft)"
          />

          {/* Small compass nodes */}
          <circle cx="315" cy="155" r="3" fill="#0EA5E9" fillOpacity="0.28" />
          <circle cx="1110" cy="165" r="2.5" fill="#14B8A6" fillOpacity="0.32" />
          <circle cx="290" cy="695" r="3" fill="#6366F1" fillOpacity="0.24" />
          <circle cx="1145" cy="705" r="2.8" fill="#0EA5E9" fillOpacity="0.26" />

          {/* Sweeping layered cool silk waves at the bottom */}
          <path
            d="M-40 760C220 650 470 830 760 725C1050 620 1240 735 1490 655L1490 930L-40 930Z"
            fill="url(#orn-wave-1)"
          />
          <path
            d="M-40 820C260 720 530 875 830 770C1110 672 1290 795 1490 720L1490 930L-40 930Z"
            fill="url(#orn-wave-2)"
          />
          <path
            d="M-40 758C220 648 470 828 760 723C1050 618 1240 733 1490 653"
            stroke="#38BDF8"
            strokeOpacity="0.24"
            strokeWidth="1.2"
          />
        </svg>
      </div>

      {/* Static non-animated cool-toned watermark behind the card (5.5% light, 3% dark) */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none fixed inset-0 flex items-center justify-center overflow-hidden"
      >
        <svg
          viewBox="0 0 640 640"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-[540px] h-[540px] sm:w-[680px] sm:h-[680px] opacity-[0.055] dark:opacity-[0.03]"
        >
          <defs>
            <linearGradient id="wm-star-cool" x1="80" y1="60" x2="290" y2="290" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0EA5E9" />
              <stop offset="50%" stopColor="#3B82F6" />
              <stop offset="100%" stopColor="#4F46E5" />
            </linearGradient>
            <linearGradient id="wm-div-cool" x1="330" y1="240" x2="540" y2="450" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#06B6D4" />
              <stop offset="55%" stopColor="#2563EB" />
              <stop offset="100%" stopColor="#4338CA" />
            </linearGradient>
            <linearGradient id="wm-wave-cool" x1="90" y1="450" x2="520" y2="540" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#14B8A6" />
              <stop offset="50%" stopColor="#0EA5E9" />
              <stop offset="100%" stopColor="#6366F1" />
            </linearGradient>
          </defs>

          {/* 4-point colored star */}
          <path
            d="M195 72C205 150 236 181 314 191C236 201 205 232 195 310C185 232 154 201 76 191C154 181 185 150 195 72Z"
            fill="url(#wm-star-cool)"
          />

          {/* Division symbol ÷ */}
          <circle cx="445" cy="256" r="24" fill="url(#wm-div-cool)" />
          <rect x="355" y="318" width="180" height="36" rx="18" fill="url(#wm-div-cool)" />
          <circle cx="445" cy="416" r="24" fill="url(#wm-div-cool)" />

          {/* Smooth wave ~ */}
          <path
            d="M108 492C162 414 236 414 294 492C352 570 426 570 480 492"
            stroke="url(#wm-wave-cool)"
            strokeWidth="28"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      </div>

      {/* Minimal top bar with Back, Language selector, and Light/Dark switch */}
      <div className="relative z-20 h-14 shrink-0 flex items-center justify-between gap-2 px-4 sm:px-6">
        <button
          type="button"
          onClick={handleClose}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface/90 border border-hairline-strong text-[13.5px] font-bold text-ink hover:border-accent/50 transition-colors cursor-pointer whitespace-nowrap"
          aria-label={copy.backAria}
        >
          {isRtl ? (
            <ArrowRight className="w-4 h-4 stroke-[2.2]" />
          ) : (
            <ArrowLeft className="w-4 h-4 stroke-[2.2]" />
          )}
          <span>{copy.back}</span>
        </button>

        <div className="flex items-center gap-2">
          {/* Language selector dropdown */}
          <div ref={langMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setLangMenuOpen((prev) => !prev)}
              aria-haspopup="listbox"
              aria-expanded={langMenuOpen}
              aria-label={copy.selectLangAria}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-surface/90 border border-hairline-strong text-[13px] font-bold text-ink hover:border-accent/50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 stroke-[2.1]" />
              <span>{copy.label}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-80" />
            </button>

            {langMenuOpen && (
              <div
                role="listbox"
                aria-label={copy.selectLangAria}
                className={`absolute top-11 ${isRtl ? "left-0" : "right-0"} z-40 w-36 rounded-2xl bg-surface border border-hairline-strong shadow-[0_14px_34px_-12px_rgba(15,23,42,0.18)] dark:shadow-[0_14px_34px_-12px_rgba(0,0,0,0.6)] p-1.5`}
              >
                {LANG_OPTIONS.map((option) => {
                  const active = option.code === lang;
                  return (
                    <button
                      key={option.code}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => handleSelectLang(option.code)}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] transition-colors cursor-pointer ${
                        active
                          ? "bg-accent-soft text-accent font-semibold"
                          : "text-ink-secondary hover:bg-sidebar hover:text-ink font-medium"
                      }`}
                    >
                      <span>{option.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            className="w-9 h-9 rounded-full bg-surface/80 border border-hairline text-ink-secondary hover:text-ink hover:border-hairline-strong inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label={isDark ? copy.lightMode : copy.darkMode}
            title={isDark ? copy.lightMode : copy.darkMode}
          >
            {isDark ? (
              <Sun className="w-[17px] h-[17px] stroke-[1.8]" />
            ) : (
              <Moon className="w-[17px] h-[17px] stroke-[1.8]" />
            )}
          </button>
        </div>
      </div>

      {/* Centered serene auth card with luminous cool gradient frame & ornamental sheen */}
      <div className="relative z-10 flex-1 flex items-center justify-center px-4 pb-10 pt-2">
        <div className="login-card-ring w-full max-w-[426px] rounded-[30px]">
          <div className="login-card-surface relative overflow-hidden backdrop-blur-xl rounded-[28.5px] px-6 sm:px-8 py-7 sm:py-8">
            {/* Delicate cool prism sheen along the top edge of the card */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-sky-200/35 via-cyan-100/18 to-transparent dark:from-sky-500/15 dark:via-teal-500/8 dark:to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-10 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-cyan-400/70 to-transparent"
            />

            <button
              type="button"
              onClick={handleClose}
              aria-label={copy.close}
              title={copy.close}
              className={`absolute top-4 ${isRtl ? "left-4" : "right-4"} z-10 w-8 h-8 rounded-full text-ink-muted hover:text-ink hover:bg-sky-500/10 dark:hover:bg-sky-300/10 inline-flex items-center justify-center transition-colors cursor-pointer`}
            >
              <X className="w-4 h-4 stroke-[1.9]" />
            </button>

            <div className="relative flex flex-col items-center text-center mb-6">
              <div className="relative mb-4 flex items-center justify-center">
                {/* Tiny cool decorative hairline ring around emblem */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-2 rounded-full border border-dashed border-sky-400/35 dark:border-cyan-400/25"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-3.5 rounded-full bg-gradient-to-tr from-cyan-300/25 via-sky-300/20 to-indigo-300/25 blur-md dark:from-cyan-500/20 dark:via-sky-500/15 dark:to-indigo-500/20"
                />
                <div className="relative w-14 h-14 rounded-full emblem-orb flex items-center justify-center">
                  <BrandMark className="w-10 h-10" />
                </div>
              </div>

              <h1
                id="login-card-title"
                className="text-[21px] sm:text-[23px] font-bold tracking-tight text-ink leading-snug"
              >
                {mode === "login" ? copy.loginTitle : copy.registerTitle} —{" "}
                <span dir="ltr" className="font-display-brand font-bold whitespace-nowrap">
                  Ai Med système
                </span>
              </h1>
              <p className="mt-1.5 text-[13px] font-semibold text-ink-secondary">
                {copy.freeNote}
              </p>
              <div
                aria-hidden="true"
                className="mt-2.5 flex items-center gap-2 w-28"
              >
                <span className="h-px flex-1 bg-gradient-to-r from-transparent to-cyan-400/60" />
                <span className="w-1.5 h-1.5 rotate-45 bg-gradient-to-br from-cyan-400 to-indigo-500 rounded-[1px]" />
                <span className="h-px flex-1 bg-gradient-to-l from-transparent to-indigo-400/60" />
              </div>
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-[13.5px] font-bold text-ink mb-1.5"
                >
                  {copy.emailLabel}
                </label>
                <div className="relative">
                  <Mail
                    className={`pointer-events-none absolute ${isRtl ? "right-3.5" : "left-3.5"} top-1/2 -translate-y-1/2 w-4 h-4 text-ink-secondary stroke-[2.1]`}
                    aria-hidden="true"
                  />
                  <input
                    ref={emailInputRef}
                    id="auth-email"
                    name="email"
                    type="email"
                    dir="ltr"
                    autoComplete="email"
                    inputMode="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    className={`w-full h-11 rounded-2xl bg-sidebar border border-hairline-strong focus:border-accent ${
                      isRtl ? "pl-4 pr-10" : "pl-10 pr-4"
                    } text-[15px] font-semibold text-ink placeholder:text-ink-muted/80 placeholder:font-semibold text-left transition-colors`}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-[13.5px] font-bold text-ink mb-1.5"
                >
                  {copy.passwordLabel}
                </label>
                <div className="relative">
                  <Lock
                    className={`pointer-events-none absolute ${isRtl ? "right-3.5" : "left-3.5"} top-1/2 -translate-y-1/2 w-4 h-4 text-ink-secondary stroke-[2.1]`}
                    aria-hidden="true"
                  />
                  <input
                    id="auth-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    dir="ltr"
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    placeholder={mode === "login" ? "••••••••" : copy.passwordPlaceholderRegister}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    className={`w-full h-11 rounded-2xl bg-sidebar border border-hairline-strong focus:border-accent ${
                      isRtl ? "pl-11 pr-10" : "pl-10 pr-11"
                    } text-[15px] font-semibold text-ink placeholder:text-ink-muted/80 placeholder:font-semibold text-left transition-colors`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? copy.hidePassword : copy.showPassword}
                    title={showPassword ? copy.hidePassword : copy.showPassword}
                    className={`absolute ${isRtl ? "left-2" : "right-2"} top-1/2 -translate-y-1/2 w-8 h-8 rounded-xl text-ink-secondary hover:text-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center justify-center transition-colors cursor-pointer`}
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4 stroke-[2.1]" />
                    ) : (
                      <Eye className="w-4 h-4 stroke-[2.1]" />
                    )}
                  </button>
                </div>
              </div>

              {/* Concise single-line error message */}
              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-center gap-2 h-9 px-3 rounded-xl bg-danger-bg border border-danger-border text-danger text-[13px] font-bold"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 stroke-[2.2]" aria-hidden="true" />
                  <span className="truncate">{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting || isGoogleLoading}
                className="login-submit-btn w-full h-11 rounded-2xl text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{copy.verifying}</span>
                  </>
                ) : mode === "login" ? (
                  <span>{copy.submitLogin}</span>
                ) : (
                  <span>{copy.submitRegister}</span>
                )}
              </button>
            </form>

            <div className="my-4 flex items-center gap-3" aria-hidden="true">
              <div className="h-px flex-1 bg-hairline-strong" />
              <span className="text-[12.5px] text-ink-secondary font-bold">{copy.orDivider}</span>
              <div className="h-px flex-1 bg-hairline-strong" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isSubmitting || isGoogleLoading}
              className="w-full h-11 rounded-2xl bg-white dark:bg-[#1a2234] border border-hairline-strong hover:bg-[#f8fafc] dark:hover:bg-[#222d44] text-[#0f172a] dark:text-[#f8fafc] text-[14.5px] font-bold inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed shadow-[0_1px_2px_rgba(15,23,42,0.06)] dark:shadow-none"
            >
              {isGoogleLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-accent" />
                  <span>{copy.googleConnecting}</span>
                </>
              ) : (
                <>
                  <svg
                    viewBox="0 0 48 48"
                    className="w-[18px] h-[18px] shrink-0"
                    aria-hidden="true"
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                  <span>{copy.googleButton}</span>
                </>
              )}
            </button>

            <div className="mt-2.5">
              <button
                type="button"
                onClick={handleClose}
                disabled={isGoogleLoading}
                className="w-full h-11 rounded-2xl bg-transparent border border-hairline-strong hover:bg-sidebar text-ink text-[14.5px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                <UserRound className="w-4 h-4 stroke-[2.2]" />
                <span>{copy.guest}</span>
              </button>
            </div>

            <div className="mt-5 text-center">
              <button
                type="button"
                onClick={() => {
                  setMode((prev) => (prev === "login" ? "register" : "login"));
                  setErrorMsg(null);
                }}
                className="text-[13.5px] font-bold text-ink-secondary hover:text-accent transition-colors cursor-pointer"
              >
                {mode === "login" ? copy.switchToRegister : copy.switchToLogin}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
