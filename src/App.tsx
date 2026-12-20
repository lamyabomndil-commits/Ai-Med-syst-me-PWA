import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, Layers, LogIn, LogOut, Moon, PanelRight, Plus, Send, Square, Sun, WifiOff } from "lucide-react";
import type {
  AuthUser,
  ChatMessage,
  Conversation,
  FailedRequestPayload,
  Flashcard,
  ImageAttachment,
  QueuedOfflineRequest,
  StudyAction,
  StudySubject,
} from "./types";
import { CLIENT_TIMEOUT_MS, STARTER_EXAMPLES } from "./constants";
import {
  deriveConversationTitle,
  loadConversations,
  loadFlashcards,
  loadOfflineQueue,
  loadStudyPrefs,
  saveConversations,
  saveFlashcards,
  saveOfflineQueue,
  saveStudyPrefs,
} from "./utils/storage";
import { solveMathOffline } from "./utils/offlineMath";
import {
  buildCacheKey,
  getCachedStudyResponse,
  setCachedStudyResponse,
} from "./utils/responseCache";
import { useOnlineStatus } from "./hooks/useOnlineStatus";
import { Sidebar } from "./components/Sidebar";
import { Composer } from "./components/Composer";
import { MessageItem } from "./components/MessageItem";
import { ImageLightbox } from "./components/ImageLightbox";
import { ModeSelectorDropdown } from "./components/ModeSelectorDropdown";
import { FlashcardsPanel } from "./components/FlashcardsPanel";
import { MistakesReviewModal } from "./components/MistakesReviewModal";
import { LoginView } from "./components/LoginView";
import { signOutFromGoogle, subscribeGoogleAuth } from "./utils/firebaseAuth";
import { BrandMark, HeroEmblem } from "./components/BrandMark";

const THEME_STORAGE_KEY = "ai_med_systeme_theme";

function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function App() {
  const isOnline = useOnlineStatus();
  const initialPrefs = useMemo(() => loadStudyPrefs(), []);

  const [conversations, setConversations] = useState<Conversation[]>(() =>
    loadConversations()
  );
  const [flashcards, setFlashcards] = useState<Flashcard[]>(() =>
    loadFlashcards()
  );
  const [offlineQueue, setOfflineQueue] = useState<QueuedOfflineRequest[]>(() =>
    loadOfflineQueue()
  );
  const [flashcardsOpen, setFlashcardsOpen] = useState(false);
  const [mistakesReviewOpen, setMistakesReviewOpen] = useState(false);
  const [savingFlashcardId, setSavingFlashcardId] = useState<string | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const [activeConversationId, setActiveConversationId] = useState<string | null>(
    null
  );
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : false
  );
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem(THEME_STORAGE_KEY) === "dark";
    } catch {
      return false;
    }
  });

  // Composer & persisted study context state
  const [inputValue, setInputValue] = useState("");
  const [selectedAction, setSelectedAction] = useState<StudyAction>("default");
  const [sameDifficultyNewNumbers, setSameDifficultyNewNumbers] = useState(false);
  const [selectedSubject, setSelectedSubject] = useState<StudySubject>(
    initialPrefs.subject
  );
  const [selectedLevel, setSelectedLevel] = useState<string>(initialPrefs.level);
  const [attachment, setAttachment] = useState<ImageAttachment | null>(null);

  // Request lifecycle state (HTTP/REST only, explicit timeout, instant cancel, retry)
  const [isLoading, setIsLoading] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [failedPayload, setFailedPayload] = useState<FailedRequestPayload | null>(
    null
  );

  // Lightbox state
  const [lightboxImage, setLightboxImage] = useState<{
    url: string;
    alt: string;
  } | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const silentAbortRef = useRef<boolean>(false);
  const timeoutRef = useRef<number | null>(null);
  const tickIntervalRef = useRef<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const mainScrollRef = useRef<HTMLElement>(null);
  const lastImageRef = useRef<Record<string, ImageAttachment>>({});
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const [showScrollDown, setShowScrollDown] = useState(false);

  // Close account popover on outside click
  useEffect(() => {
    if (!accountMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [accountMenuOpen]);

  // Keep in-memory Google session synchronized with Firebase Auth state
  useEffect(() => {
    const unsubscribe = subscribeGoogleAuth(
      (googleUser, accessToken) => {
        if (googleUser.email) {
          setAuthUser({
            email: googleUser.email,
            displayName: googleUser.displayName || undefined,
            photoURL: googleUser.photoURL || undefined,
            provider: "google",
          });
          setAuthToken(accessToken);
        }
      },
      () => {
        setAuthUser((prev) => {
          if (prev?.provider === "google") {
            setAuthToken(null);
            return null;
          }
          return prev;
        });
      }
    );
    return unsubscribe;
  }, []);

  const handleAuthSuccess = useCallback((user: AuthUser, token: string) => {
    setAuthUser(user);
    setAuthToken(token);
    setLoginOpen(false);
    setAccountMenuOpen(false);
  }, []);

  const handleLogout = useCallback(() => {
    const currentUser = authUser;
    const tokenToRevoke = authToken;
    setAuthUser(null);
    setAuthToken(null);
    setAccountMenuOpen(false);

    if (currentUser?.provider === "google") {
      void signOutFromGoogle().catch(() => {
        // Already cleared locally
      });
      return;
    }

    if (tokenToRevoke && (typeof navigator === "undefined" || navigator.onLine)) {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 8_000);
      fetch("/api/auth/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenToRevoke}` },
        signal: controller.signal,
      })
        .catch(() => {
          // Session already cleared locally
        })
        .finally(() => {
          window.clearTimeout(timer);
        });
    }
  }, [authToken, authUser]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [conversations, activeConversationId]
  );

  // Sync dark mode class & persistence
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, isDark ? "dark" : "light");
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  // Persist hybrid offline local data
  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  useEffect(() => {
    saveFlashcards(flashcards);
  }, [flashcards]);

  useEffect(() => {
    saveOfflineQueue(offlineQueue);
  }, [offlineQueue]);

  useEffect(() => {
    saveStudyPrefs({ subject: selectedSubject, level: selectedLevel });
  }, [selectedSubject, selectedLevel]);

  // Smooth scroll on new message or loading state
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [activeConversation?.messages.length, isLoading]);

  const stopTimers = useCallback(() => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (tickIntervalRef.current !== null) {
      window.clearInterval(tickIntervalRef.current);
      tickIntervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      stopTimers();
    };
  }, [stopTimers]);

  const appendMessageToConversation = useCallback(
    (conversationId: string, message: ChatMessage) => {
      setConversations((prev) =>
        prev.map((conv) => {
          if (conv.id !== conversationId) return conv;
          return {
            ...conv,
            updatedAt: Date.now(),
            messages: [...conv.messages, message],
          };
        })
      );
    },
    []
  );

  const executeRestRequest = useCallback(
    async (params: {
      conversationId: string;
      userMessageId: string;
      promptText: string;
      action: StudyAction;
      subject: StudySubject;
      level: string;
      sameDifficultyNewNumbers?: boolean;
      image: ImageAttachment | null;
      history: Array<{ role: "user" | "assistant"; text: string }>;
    }) => {
      abortControllerRef.current?.abort();
      stopTimers();

      const useNewNumbers = Boolean(params.sameDifficultyNewNumbers);
      const canUseCache =
        !params.image &&
        params.promptText.trim().length > 0 &&
        !(params.action === "generate_similar" && useNewNumbers) &&
        params.history.length === 0;

      const cacheKey = canUseCache
        ? buildCacheKey({
            promptText: params.promptText,
            action: params.action,
            subject: params.subject,
            level: params.level,
            sameDifficultyNewNumbers: useNewNumbers,
          })
        : null;

      // Instant local cache hit for repeated text-only questions
      if (cacheKey) {
        const cached = getCachedStudyResponse(cacheKey);
        if (cached) {
          appendMessageToConversation(params.conversationId, {
            id: createId(),
            role: "assistant",
            text: cached.answer,
            thinkingSummary: cached.thinkingSummary,
            timestamp: Date.now(),
            action: params.action,
            subject: params.subject,
            fromCache: true,
          });
          setFailedPayload(null);
          return;
        }
      }

      // Offline smart handling: solve math deterministically locally, otherwise queue for reconnect
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        if (!params.image && params.action !== "generate_similar") {
          const localMathAnswer = solveMathOffline(params.promptText);
          if (localMathAnswer) {
            appendMessageToConversation(params.conversationId, {
              id: createId(),
              role: "assistant",
              text: localMathAnswer,
              timestamp: Date.now(),
              action: params.action,
              subject: params.subject === "auto" ? "math" : params.subject,
            });
            setFailedPayload(null);
            return;
          }
        }

        const queueItem: QueuedOfflineRequest = {
          id: createId(),
          conversationId: params.conversationId,
          userMessageId: params.userMessageId,
          promptText: params.promptText,
          action: params.action,
          subject: params.subject,
          level: params.level,
          hasImage: Boolean(params.image),
          createdAt: Date.now(),
        };
        setOfflineQueue((prev) => [
          ...prev.filter((q) => q.userMessageId !== params.userMessageId),
          queueItem,
        ]);

        const offlineMsg = params.image
          ? "أنت غير متصل حالياً. قراءة صور الفروض والتحليل العميق تتطلب اتصالاً بالإنترنت — تم حفظ الطلب مؤقتاً، اضغط «إعادة المحاولة» عند عودة الاتصال."
          : "أنت غير متصل حالياً. تم حفظ سؤالك في قائمة الانتظار، وسيظهر زر الإرسال التلقائي فور عودة الإنترنت. (ملاحظة: المعادلات والحسابات الرياضية المباشرة تُحل فوراً دون إنترنت).";

        appendMessageToConversation(params.conversationId, {
          id: createId(),
          role: "assistant",
          text: offlineMsg,
          timestamp: Date.now(),
          action: params.action,
          subject: params.subject,
          isError: true,
          errorCode: "OFFLINE",
        });
        setFailedPayload({
          ...params,
          errorMessage: offlineMsg,
          errorCode: "OFFLINE",
        });
        return;
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      silentAbortRef.current = false;
      let didTimeout = false;

      setIsLoading(true);
      setElapsedSeconds(0);
      setFailedPayload(null);

      tickIntervalRef.current = window.setInterval(() => {
        setElapsedSeconds((sec) => sec + 1);
      }, 1000);

      timeoutRef.current = window.setTimeout(() => {
        didTimeout = true;
        controller.abort();
      }, CLIENT_TIMEOUT_MS);

      const isTransientHttpStatus = (status: number) =>
        status === 500 || status === 502 || status === 503 || status === 504;

      const delay = (ms: number) =>
        new Promise<void>((resolve) => {
          window.setTimeout(resolve, ms);
        });

      const MAX_RETRIES = 1;

      try {
        for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
          let response: Response;
          try {
            response = await fetch("/api/chat", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: controller.signal,
              body: JSON.stringify({
                message: params.promptText,
                action: params.action,
                subject: params.subject,
                level: params.level,
                sameDifficultyNewNumbers: useNewNumbers,
                image: params.image
                  ? {
                      data: params.image.data,
                      mimeType: params.image.mimeType,
                    }
                  : null,
                history: params.history,
              }),
            });
          } catch (fetchErr) {
            const isAbort = fetchErr instanceof Error && fetchErr.name === "AbortError";
            if (!isAbort && attempt < MAX_RETRIES && !controller.signal.aborted) {
              await delay(900);
              continue;
            }
            throw fetchErr;
          }

          let payload: {
            answer?: string;
            thinkingSummary?: string;
            error?: string;
            code?: string;
          } = {};
          try {
            payload = (await response.json()) as {
              answer?: string;
              thinkingSummary?: string;
              error?: string;
              code?: string;
            };
          } catch {
            payload = {};
          }

          if (!response.ok) {
            const errCode = payload.code || `HTTP_${response.status}`;
            const isQuotaOrRate =
              response.status === 429 ||
              errCode === "RATE_LIMIT" ||
              errCode === "QUOTA_EXCEEDED";

            if (
              !isQuotaOrRate &&
              isTransientHttpStatus(response.status) &&
              attempt < MAX_RETRIES &&
              !controller.signal.aborted
            ) {
              await delay(900);
              continue;
            }

            const errMessage = isQuotaOrRate
              ? payload.error ||
                "انتهت الحصة المؤقتة للطلبات الآن. يُرجى الانتظار بضع دقائق ثم المحاولة مجدداً (البطاقات والمحادثات المحفوظة تبقى متاحة دائماً)."
              : payload.error ||
                "تعذّر الاتصال بالخدمة حالياً. يُرجى المحاولة مجدداً.";

            appendMessageToConversation(params.conversationId, {
              id: createId(),
              role: "assistant",
              text: errMessage,
              timestamp: Date.now(),
              action: params.action,
              subject: params.subject,
              isError: true,
              errorCode: errCode,
            });

            setFailedPayload({
              ...params,
              errorMessage: errMessage,
              errorCode: errCode,
            });
            return;
          }

          const answer = payload.answer?.trim();
          if (!answer) {
            const emptyMsg = "لم تصل إجابة مكتملة من الخادم. يُرجى إعادة المحاولة.";
            appendMessageToConversation(params.conversationId, {
              id: createId(),
              role: "assistant",
              text: emptyMsg,
              timestamp: Date.now(),
              action: params.action,
              subject: params.subject,
              isError: true,
              errorCode: "EMPTY_RESPONSE",
            });
            setFailedPayload({
              ...params,
              errorMessage: emptyMsg,
              errorCode: "EMPTY_RESPONSE",
            });
            return;
          }

          const cleanThought = payload.thinkingSummary?.trim() || undefined;
          if (cacheKey) {
            setCachedStudyResponse({
              key: cacheKey,
              answer,
              thinkingSummary: cleanThought,
            });
          }

          appendMessageToConversation(params.conversationId, {
            id: createId(),
            role: "assistant",
            text: answer,
            thinkingSummary: cleanThought,
            timestamp: Date.now(),
            action: params.action,
            subject: params.subject,
          });
          setFailedPayload(null);
          return;
        }
      } catch (err) {
        const isAbort = err instanceof Error && err.name === "AbortError";

        if (isAbort && silentAbortRef.current) {
          return;
        }

        let errMessage =
          "انقطع الاتصال بالخادم أو تعذّر الوصول إليه. تحقّق من الشبكة ثم اضغط على «إعادة المحاولة».";
        let errCode = "NETWORK_ERROR";

        if (isAbort && didTimeout) {
          errMessage = `انتهت مهلة الانتظار (${CLIENT_TIMEOUT_MS / 1000} ثانية). توقف الطلب تلقائياً حتى لا يبقى معلقاً. يمكنك إعادة المحاولة الآن.`;
          errCode = "TIMEOUT";
        } else if (isAbort && !didTimeout) {
          errMessage = "تم إيقاف الطلب بناءً على طلبك.";
          errCode = "CANCELLED";
        }

        appendMessageToConversation(params.conversationId, {
          id: createId(),
          role: "assistant",
          text: errMessage,
          timestamp: Date.now(),
          action: params.action,
          subject: params.subject,
          isError: true,
          errorCode: errCode,
        });

        setFailedPayload({
          ...params,
          errorMessage: errMessage,
          errorCode: errCode,
        });
      } finally {
        stopTimers();
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setIsLoading(false);
        setElapsedSeconds(0);
      }
    },
    [appendMessageToConversation, stopTimers]
  );

  const handleCancelRequest = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const handleSend = useCallback(
    (options?: {
      overrideText?: string;
      overrideAction?: StudyAction;
      overrideSubject?: StudySubject;
      overrideLevel?: string;
      reuseLastImage?: boolean;
    }) => {
      if (isLoading) return;

      const textToSend = (
        options?.overrideText !== undefined ? options.overrideText : inputValue
      ).trim();
      const actionToUse = options?.overrideAction ?? selectedAction;
      const subjectToUse = options?.overrideSubject ?? selectedSubject;
      const levelToUse = (
        options?.overrideLevel !== undefined ? options.overrideLevel : selectedLevel
      ).trim();

      let imageToSend = options?.overrideText !== undefined ? null : attachment;
      if (
        !imageToSend &&
        options?.reuseLastImage &&
        activeConversationId &&
        lastImageRef.current[activeConversationId]
      ) {
        imageToSend = lastImageRef.current[activeConversationId];
      }

      const hasHistory = Boolean(
        activeConversation && activeConversation.messages.length > 0
      );
      if (!textToSend && !imageToSend && !(hasHistory && actionToUse !== "default")) {
        return;
      }

      const historyForServer: Array<{ role: "user" | "assistant"; text: string }> = (
        activeConversation?.messages ?? []
      )
        .filter((m) => !m.isError && m.text.trim().length > 0)
        .slice(-8)
        .map((m) => ({
          role: m.role,
          text: m.text,
        }));

      let conversationId = activeConversationId;
      const now = Date.now();
      const userMessageId = createId();

      const displayLabel =
        textToSend ||
        (actionToUse === "detailed_solution"
          ? "قدّم حلاً تفصيلياً مدقّقاً لهذا التمرين."
          : actionToUse === "correct_attempt"
            ? "صحّح محاولتي وحدّد رقم السطر الذي فيه الخطأ."
            : actionToUse === "generate_similar"
              ? "ولّد فرضاً رسمياً مشابهاً مع سلم التنقيط."
              : actionToUse === "hint_only"
                ? "أعطني تلميحاً فقط دون كشف الحل النهائي."
                : "أجب عن التمرين الموضح في الصورة.");

      const userMessage: ChatMessage = {
        id: userMessageId,
        role: "user",
        text: displayLabel,
        timestamp: now,
        action: actionToUse,
        subject: subjectToUse,
        level: levelToUse || undefined,
        image: imageToSend
          ? {
              previewUrl: imageToSend.previewUrl,
              mimeType: imageToSend.mimeType,
              name: imageToSend.name,
            }
          : undefined,
      };

      if (!conversationId || !activeConversation) {
        conversationId = createId();
        const newConv: Conversation = {
          id: conversationId,
          title: deriveConversationTitle(
            textToSend || displayLabel,
            Boolean(imageToSend)
          ),
          subject: subjectToUse,
          level: levelToUse,
          createdAt: now,
          updatedAt: now,
          messages: [userMessage],
        };
        setConversations((prev) => [newConv, ...prev]);
        setActiveConversationId(conversationId);
      } else {
        setConversations((prev) =>
          prev.map((conv) =>
            conv.id === conversationId
              ? {
                  ...conv,
                  subject: subjectToUse !== "auto" ? subjectToUse : conv.subject,
                  level: levelToUse || conv.level,
                  updatedAt: now,
                  messages: [...conv.messages, userMessage],
                }
              : conv
          )
        );
      }

      if (imageToSend) {
        lastImageRef.current[conversationId] = imageToSend;
      }

      if (options?.overrideText === undefined) {
        setInputValue("");
        setAttachment(null);
      }
      setSelectedAction("default");

      void executeRestRequest({
        conversationId,
        userMessageId,
        promptText: textToSend,
        action: actionToUse,
        subject: subjectToUse,
        level: levelToUse,
        sameDifficultyNewNumbers:
          actionToUse === "generate_similar" ? sameDifficultyNewNumbers : false,
        image: imageToSend,
        history: historyForServer,
      });
    },
    [
      activeConversation,
      activeConversationId,
      attachment,
      executeRestRequest,
      inputValue,
      isLoading,
      sameDifficultyNewNumbers,
      selectedAction,
      selectedLevel,
      selectedSubject,
    ]
  );

  const handleRetry = useCallback(() => {
    if (!failedPayload || isLoading) return;

    setOfflineQueue((prev) =>
      prev.filter((q) => q.userMessageId !== failedPayload.userMessageId)
    );

    setConversations((prev) =>
      prev.map((conv) => {
        if (conv.id !== failedPayload.conversationId) return conv;
        const nextMessages = [...conv.messages];
        if (nextMessages.length > 0 && nextMessages[nextMessages.length - 1].isError) {
          nextMessages.pop();
        }
        return { ...conv, messages: nextMessages, updatedAt: Date.now() };
      })
    );

    void executeRestRequest({
      conversationId: failedPayload.conversationId,
      userMessageId: failedPayload.userMessageId,
      promptText: failedPayload.promptText,
      action: failedPayload.action,
      subject: failedPayload.subject,
      level: failedPayload.level,
      sameDifficultyNewNumbers: failedPayload.sameDifficultyNewNumbers,
      image: failedPayload.image,
      history: failedPayload.history,
    });
  }, [executeRestRequest, failedPayload, isLoading]);

  const handleNewChat = useCallback(() => {
    if (isLoading) {
      silentAbortRef.current = true;
      abortControllerRef.current?.abort();
    }
    setActiveConversationId(null);
    setInputValue("");
    setAttachment(null);
    setSelectedAction("default");
    setFailedPayload(null);
  }, [isLoading]);

  const handleSelectConversation = useCallback(
    (id: string) => {
      if (id === activeConversationId) return;
      if (isLoading) {
        silentAbortRef.current = true;
        abortControllerRef.current?.abort();
      }
      setActiveConversationId(id);
      const target = conversations.find((c) => c.id === id);
      if (target) {
        setSelectedSubject(target.subject);
        setSelectedLevel(target.level);
      }
      setSelectedAction("default");
      setFailedPayload(null);
    },
    [activeConversationId, conversations, isLoading]
  );

  const handleDeleteConversation = useCallback(
    (id: string) => {
      if (activeConversationId === id && isLoading) {
        silentAbortRef.current = true;
        abortControllerRef.current?.abort();
      }
      delete lastImageRef.current[id];
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConversationId === id) {
        setActiveConversationId(null);
        setFailedPayload(null);
      }
    },
    [activeConversationId, isLoading]
  );

  const handleFollowUpAction = useCallback(
    (action: Exclude<StudyAction, "default">) => {
      if (action === "correct_attempt") {
        setSelectedAction("correct_attempt");
        const composerEl = document.querySelector<HTMLTextAreaElement>(
          'textarea[aria-label="اسأل Ai Med système"]'
        );
        composerEl?.focus();
        return;
      }
      handleSend({
        overrideText: "",
        overrideAction: action,
        reuseLastImage: true,
      });
    },
    [handleSend]
  );

  const handleAddFlashcard = useCallback(
    (card: Omit<Flashcard, "id" | "createdAt" | "mastered">) => {
      const next: Flashcard = {
        ...card,
        id: createId(),
        mastered: false,
        createdAt: Date.now(),
      };
      setFlashcards((prev) => [next, ...prev]);
    },
    []
  );

  const handleToggleFlashcardMastered = useCallback(
    (id: string, mastered: boolean) => {
      setFlashcards((prev) =>
        prev.map((card) =>
          card.id === id
            ? { ...card, mastered, lastReviewedAt: Date.now() }
            : card
        )
      );
    },
    []
  );

  const handleDeleteFlashcard = useCallback((id: string) => {
    setFlashcards((prev) => prev.filter((card) => card.id !== id));
  }, []);

  const handleSaveMessageAsFlashcard = useCallback(
    async (assistantMessage: ChatMessage) => {
      if (!activeConversation || savingFlashcardId) return;

      const msgIndex = activeConversation.messages.findIndex(
        (m) => m.id === assistantMessage.id
      );
      const precedingUserMsg =
        msgIndex > 0
          ? [...activeConversation.messages.slice(0, msgIndex)]
              .reverse()
              .find((m) => m.role === "user")
          : undefined;

      const markSaved = () => {
        setConversations((prev) =>
          prev.map((conv) =>
            conv.id === activeConversation.id
              ? {
                  ...conv,
                  messages: conv.messages.map((m) =>
                    m.id === assistantMessage.id
                      ? { ...m, flashcardSaved: true }
                      : m
                  ),
                }
              : conv
          )
        );
      };

      const targetSubject: StudySubject =
        assistantMessage.subject !== "auto"
          ? assistantMessage.subject
          : activeConversation.subject !== "auto"
            ? activeConversation.subject
            : "math";

      // Hybrid offline fallback: save directly locally if disconnected
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        const cleanLines = assistantMessage.text.split(/\n+/).filter(Boolean);
        handleAddFlashcard({
          front: precedingUserMsg?.text || activeConversation.title,
          back: cleanLines.slice(0, 4).join("\n").slice(0, 500),
          subject: targetSubject,
          level: activeConversation.level || undefined,
        });
        markSaved();
        return;
      }

      setSavingFlashcardId(assistantMessage.id);
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 25_000);

      try {
        const response = await fetch("/api/study/flashcard", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            question: precedingUserMsg?.text || activeConversation.title,
            answer: assistantMessage.text,
            subject: targetSubject,
            level: activeConversation.level || "",
          }),
        });

        if (!response.ok) {
          throw new Error("flashcard_extract_failed");
        }

        const data = (await response.json()) as {
          front?: string;
          back?: string;
          pitfall?: string;
        };

        if (data.front && data.back) {
          handleAddFlashcard({
            front: data.front,
            back: data.back,
            pitfall: data.pitfall || undefined,
            subject: targetSubject,
            level: activeConversation.level || undefined,
          });
          markSaved();
        }
      } catch {
        // Fallback: save a clean local summary card so the student never loses it
        handleAddFlashcard({
          front: precedingUserMsg?.text || activeConversation.title,
          back: assistantMessage.text.slice(0, 500).trim(),
          subject: targetSubject,
          level: activeConversation.level || undefined,
        });
        markSaved();
      } finally {
        window.clearTimeout(timer);
        setSavingFlashcardId(null);
      }
    },
    [activeConversation, handleAddFlashcard, savingFlashcardId]
  );

  const handleSyncOfflineQueue = useCallback(() => {
    if (!isOnline || isLoading || offlineQueue.length === 0) return;
    const [nextItem, ...rest] = offlineQueue;
    setOfflineQueue(rest);
    setActiveConversationId(nextItem.conversationId);

    const targetConv = conversations.find((c) => c.id === nextItem.conversationId);
    const historyForServer: Array<{ role: "user" | "assistant"; text: string }> = (
      targetConv?.messages ?? []
    )
      .filter((m) => !m.isError && m.id !== nextItem.userMessageId && m.text.trim().length > 0)
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }));

    setConversations((prev) =>
      prev.map((conv) => {
        if (conv.id !== nextItem.conversationId) return conv;
        const cleaned = conv.messages.filter((m) => m.errorCode !== "OFFLINE");
        return { ...conv, messages: cleaned, updatedAt: Date.now() };
      })
    );

    const cachedImage = lastImageRef.current[nextItem.conversationId] ?? null;

    void executeRestRequest({
      conversationId: nextItem.conversationId,
      userMessageId: nextItem.userMessageId,
      promptText: nextItem.promptText,
      action: nextItem.action,
      subject: nextItem.subject,
      level: nextItem.level,
      image: nextItem.hasImage ? cachedImage : null,
      history: historyForServer,
    });
  }, [conversations, executeRestRequest, isLoading, isOnline, offlineQueue]);

  const lastAssistantId = useMemo(() => {
    if (!activeConversation) return null;
    for (let i = activeConversation.messages.length - 1; i >= 0; i--) {
      const m = activeConversation.messages[i];
      if (m.role === "assistant" && !m.isError) {
        return m.id;
      }
    }
    return null;
  }, [activeConversation]);

  const mistakesCount = useMemo(() => {
    let count = 0;
    for (const conv of conversations) {
      for (const m of conv.messages) {
        if (m.role === "assistant" && !m.isError && m.action === "correct_attempt") {
          count += 1;
        }
      }
    }
    return count;
  }, [conversations]);

  const showLanding = !activeConversation || activeConversation.messages.length === 0;
  const firstRowChips = STARTER_EXAMPLES.slice(0, 2);
  const secondRowChips = STARTER_EXAMPLES.slice(2, 4);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-canvas text-ink">
      {/* Right collapsible sidebar in RTL */}
      <Sidebar
        conversations={conversations}
        activeConversationId={activeConversationId}
        flashcardCount={flashcards.length}
        mistakesCount={mistakesCount}
        isOpen={sidebarOpen}
        onCloseMobile={() => {
          if (window.innerWidth < 1024) setSidebarOpen(false);
        }}
        onNewChat={handleNewChat}
        onSelectConversation={handleSelectConversation}
        onDeleteConversation={handleDeleteConversation}
        onOpenFlashcards={() => setFlashcardsOpen(true)}
        onOpenMistakesReview={() => setMistakesReviewOpen(true)}
      />

      {/* Main serene aurora stage */}
      <div className="aurora-canvas flex-1 flex flex-col min-w-0 h-full">
        {/* Clean single-row non-overlapping top bar */}
        <header className="h-14 shrink-0 flex items-center justify-between gap-2 px-3 sm:px-5">
          <div className="flex items-center gap-1 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="w-9 h-9 rounded-xl text-ink-secondary hover:bg-black/[0.05] dark:hover:bg-white/[0.08] hover:text-ink inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
              aria-label={sidebarOpen ? "إخفاء قائمة المحادثات" : "إظهار قائمة المحادثات"}
              title={sidebarOpen ? "إخفاء القائمة" : "إظهار القائمة"}
            >
              <PanelRight className="w-[19px] h-[19px] stroke-[1.75]" />
            </button>

            <ModeSelectorDropdown
              subject={selectedSubject}
              onSubjectChange={setSelectedSubject}
              action={selectedAction}
              onActionChange={setSelectedAction}
              level={selectedLevel}
              onLevelChange={setSelectedLevel}
            />
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setFlashcardsOpen(true)}
              className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-full text-ink-secondary hover:bg-black/[0.05] dark:hover:bg-white/[0.08] hover:text-ink transition-colors cursor-pointer shrink-0 text-xs font-medium whitespace-nowrap"
              aria-label="بطاقات المراجعة"
              title="بطاقات المراجعة (تعمل دون إنترنت)"
            >
              <Layers className="w-[17px] h-[17px] stroke-[1.8]" />
              <span className="hidden sm:inline">البطاقات</span>
              {flashcards.length > 0 && (
                <span className="text-[11px] text-accent tabular-nums">
                  {flashcards.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              className="w-9 h-9 rounded-full text-ink-secondary hover:bg-black/[0.05] dark:hover:bg-white/[0.08] hover:text-ink inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
              aria-label={isDark ? "التبديل إلى الوضع الفاتح" : "التبديل إلى الوضع الداكن"}
              title={isDark ? "الوضع الفاتح" : "الوضع الداكن"}
            >
              {isDark ? (
                <Sun className="w-[18px] h-[18px] stroke-[1.8]" />
              ) : (
                <Moon className="w-[18px] h-[18px] stroke-[1.8]" />
              )}
            </button>

            <button
              type="button"
              onClick={handleNewChat}
              aria-label="محادثة جديدة"
              title="محادثة جديدة"
              className="inline-flex items-center justify-center gap-1.5 h-9 px-2.5 sm:px-3.5 rounded-full bg-surface/90 border border-hairline-strong text-accent text-[13px] font-medium hover:border-accent/50 hover:bg-surface transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-[0_1px_4px_rgba(15,23,42,0.04)] dark:shadow-none"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.2]" />
              <span className="hidden sm:inline">جديد</span>
            </button>

            {authUser ? (
              <div ref={accountMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((prev) => !prev)}
                  aria-expanded={accountMenuOpen}
                  aria-label="حسابي"
                  title={authUser.displayName || authUser.email}
                  className="inline-flex items-center gap-1.5 h-9 pl-3 pr-1.5 rounded-full bg-surface/90 border border-hairline-strong text-ink text-[12.5px] font-medium hover:border-accent/50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {authUser.photoURL ? (
                    <img
                      src={authUser.photoURL}
                      alt={authUser.displayName || authUser.email}
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <span className="w-6 h-6 rounded-full bg-accent-soft text-accent text-[11.5px] font-semibold inline-flex items-center justify-center uppercase shrink-0">
                      {(authUser.displayName || authUser.email).slice(0, 1)}
                    </span>
                  )}
                  <span dir="auto" className="hidden sm:inline max-w-[110px] truncate">
                    {authUser.displayName || authUser.email.split("@")[0]}
                  </span>
                </button>

                {accountMenuOpen && (
                  <div
                    role="menu"
                    className="absolute left-0 top-11 z-40 w-60 rounded-2xl bg-surface border border-hairline-strong shadow-[0_14px_34px_-12px_rgba(15,23,42,0.18)] dark:shadow-[0_14px_34px_-12px_rgba(0,0,0,0.6)] p-2"
                  >
                    <div className="px-2.5 py-2 border-b border-hairline mb-1">
                      <p className="text-[11px] text-ink-muted">
                        {authUser.provider === "google" ? "حساب Google" : "تم تسجيل الدخول"}
                      </p>
                      {authUser.displayName && (
                        <p className="text-[13px] font-semibold text-ink truncate">
                          {authUser.displayName}
                        </p>
                      )}
                      <p dir="ltr" className="text-[12px] text-ink-secondary truncate text-right">
                        {authUser.email}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="w-full inline-flex items-center gap-2 px-2.5 py-2 rounded-xl text-[12.5px] font-medium text-danger hover:bg-danger-bg transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>تسجيل الخروج</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setLoginOpen(true)}
                className="inline-flex items-center gap-1.5 h-9 px-3 sm:px-3.5 rounded-full bg-surface/90 border border-hairline-strong text-accent text-[13px] font-medium hover:border-accent/50 hover:bg-surface transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-[0_1px_4px_rgba(15,23,42,0.04)] dark:shadow-none"
              >
                <LogIn className="w-3.5 h-3.5 stroke-[2]" />
                <span>دخول</span>
              </button>
            )}
          </div>
        </header>

        {/* Quiet hybrid offline / reconnect queue banner */}
        {!isOnline ? (
          <div
            role="status"
            className="mx-3 sm:mx-6 mt-1 flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 text-xs shrink-0"
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                وضع عدم الاتصال: الحاسبة الرياضية المحلية والمحادثات والبطاقات متاحة الآن.
                {offlineQueue.length > 0 ? ` (${offlineQueue.length} في الانتظار)` : ""}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setFlashcardsOpen(true)}
              className="underline font-medium shrink-0 cursor-pointer"
            >
              البطاقات
            </button>
          </div>
        ) : offlineQueue.length > 0 ? (
          <div
            role="status"
            className="mx-3 sm:mx-6 mt-1 flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-accent-soft border border-accent/25 text-accent text-xs shrink-0"
          >
            <span className="truncate tabular-nums">
              عاد الاتصال — لديك {offlineQueue.length} طلب محفوظ في قائمة الانتظار.
            </span>
            <button
              type="button"
              onClick={handleSyncOfflineQueue}
              disabled={isLoading}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-accent text-white text-[11.5px] font-medium hover:bg-accent-hover transition-colors cursor-pointer shrink-0 disabled:opacity-50"
            >
              <Send className="w-3 h-3" />
              <span>إرسال الآن</span>
            </button>
          </div>
        ) : null}

        {/* Scrollable central content area */}
        <main
          ref={mainScrollRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
            setShowScrollDown(distanceFromBottom > 180);
          }}
          className="relative flex-1 overflow-y-auto calm-scroll"
        >
          {showLanding ? (
            <div className="min-h-full flex flex-col items-center justify-center px-5 py-8 text-center">
              <div className="mb-6">
                <HeroEmblem />
              </div>

              <h1 className="text-[30px] sm:text-[38px] font-semibold tracking-tight text-ink leading-tight [text-wrap:balance]">
                بماذا أساعدك اليوم؟
              </h1>

              <p
                dir="ltr"
                className="font-display-brand mt-2 text-[15px] font-bold text-ink-secondary tracking-tight"
              >
                Ai Med système
              </p>

              <p className="mt-1 text-[13px] font-semibold text-ink-muted">
                مجاني بالكامل · بدون اشتراكات
              </p>

              {/* 2-row centered starter prompt chips */}
              <div className="mt-7 flex flex-col items-center gap-2.5 w-full max-w-lg">
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  {firstRowChips.map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => {
                        setSelectedSubject(chip.subject);
                        setSelectedLevel(chip.level);
                        handleSend({
                          overrideText: chip.prompt,
                          overrideAction: chip.action,
                          overrideSubject: chip.subject,
                          overrideLevel: chip.level,
                        });
                      }}
                      className="px-5 py-2.5 rounded-full bg-surface border border-hairline text-[13.5px] font-medium text-ink-secondary hover:text-ink hover:border-accent/40 shadow-[0_2px_8px_rgba(15,23,42,0.03)] dark:shadow-none transition-all cursor-pointer whitespace-nowrap"
                    >
                      {chip.chipLabel}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  {secondRowChips.map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => {
                        setSelectedSubject(chip.subject);
                        setSelectedLevel(chip.level);
                        handleSend({
                          overrideText: chip.prompt,
                          overrideAction: chip.action,
                          overrideSubject: chip.subject,
                          overrideLevel: chip.level,
                        });
                      }}
                      className="px-5 py-2.5 rounded-full bg-surface border border-hairline text-[13.5px] font-medium text-ink-secondary hover:text-ink hover:border-accent/40 shadow-[0_2px_8px_rgba(15,23,42,0.03)] dark:shadow-none transition-all cursor-pointer whitespace-nowrap"
                    >
                      {chip.chipLabel}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 pt-4 pb-6 space-y-7">
              {activeConversation.messages.map((msg, idx) => {
                const isLastMessage = idx === activeConversation.messages.length - 1;
                const canRetry =
                  Boolean(msg.isError) &&
                  isLastMessage &&
                  Boolean(failedPayload) &&
                  failedPayload?.conversationId === activeConversation.id;

                return (
                  <MessageItem
                    key={msg.id}
                    message={msg}
                    isLastAssistant={msg.id === lastAssistantId}
                    isLoading={isLoading}
                    isSavingFlashcard={savingFlashcardId === msg.id}
                    canRetry={canRetry}
                    onRetry={handleRetry}
                    onFollowUpAction={handleFollowUpAction}
                    onSaveFlashcard={handleSaveMessageAsFlashcard}
                    onPreviewImage={(url, alt) => setLightboxImage({ url, alt })}
                  />
                );
              })}

              {isLoading && (
                <div
                  className="flex items-center justify-between gap-4 rounded-2xl bg-surface border border-hairline px-4 py-3"
                  role="status"
                  aria-live="polite"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <BrandMark className="w-6 h-6 shrink-0 loading-dot" />
                    <div className="text-sm text-ink-secondary">
                      <span>جارٍ الحل والتدقيق الذاتي...</span>
                      <span className="text-xs text-ink-muted mr-2 tabular-nums">
                        {elapsedSeconds}ث / {CLIENT_TIMEOUT_MS / 1000}ث
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCancelRequest}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium text-ink-secondary border border-hairline hover:border-hairline-strong hover:text-ink transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Square className="w-2.5 h-2.5 fill-current" />
                    <span>إيقاف</span>
                  </button>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </main>

        {/* Bottom anchored floating quick-action pills + signature gradient composer */}
        <footer className="relative shrink-0 px-3 sm:px-6 pt-2 pb-3 sm:pb-5 bg-gradient-to-t from-canvas via-canvas/95 to-transparent">
          {!showLanding && showScrollDown && (
            <button
              type="button"
              onClick={() =>
                messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" })
              }
              aria-label="الانتقال إلى آخر الإجابة"
              title="الانتقال للأسفل"
              className="absolute -top-11 left-1/2 -translate-x-1/2 w-9 h-9 rounded-full bg-surface border border-hairline-strong text-ink-secondary hover:text-ink shadow-[0_4px_14px_rgba(15,23,42,0.12)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.45)] inline-flex items-center justify-center transition-all cursor-pointer z-20"
            >
              <ArrowDown className="w-4 h-4 stroke-[2]" />
            </button>
          )}
          <div className="w-full max-w-2xl mx-auto">
            <Composer
              value={inputValue}
              onChange={setInputValue}
              action={selectedAction}
              onActionChange={setSelectedAction}
              sameDifficultyNewNumbers={sameDifficultyNewNumbers}
              onSameDifficultyNewNumbersChange={setSameDifficultyNewNumbers}
              attachment={attachment}
              onAttachmentChange={setAttachment}
              isLoading={isLoading}
              isOnline={isOnline}
              onSubmit={(overrideAction) => handleSend({ overrideAction })}
              onCancel={handleCancelRequest}
              onPreviewImage={(url, alt) => setLightboxImage({ url, alt })}
              onOpenFlashcards={() => setFlashcardsOpen(true)}
              hasConversationHistory={Boolean(
                activeConversation && activeConversation.messages.length > 0
              )}
            />
          </div>
        </footer>
      </div>

      {/* Offline-ready revision flashcards panel */}
      <FlashcardsPanel
        isOpen={flashcardsOpen}
        onClose={() => setFlashcardsOpen(false)}
        flashcards={flashcards}
        defaultSubject={selectedSubject}
        defaultLevel={selectedLevel}
        onAddFlashcard={handleAddFlashcard}
        onToggleMastered={handleToggleFlashcardMastered}
        onDeleteFlashcard={handleDeleteFlashcard}
      />

      {/* Previous mistakes review summary modal */}
      <MistakesReviewModal
        isOpen={mistakesReviewOpen}
        conversations={conversations}
        onClose={() => setMistakesReviewOpen(false)}
        onSelectConversation={handleSelectConversation}
      />

      {/* Homework image zoom modal */}
      <ImageLightbox
        imageUrl={lightboxImage?.url ?? null}
        altText={lightboxImage?.alt ?? "معاينة صورة الفرض"}
        onClose={() => setLightboxImage(null)}
      />

      {/* Ai Med système serene login overlay */}
      <LoginView
        isOpen={loginOpen}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        onClose={() => setLoginOpen(false)}
        onAuthSuccess={handleAuthSuccess}
      />
    </div>
  );
}
