import "dotenv/config";
import express from "express";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";
import {
  STUDY_AI_CONFIG,
  buildStudyInputText,
  buildStudySystemInstruction,
  type StudyAction,
  type StudySubject,
} from "./server/promptConfig.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const REQUEST_TIMEOUT_MS = STUDY_AI_CONFIG.requestTimeoutMs;
const FLASHCARD_TIMEOUT_MS = STUDY_AI_CONFIG.flashcardTimeoutMs;
const MAX_IMAGE_BASE64_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

interface HistoryMessage {
  role: "user" | "assistant";
  text: string;
}

interface ImagePayload {
  data: string;
  mimeType: string;
}

interface AskRequestBody {
  message?: string;
  action?: StudyAction;
  subject?: StudySubject;
  level?: string;
  image?: ImagePayload | null;
  history?: HistoryMessage[];
  sameDifficultyNewNumbers?: boolean;
}

interface FlashcardRequestBody {
  question?: string;
  answer?: string;
  subject?: StudySubject;
  level?: string;
}

interface AuthRequestBody {
  email?: string;
  password?: string;
  lang?: string;
}

type AuthLang = "fr" | "ar" | "en" | "es";

const AUTH_ERRORS: Record<AuthLang, Record<string, string>> = {
  fr: {
    RATE_LIMITED: "Trop de tentatives, veuillez patienter quelques minutes.",
    INVALID_EMAIL: "Veuillez saisir une adresse e-mail valide.",
    INVALID_PASSWORD: "Veuillez saisir votre mot de passe.",
    INVALID_CREDENTIALS: "Adresse e-mail ou mot de passe incorrect.",
    WEAK_PASSWORD: "Le mot de passe doit contenir au moins 8 caractères.",
    EMAIL_EXISTS: "Cette adresse e-mail est déjà utilisée.",
    AUTH_ERROR: "Impossible de vérifier vos identifiants actuellement.",
    UNAUTHORIZED: "Session inactive ou expirée.",
  },
  ar: {
    RATE_LIMITED: "محاولات كثيرة متتالية، يُرجى الانتظار بضع دقائق ثم المحاولة مجدداً.",
    INVALID_EMAIL: "يُرجى إدخال بريد إلكتروني صحيح.",
    INVALID_PASSWORD: "يُرجى إدخال كلمة المرور.",
    INVALID_CREDENTIALS: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    WEAK_PASSWORD: "يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.",
    EMAIL_EXISTS: "هذا البريد الإلكتروني مسجّل مسبقاً، اضغط «دخول».",
    AUTH_ERROR: "تعذّر التحقق من بيانات الدخول حالياً.",
    UNAUTHORIZED: "انتهت صلاحية الجلسة أو أنها غير مفعّلة.",
  },
  en: {
    RATE_LIMITED: "Too many attempts, please wait a few minutes.",
    INVALID_EMAIL: "Please enter a valid email address.",
    INVALID_PASSWORD: "Please enter your password.",
    INVALID_CREDENTIALS: "Incorrect email address or password.",
    WEAK_PASSWORD: "Password must be at least 8 characters.",
    EMAIL_EXISTS: "This email address is already registered.",
    AUTH_ERROR: "Unable to verify credentials right now.",
    UNAUTHORIZED: "Session inactive or expired.",
  },
  es: {
    RATE_LIMITED: "Demasiados intentos, espera unos minutos.",
    INVALID_EMAIL: "Introduce un correo electrónico válido.",
    INVALID_PASSWORD: "Introduce tu contraseña.",
    INVALID_CREDENTIALS: "Correo electrónico o contraseña incorrectos.",
    WEAK_PASSWORD: "La contraseña debe tener al menos 8 caracteres.",
    EMAIL_EXISTS: "Este correo electrónico ya está registrado.",
    AUTH_ERROR: "No se pudieron verificar las credenciales.",
    UNAUTHORIZED: "Sesión inactiva o caducada.",
  },
};

function resolveAuthLang(raw: unknown): AuthLang {
  if (raw === "ar" || raw === "en" || raw === "es" || raw === "fr") return raw;
  return "fr";
}

interface StoredAuthUser {
  email: string;
  salt: string;
  hash: string;
  createdAt: number;
}

interface AuthTokenPayload {
  sub: string;
  jti: string;
  iat: number;
  exp: number;
}

const VALID_ACTIONS = new Set<StudyAction>([
  "default",
  "detailed_solution",
  "correct_attempt",
  "generate_similar",
  "hint_only",
]);

const VALID_SUBJECTS = new Set<StudySubject>([
  "auto",
  "math",
  "physics",
  "svt",
  "arabic",
  "french",
  "history",
  "other",
]);

function isProbablyFrench(text: string): boolean {
  if (!text) return false;
  const arabicMatches = text.match(/[\u0600-\u06FF]/g)?.length ?? 0;
  const latinMatches = text.match(/[a-zA-ZÀ-ÿ]/g)?.length ?? 0;
  return latinMatches > arabicMatches && latinMatches > 4;
}

function formatErrorResponse(err: unknown, preferFrench: boolean): {
  status: number;
  code: string;
  message: string;
} {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (lower.includes("timeout") || lower.includes("aborted") || lower.includes("etimedout")) {
    return {
      status: 504,
      code: "TIMEOUT",
      message: preferFrench
        ? "Le délai d'attente (42 s) a été dépassé. Veuillez réessayer ou envoyer une image plus légère."
        : "انتهت مهلة الانتظار (42 ثانية) دون وصول رد. يمكنك إعادة المحاولة أو إرسال صورة أوضح وأصغر حجماً.",
    };
  }

  if (
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid") ||
    lower.includes("permission_denied") ||
    lower.includes("403")
  ) {
    return {
      status: 403,
      code: "AUTH_ERROR",
      message: preferFrench
        ? "La clé API configurée semble invalide ou non autorisée. Vérifiez-la dans le panneau Settings > Secrets."
        : "مفتاح الخدمة غير صالح أو غير مصرّح له. يُرجى التحقق منه عبر لوحة Settings > Secrets.",
    };
  }

  if (lower.includes("resource_exhausted") || lower.includes("429") || lower.includes("quota")) {
    return {
      status: 429,
      code: "RATE_LIMIT",
      message: preferFrench
        ? "Limite de requêtes temporairement atteinte. Patientez quelques secondes puis réessayez."
        : "تم بلوغ الحد المؤقت للطلبات. انتظر بضع ثوانٍ ثم اضغط على «إعادة المحاولة».",
    };
  }

  if (lower.includes("not_found") || lower.includes("404")) {
    return {
      status: 502,
      code: "MODEL_NOT_FOUND",
      message: preferFrench
        ? "Le service d'analyse est temporairement indisponible. Réessayez dans un instant."
        : "خدمة التحليل غير متاحة مؤقتاً. يُرجى إعادة المحاولة بعد قليل.",
    };
  }

  if (lower.includes("fetch failed") || lower.includes("econnreset") || lower.includes("enotfound")) {
    return {
      status: 503,
      code: "NETWORK_ERROR",
      message: preferFrench
        ? "Connexion au service interrompue. Vérifiez votre réseau puis réessayez."
        : "انقطع الاتصال بالخدمة. تحقّق من الشبكة ثم أعد المحاولة.",
    };
  }

  return {
    status: 502,
    code: "UPSTREAM_ERROR",
    message: preferFrench
      ? "Impossible de générer une réponse pour le moment. Veuillez réessayer."
      : "تعذّر إعداد الإجابة في هذه اللحظة. يُرجى إعادة المحاولة.",
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error("REQUEST_TIMEOUT"));
      }
    }, ms);

    promise
      .then((value) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(value);
        }
      })
      .catch((error) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(error);
        }
      });
  });
}

function sanitizeImagePayload(image: unknown): {
  valid: ImagePayload | null;
  error?: string;
} {
  if (!image) {
    return { valid: null };
  }
  if (typeof image !== "object" || image === null) {
    return { valid: null, error: "صيغة الصورة غير صالحة." };
  }
  const candidate = image as Record<string, unknown>;
  const rawMime = typeof candidate.mimeType === "string" ? candidate.mimeType.trim().toLowerCase() : "";
  const rawData = typeof candidate.data === "string" ? candidate.data.trim() : "";

  if (!rawData || !ALLOWED_MIME_TYPES.has(rawMime)) {
    return {
      valid: null,
      error: "نوع الصورة غير مدعوم. يُرجى رفع صورة بصيغة JPG أو PNG أو WEBP.",
    };
  }

  const normalizedMime = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
  const cleanedBase64 = rawData.includes(",") ? rawData.split(",").pop() ?? "" : rawData;

  if (!cleanedBase64 || cleanedBase64.length > MAX_IMAGE_BASE64_BYTES) {
    return {
      valid: null,
      error: "حجم الصورة كبير جداً. يُرجى اختيار صورة أصغر أو قصّ التمرين بوضوح.",
    };
  }

  if (!/^[A-Za-z0-9+/=\s]+$/.test(cleanedBase64)) {
    return { valid: null, error: "بيانات الصورة غير صالحة." };
  }

  return {
    valid: {
      data: cleanedBase64.replace(/\s+/g, ""),
      mimeType: normalizedMime,
    },
  };
}

const AUTH_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const AUTH_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const AUTH_RATE_WINDOW_MS = 15 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 15;
const AUTH_DATA_DIR = path.resolve(__dirname, ".data");
const AUTH_USERS_FILE = path.join(AUTH_DATA_DIR, "users.json");

function hashPasswordScrypt(password: string, saltHex: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, saltHex, 64, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

function loadStoredUsers(): Map<string, StoredAuthUser> {
  const map = new Map<string, StoredAuthUser>();
  try {
    if (!fs.existsSync(AUTH_USERS_FILE)) return map;
    const raw = fs.readFileSync(AUTH_USERS_FILE, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (
          item &&
          typeof item === "object" &&
          typeof (item as StoredAuthUser).email === "string" &&
          typeof (item as StoredAuthUser).salt === "string" &&
          typeof (item as StoredAuthUser).hash === "string"
        ) {
          const entry = item as StoredAuthUser;
          map.set(entry.email.toLowerCase(), {
            email: entry.email.toLowerCase(),
            salt: entry.salt,
            hash: entry.hash,
            createdAt: typeof entry.createdAt === "number" ? entry.createdAt : Date.now(),
          });
        }
      }
    }
  } catch (err) {
    console.error("[Ai Med système] Failed to read stored auth records:", err instanceof Error ? err.message : err);
  }
  return map;
}

function saveStoredUsers(users: Map<string, StoredAuthUser>): void {
  try {
    if (!fs.existsSync(AUTH_DATA_DIR)) {
      fs.mkdirSync(AUTH_DATA_DIR, { recursive: true, mode: 0o700 });
    }
    const serialized = JSON.stringify(Array.from(users.values()), null, 2);
    fs.writeFileSync(AUTH_USERS_FILE, serialized, { encoding: "utf8", mode: 0o600 });
  } catch (err) {
    console.error("[Ai Med système] Failed to save auth records:", err instanceof Error ? err.message : err);
  }
}

async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "15mb" }));

  const sessionSecret = process.env.AUTH_SESSION_SECRET?.trim()
    ? Buffer.from(process.env.AUTH_SESSION_SECRET.trim(), "utf8")
    : crypto.randomBytes(32);

  const authUsers = loadStoredUsers();
  const revokedTokens = new Map<string, number>();
  const authAttempts = new Map<string, number[]>();

  // Optional env-configured account (hashed immediately in memory, never stored plaintext)
  const envAuthEmail = process.env.AUTH_EMAIL?.trim().toLowerCase() || "";
  const envAuthPassword = process.env.AUTH_PASSWORD || "";
  const envAuthRecord: StoredAuthUser | null =
    envAuthEmail && AUTH_EMAIL_REGEX.test(envAuthEmail) && envAuthPassword.length >= 6
      ? (() => {
          const salt = crypto.randomBytes(16).toString("hex");
          const hash = crypto.scryptSync(envAuthPassword, salt, 64).toString("hex");
          return { email: envAuthEmail, salt, hash, createdAt: Date.now() };
        })()
      : null;

  const isRateLimited = (ip: string): boolean => {
    const now = Date.now();
    const history = (authAttempts.get(ip) ?? []).filter((t) => now - t < AUTH_RATE_WINDOW_MS);
    authAttempts.set(ip, history);
    return history.length >= AUTH_MAX_ATTEMPTS;
  };

  const recordAuthAttempt = (ip: string): void => {
    const now = Date.now();
    const history = (authAttempts.get(ip) ?? []).filter((t) => now - t < AUTH_RATE_WINDOW_MS);
    history.push(now);
    authAttempts.set(ip, history);
  };

  const signAuthToken = (email: string): string => {
    const now = Date.now();
    const payload: AuthTokenPayload = {
      sub: email,
      jti: crypto.randomBytes(16).toString("hex"),
      iat: now,
      exp: now + AUTH_SESSION_TTL_MS,
    };
    const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
    const sig = crypto.createHmac("sha256", sessionSecret).update(encoded).digest("base64url");
    return `${encoded}.${sig}`;
  };

  const verifyAuthToken = (token: string): AuthTokenPayload | null => {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encoded, providedSig] = parts;
    if (!encoded || !providedSig) return null;

    const expectedSig = crypto
      .createHmac("sha256", sessionSecret)
      .update(encoded)
      .digest("base64url");
    const a = Buffer.from(providedSig, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    try {
      const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as AuthTokenPayload;
      if (
        !payload ||
        typeof payload.sub !== "string" ||
        typeof payload.jti !== "string" ||
        typeof payload.exp !== "number"
      ) {
        return null;
      }
      const now = Date.now();
      if (payload.exp <= now) return null;
      for (const [jti, exp] of revokedTokens.entries()) {
        if (exp <= now) revokedTokens.delete(jti);
      }
      if (revokedTokens.has(payload.jti)) return null;
      return payload;
    } catch {
      return null;
    }
  };

  const extractBearerToken = (req: express.Request): string | null => {
    const header = req.headers.authorization;
    if (typeof header !== "string" || !header.startsWith("Bearer ")) return null;
    const token = header.slice(7).trim();
    return token.length > 0 && token.length < 2048 ? token : null;
  };

  const geminiApiKey = process.env.GEMINI_API_KEY?.trim() || "";
  const ai = geminiApiKey
    ? new GoogleGenAI({
        apiKey: geminiApiKey,
        httpOptions: {
          headers: { "User-Agent": "aistudio-build" },
        },
      })
    : null;

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/auth/login", async (req, res) => {
    const body = (req.body ?? {}) as AuthRequestBody;
    const lang = resolveAuthLang(body.lang);
    const msgs = AUTH_ERRORS[lang];

    const ip = req.ip || req.socket.remoteAddress || "unknown";
    if (isRateLimited(ip)) {
      res.status(429).json({
        code: "RATE_LIMITED",
        error: msgs.RATE_LIMITED,
      });
      return;
    }

    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || email.length > 254 || !AUTH_EMAIL_REGEX.test(email)) {
      res.status(400).json({
        code: "INVALID_EMAIL",
        error: msgs.INVALID_EMAIL,
      });
      return;
    }

    if (!password || password.length > 128) {
      res.status(400).json({
        code: "INVALID_PASSWORD",
        error: msgs.INVALID_PASSWORD,
      });
      return;
    }

    recordAuthAttempt(ip);

    const record =
      envAuthRecord && envAuthRecord.email === email
        ? envAuthRecord
        : authUsers.get(email) ?? null;

    if (!record) {
      // Constant-work dummy hash to avoid user enumeration via timing
      await hashPasswordScrypt(password, "00000000000000000000000000000000");
      res.status(401).json({
        code: "INVALID_CREDENTIALS",
        error: msgs.INVALID_CREDENTIALS,
      });
      return;
    }

    try {
      const derived = await hashPasswordScrypt(password, record.salt);
      const expected = Buffer.from(record.hash, "hex");
      const matches = derived.length === expected.length && crypto.timingSafeEqual(derived, expected);

      if (!matches) {
        res.status(401).json({
          code: "INVALID_CREDENTIALS",
          error: msgs.INVALID_CREDENTIALS,
        });
        return;
      }

      authAttempts.delete(ip);
      const token = signAuthToken(record.email);
      res.json({
        token,
        user: { email: record.email },
      });
    } catch {
      res.status(500).json({
        code: "AUTH_ERROR",
        error: msgs.AUTH_ERROR,
      });
    }
  });

  app.post("/api/auth/register", async (req, res) => {
    const body = (req.body ?? {}) as AuthRequestBody;
    const lang = resolveAuthLang(body.lang);
    const msgs = AUTH_ERRORS[lang];

    const ip = req.ip || req.socket.remoteAddress || "unknown";
    if (isRateLimited(ip)) {
      res.status(429).json({
        code: "RATE_LIMITED",
        error: msgs.RATE_LIMITED,
      });
      return;
    }

    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || email.length > 254 || !AUTH_EMAIL_REGEX.test(email)) {
      res.status(400).json({
        code: "INVALID_EMAIL",
        error: msgs.INVALID_EMAIL,
      });
      return;
    }

    if (password.length < 8 || password.length > 128) {
      res.status(400).json({
        code: "WEAK_PASSWORD",
        error: msgs.WEAK_PASSWORD,
      });
      return;
    }

    recordAuthAttempt(ip);

    if (authUsers.has(email) || (envAuthRecord && envAuthRecord.email === email)) {
      res.status(409).json({
        code: "EMAIL_EXISTS",
        error: msgs.EMAIL_EXISTS,
      });
      return;
    }

    try {
      const salt = crypto.randomBytes(16).toString("hex");
      const hash = (await hashPasswordScrypt(password, salt)).toString("hex");
      const record: StoredAuthUser = {
        email,
        salt,
        hash,
        createdAt: Date.now(),
      };
      authUsers.set(email, record);
      saveStoredUsers(authUsers);

      const token = signAuthToken(email);
      res.status(201).json({
        token,
        user: { email },
      });
    } catch {
      res.status(500).json({
        code: "AUTH_ERROR",
        error: msgs.AUTH_ERROR,
      });
    }
  });

  app.get("/api/auth/me", (req, res) => {
    const lang = resolveAuthLang(req.query.lang);
    const msgs = AUTH_ERRORS[lang];
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({
        code: "UNAUTHORIZED",
        error: msgs.UNAUTHORIZED,
      });
      return;
    }
    const payload = verifyAuthToken(token);
    if (!payload) {
      res.status(401).json({
        code: "UNAUTHORIZED",
        error: msgs.UNAUTHORIZED,
      });
      return;
    }
    res.json({
      user: { email: payload.sub },
    });
  });

  app.post("/api/auth/logout", (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      const payload = verifyAuthToken(token);
      if (payload) {
        revokedTokens.set(payload.jti, payload.exp);
      }
    }
    res.json({ ok: true });
  });

  const handleStudyChat = async (req: express.Request, res: express.Response) => {
    const body = (req.body ?? {}) as AskRequestBody;
    const rawMessage = typeof body.message === "string" ? body.message.trim().slice(0, 8000) : "";
    const preferFrench = isProbablyFrench(rawMessage);

    if (!ai) {
      res.status(503).json({
        code: "MISSING_KEY",
        error: preferFrench
          ? "La clé API Gemini n'est pas configurée côté serveur. Vérifiez Settings > Secrets."
          : "مفتاح الخدمة غير مضبوط حالياً على الخادم. يُرجى التحقق من Settings > Secrets.",
      });
      return;
    }

    const action: StudyAction =
      body.action && VALID_ACTIONS.has(body.action) ? body.action : "default";
    const subject: StudySubject =
      body.subject && VALID_SUBJECTS.has(body.subject) ? body.subject : "auto";
    const level = typeof body.level === "string" ? body.level.trim().slice(0, 80) : "";
    const sameDifficultyNewNumbers = Boolean(body.sameDifficultyNewNumbers);

    const { valid: validImage, error: imageError } = sanitizeImagePayload(body.image);
    if (imageError) {
      res.status(400).json({ code: "INVALID_IMAGE", error: imageError });
      return;
    }

    const history = Array.isArray(body.history) ? body.history : [];

    if (!rawMessage && !validImage && !(history.length > 0 && action !== "default")) {
      res.status(400).json({
        code: "EMPTY_REQUEST",
        error: preferFrench
          ? "Écrivez votre question ou importez la photo d'un exercice avant d'envoyer."
          : "اكتب سؤالك أو ارفع صورة الفرض قبل الإرسال.",
      });
      return;
    }

    const systemInstruction = buildStudySystemInstruction(
      subject,
      action,
      level,
      sameDifficultyNewNumbers
    );
    const composedPrompt = buildStudyInputText(
      rawMessage,
      action,
      Boolean(validImage),
      history,
      sameDifficultyNewNumbers
    );

    const inputContent = validImage
      ? [
          {
            type: "image" as const,
            mime_type: validImage.mimeType,
            data: validImage.data,
          },
          {
            type: "text" as const,
            text: composedPrompt,
          },
        ]
      : composedPrompt;

    try {
      const interaction = await withTimeout(
        ai.interactions.create({
          model: STUDY_AI_CONFIG.model,
          input: inputContent,
          system_instruction: systemInstruction,
          generation_config: {
            temperature: STUDY_AI_CONFIG.temperature,
            thinking_level: STUDY_AI_CONFIG.thinkingLevel,
          },
          store: false,
        }),
        REQUEST_TIMEOUT_MS
      );

      const answerText = interaction.output_text?.trim();
      if (!answerText) {
        res.status(502).json({
          code: "EMPTY_OUTPUT",
          error: preferFrench
            ? "Aucune réponse exploitable n'a été retournée. Veuillez réessayer."
            : "لم يعُد الطلب بإجابة واضحة. يُرجى إعادة المحاولة.",
        });
        return;
      }

      const rawSteps = Array.isArray(interaction.steps) ? interaction.steps : [];
      const thinkingSummary = rawSteps
        .filter((step) => step && typeof step === "object" && (step as { type?: string }).type === "thought")
        .map((step) => {
          const summary = (step as { summary?: Array<{ type?: string; text?: string }> }).summary;
          if (!Array.isArray(summary)) return "";
          return summary
            .filter((block) => block && block.type === "text" && typeof block.text === "string")
            .map((block) => block.text ?? "")
            .join("")
            .trim();
        })
        .filter(Boolean)
        .join("\n\n")
        .trim();

      res.json({
        answer: answerText,
        thinkingSummary: thinkingSummary || undefined,
        action,
        subject,
      });
    } catch (error) {
      console.error("[Ai Med système] Error handling /api/study/ask:", error instanceof Error ? error.message : error);
      const formatted = formatErrorResponse(error, preferFrench);
      res.status(formatted.status).json({
        code: formatted.code,
        error: formatted.message,
      });
    }
  };

  // Serve both /api/study/ask and centralized alias /api/chat (HTTP/REST only)
  app.post("/api/study/ask", handleStudyChat);
  app.post("/api/chat", handleStudyChat);

  // Extract a crisp exam revision flashcard from any Q&A turn
  app.post("/api/study/flashcard", async (req, res) => {
    const body = (req.body ?? {}) as FlashcardRequestBody;
    const question = typeof body.question === "string" ? body.question.trim().slice(0, 2000) : "";
    const answer = typeof body.answer === "string" ? body.answer.trim().slice(0, 4000) : "";
    const preferFrench = isProbablyFrench(`${question}\n${answer}`);

    if (!ai) {
      res.status(503).json({
        code: "MISSING_KEY",
        error: preferFrench
          ? "La clé API n'est pas configurée côté serveur."
          : "مفتاح الخدمة غير مضبوط حالياً على الخادم.",
      });
      return;
    }

    if (!answer) {
      res.status(400).json({
        code: "EMPTY_CONTENT",
        error: preferFrench
          ? "Contenu insuffisant pour créer une fiche."
          : "المحتوى غير كافٍ لإنشاء بطاقة مراجعة.",
      });
      return;
    }

    try {
      const interaction = await withTimeout(
        ai.interactions.create({
          model: "gemini-helium",
          input: `السؤال أو التمرين:\n${question || "(تمرين مرفق بصورة)"}\n\nالحل أو التوضيح:\n${answer}`,
          system_instruction:
            "استخرج بطاقة مراجعة واحدة مركّزة للامتحان من السؤال والحل التاليين، بنفس لغة الحل (الفرنسية أو العربية). اجعل الوجه الأمامي (front) سؤالاً أو قاعدة قصيرة لاختبار الذاكرة، والوجه الخلفي (back) الجواب/القاعدة المركزة بدقة مع الرموز الصحيحة، وحقل pitfall يذكر فخاً شائعاً واحداً في الامتحان لتجنبه.",
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                front: {
                  type: "string",
                  description: "Question courte ou notion à mémoriser pour la révision.",
                },
                back: {
                  type: "string",
                  description: "Réponse ou formule clé concise et exacte.",
                },
                pitfall: {
                  type: "string",
                  description: "Le piège courant d'examen à éviter en une phrase.",
                },
              },
              required: ["front", "back", "pitfall"],
            },
          },
          generation_config: {
            thinking_level: "low",
          },
          store: false,
        }),
        FLASHCARD_TIMEOUT_MS
      );

      const jsonText = interaction.output_text?.trim();
      if (!jsonText) {
        res.status(502).json({
          code: "EMPTY_OUTPUT",
          error: "تعذّر توليد بطاقة المراجعة.",
        });
        return;
      }

      const parsed = JSON.parse(jsonText) as {
        front?: string;
        back?: string;
        pitfall?: string;
      };

      if (!parsed.front?.trim() || !parsed.back?.trim()) {
        res.status(502).json({
          code: "INVALID_CARD",
          error: "بيانات بطاقة المراجعة غير مكتملة.",
        });
        return;
      }

      res.json({
        front: parsed.front.trim().slice(0, 400),
        back: parsed.back.trim().slice(0, 800),
        pitfall: (parsed.pitfall ?? "").trim().slice(0, 300),
      });
    } catch (error) {
      console.error("[Ai Med système] Error handling /api/study/flashcard:", error instanceof Error ? error.message : error);
      const formatted = formatErrorResponse(error, preferFrench);
      res.status(formatted.status).json({
        code: formatted.code,
        error: formatted.message,
      });
    }
  });

  app.use(
    (
      err: Error & { status?: number; type?: string },
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err?.type === "entity.too.large") {
        res.status(413).json({
          code: "PAYLOAD_TOO_LARGE",
          error: "حجم الطلب أو الصورة يتجاوز الحد المسموح به. يُرجى قصّ الصورة أو اختيار صورة أصغر.",
        });
        return;
      }
      if (err instanceof SyntaxError && "status" in err && err.status === 400) {
        res.status(400).json({
          code: "INVALID_JSON",
          error: "صيغة الطلب غير صالحة.",
        });
        return;
      }
      next(err);
    }
  );

  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Ai Med système server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
