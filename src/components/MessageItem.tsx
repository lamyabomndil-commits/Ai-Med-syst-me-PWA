import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  ListChecks,
  CheckCircle2,
  CopyPlus,
  AlertCircle,
  RotateCcw,
  History,
  ChevronRight,
  ChevronDown,
  BookmarkPlus,
  BookmarkCheck,
  Loader2,
  Share2,
  Database,
  AlertTriangle,
} from "lucide-react";
import type { ChatMessage, StudyAction } from "../types";
import { ACTION_LABEL_MAP, SUBJECT_SHORT_MAP } from "../constants";
import { MathMarkdown, detectTextDirection } from "./MathMarkdown";

export type MistakeCategory = "signe" | "encadrement" | "methodologie" | "lecture" | "none" | "other";

export interface ExtractedErrorType {
  category: MistakeCategory;
  labelAr: string;
  labelFr: string;
  raw: string;
}

export function extractErrorType(text: string): ExtractedErrorType | null {
  const match = text.match(/(?:نوع\s+الخطأ|Type\s+d['’]erreur)\s*[:：]\s*\*?\*?([^\n*،,;]+)/i);
  if (!match?.[1]) return null;

  const raw = match[1].trim();
  const lower = raw.toLowerCase();

  if (lower.includes("لا يوجد") || lower.includes("aucune")) {
    return { category: "none", labelAr: "لا يوجد خطأ", labelFr: "Aucune erreur", raw };
  }
  if (lower.includes("إشارة") || lower.includes("اشارة") || lower.includes("signe")) {
    return { category: "signe", labelAr: "خطأ إشارة", labelFr: "Signe", raw };
  }
  if (lower.includes("تأطير") || lower.includes("تاطير") || lower.includes("encadrement")) {
    return { category: "encadrement", labelAr: "خطأ تأطير", labelFr: "Encadrement", raw };
  }
  if (lower.includes("منهجية") || lower.includes("méthodologie") || lower.includes("methodologie")) {
    return { category: "methodologie", labelAr: "خطأ منهجية", labelFr: "Méthodologie", raw };
  }
  if (lower.includes("قراءة") || lower.includes("lecture")) {
    return { category: "lecture", labelAr: "خطأ قراءة", labelFr: "Lecture", raw };
  }
  return { category: "other", labelAr: raw, labelFr: raw, raw };
}

export function errorTypeBadgeClasses(category: MistakeCategory): string {
  switch (category) {
    case "signe":
      return "bg-rose-50 dark:bg-rose-950/35 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800/60";
    case "encadrement":
      return "bg-amber-50 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200 border-amber-200 dark:border-amber-800/60";
    case "methodologie":
      return "bg-indigo-50 dark:bg-indigo-950/35 text-indigo-800 dark:text-indigo-200 border-indigo-200 dark:border-indigo-800/60";
    case "lecture":
      return "bg-cyan-50 dark:bg-cyan-950/35 text-cyan-900 dark:text-cyan-200 border-cyan-200 dark:border-cyan-800/60";
    case "none":
      return "bg-emerald-50 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800/60";
    default:
      return "bg-user-bubble text-ink border-hairline-strong";
  }
}

interface MessageItemProps {
  message: ChatMessage;
  isLastAssistant: boolean;
  isLoading: boolean;
  isSavingFlashcard: boolean;
  canRetry: boolean;
  onRetry: () => void;
  onFollowUpAction: (action: Exclude<StudyAction, "default">) => void;
  onSaveFlashcard: (message: ChatMessage) => void;
  onPreviewImage: (url: string, alt: string) => void;
}

function deriveThinkingHeadline(summary: string, dir: "rtl" | "ltr"): string {
  const firstLine = summary
    .split(/\n+/)
    .map((line) => line.replace(/^[#>*\-\s]+/, "").trim())
    .find(Boolean);

  if (!firstLine) {
    return dir === "ltr"
      ? "Résolution de l'exercice."
      : "خطوات التفكير والتحليل.";
  }
  const clean = firstLine.length > 56 ? `${firstLine.slice(0, 56).trim()}…` : firstLine;
  return clean;
}

export function MessageItem({
  message,
  isLastAssistant,
  isLoading,
  isSavingFlashcard,
  canRetry,
  onRetry,
  onFollowUpAction,
  onSaveFlashcard,
  onPreviewImage,
}: MessageItemProps) {
  const [copied, setCopied] = useState(false);
  const [exported, setExported] = useState(false);
  const [thoughtOpen, setThoughtOpen] = useState(false);

  const responseDir = useMemo(
    () => (message.role === "assistant" ? detectTextDirection(message.text) : "rtl"),
    [message.role, message.text]
  );

  const errorType = useMemo(
    () =>
      message.role === "assistant" && !message.isError && message.action === "correct_attempt"
        ? extractErrorType(message.text)
        : null,
    [message.action, message.isError, message.role, message.text]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  const handleExportShare = async () => {
    const title = "Ai Med système — حل مدقّق";
    const fullText = `${title}\n\n${message.text}`;

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text: fullText });
        setExported(true);
        setTimeout(() => setExported(false), 1800);
        return;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
      }
    }

    try {
      const dateStr = new Date(message.timestamp).toISOString().slice(0, 10);
      const blob = new Blob([fullText], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `ai-med-solution-${dateStr}.md`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setExported(true);
      setTimeout(() => setExported(false), 1800);
    } catch {
      // Silently ignore restricted download failures
    }
  };

  if (message.role === "user") {
    const isImageOnly =
      Boolean(message.image?.previewUrl) &&
      (!message.text ||
        message.text === "أجب عن التمرين الموضح في الصورة." ||
        message.text === "قدّم حلاً تفصيلياً واضحاً لهذا التمرين." ||
        message.text === "صحّح محاولتي وحدّد الأخطاء إن وجدت." ||
        message.text === "ولّد فرضاً أو تمريناً مشابهاً مع سلم التنقيط.");

    if (isImageOnly && message.image?.previewUrl) {
      return (
        <div className="flex flex-col items-start">
          <button
            type="button"
            onClick={() =>
              onPreviewImage(
                message.image!.previewUrl,
                message.image!.name || "صورة الفرض المرفوعة"
              )
            }
            className="block rounded-2xl overflow-hidden border border-hairline bg-surface shadow-[0_2px_10px_rgba(15,23,42,0.06)] dark:shadow-none hover:opacity-95 transition-opacity cursor-pointer"
            title="اضغط لتكبير صورة الفرض"
          >
            <img
              src={message.image.previewUrl}
              alt={message.image.name || "صورة الفرض المرفوعة"}
              referrerPolicy="no-referrer"
              className="max-h-48 sm:max-h-56 max-w-[240px] sm:max-w-[280px] object-cover block"
            />
          </button>
          {message.action !== "default" && (
            <span className="mt-1.5 text-[11.5px] text-ink-muted">
              {ACTION_LABEL_MAP[message.action]}
            </span>
          )}
        </div>
      );
    }

    const metaParts: string[] = [];
    if (message.subject && message.subject !== "auto") {
      metaParts.push(SUBJECT_SHORT_MAP[message.subject]);
    }
    if (message.action !== "default") {
      metaParts.push(ACTION_LABEL_MAP[message.action]);
    }
    if (message.level?.trim()) {
      metaParts.push(message.level.trim());
    }

    return (
      <div className="flex flex-col items-start">
        <div className="max-w-[88%] sm:max-w-[80%] rounded-3xl bg-user-bubble border border-hairline px-4 py-3 text-ink">
          {metaParts.length > 0 && (
            <div className="text-[11.5px] text-ink-muted mb-1.5 font-bold">
              {metaParts.join(" · ")}
            </div>
          )}

          {message.image?.previewUrl && (
            <button
              type="button"
              onClick={() =>
                onPreviewImage(
                  message.image!.previewUrl,
                  message.image!.name || "صورة الفرض المرفوعة"
                )
              }
              className="block mb-2.5 rounded-2xl overflow-hidden border border-hairline bg-surface hover:opacity-95 transition-opacity cursor-pointer"
              title="اضغط لتكبير صورة الفرض"
            >
              <img
                src={message.image.previewUrl}
                alt={message.image.name || "صورة الفرض المرفوعة"}
                referrerPolicy="no-referrer"
                className="max-h-60 w-auto object-contain block"
              />
            </button>
          )}

          {message.text && (
            <div
              dir="auto"
              className="text-[15.5px] sm:text-[16px] font-semibold leading-relaxed whitespace-pre-wrap break-words"
            >
              {message.text}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (message.isError) {
    return (
      <div className="flex items-start gap-3 rounded-2xl bg-danger-bg border border-danger-border px-4 py-3.5">
        <AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold text-danger">
            تعذّر إكمال الطلب
          </div>
          <p dir="auto" className="text-sm text-ink mt-1 leading-relaxed">
            {message.text}
          </p>
          {canRetry && (
            <button
              type="button"
              onClick={onRetry}
              disabled={isLoading}
              className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface border border-danger-border text-danger text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>إعادة المحاولة</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const thinkingHeadline = message.thinkingSummary
    ? deriveThinkingHeadline(message.thinkingSummary, responseDir)
    : "";

  return (
    <article className="flex flex-col" dir={responseDir}>
      {/* Error type badge for corrected attempts */}
      {errorType && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-bold border ${errorTypeBadgeClasses(
              errorType.category
            )}`}
          >
            {errorType.category === "none" ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {responseDir === "ltr"
                ? `Type d'erreur : ${errorType.labelFr}`
                : `نوع الخطأ: ${errorType.labelAr}`}
            </span>
          </span>
        </div>
      )}

      {/* Quiet collapsible real reasoning summary line */}
      {message.thinkingSummary && (
        <div className="mb-3.5">
          <button
            type="button"
            onClick={() => setThoughtOpen((prev) => !prev)}
            aria-expanded={thoughtOpen}
            className="inline-flex items-center gap-2 text-[13.5px] text-ink-muted hover:text-ink-secondary transition-colors cursor-pointer max-w-full"
          >
            <History className="w-4 h-4 shrink-0 stroke-[1.75]" />
            <span className="truncate">{thinkingHeadline}</span>
            {thoughtOpen ? (
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <ChevronRight
                className={`w-3.5 h-3.5 shrink-0 ${
                  responseDir === "rtl" ? "rotate-180" : ""
                }`}
              />
            )}
          </button>

          {thoughtOpen && (
            <div className="mt-2 px-3.5 py-2.5 rounded-xl bg-user-bubble/65 border border-hairline text-[13px] leading-relaxed text-ink-secondary whitespace-pre-wrap">
              {message.thinkingSummary}
            </div>
          )}
        </div>
      )}

      {/* Book-like answer prose with Verify-Then-Answer collapsible card and LaTeX copy */}
      <MathMarkdown content={message.text} direction={responseDir} />

      {/* Footer actions */}
      <div
        dir="rtl"
        className="mt-4 pt-2.5 flex flex-wrap items-center justify-between gap-2"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs text-ink-muted hover:text-ink hover:bg-user-bubble transition-colors cursor-pointer whitespace-nowrap"
            title="نسخ الحل كاملاً"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-accent" />
                <span className="text-accent">تم النسخ</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>نسخ الحل</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleExportShare}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs text-ink-muted hover:text-ink hover:bg-user-bubble transition-colors cursor-pointer whitespace-nowrap"
            title="تصدير أو مشاركة الحل"
          >
            {exported ? (
              <>
                <Check className="w-3.5 h-3.5 text-accent" />
                <span className="text-accent">تم التصدير</span>
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5" />
                <span>تصدير</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSaveFlashcard(message)}
            disabled={isSavingFlashcard || Boolean(message.flashcardSaved)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs transition-colors cursor-pointer whitespace-nowrap disabled:cursor-default ${
              message.flashcardSaved
                ? "text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/35"
                : "text-ink-muted hover:text-accent hover:bg-accent-soft"
            }`}
            title="حفظ في بطاقات المراجعة للعمل دون إنترنت"
          >
            {isSavingFlashcard ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>جارٍ الاستخراج…</span>
              </>
            ) : message.flashcardSaved ? (
              <>
                <BookmarkCheck className="w-3.5 h-3.5" />
                <span>حُفظت بطاقة</span>
              </>
            ) : (
              <>
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>احفظ كبطاقة</span>
              </>
            )}
          </button>

          {message.fromCache && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-user-bubble border border-hairline text-[11px] font-bold text-ink-muted whitespace-nowrap">
              <Database className="w-3 h-3" />
              <span>من الذاكرة المؤقتة</span>
            </span>
          )}

          {isLastAssistant && !isLoading && (
            <>
              <button
                type="button"
                onClick={() => onFollowUpAction("detailed_solution")}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs text-ink-secondary border border-hairline hover:border-hairline-strong hover:text-ink hover:bg-surface transition-colors cursor-pointer whitespace-nowrap"
              >
                <ListChecks className="w-3.5 h-3.5 text-ink-muted" />
                <span>{message.action === "hint_only" ? "أظهر الحل التفصيلي" : "حل تفصيلي"}</span>
              </button>
              <button
                type="button"
                onClick={() => onFollowUpAction("correct_attempt")}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs text-ink-secondary border border-hairline hover:border-hairline-strong hover:text-ink hover:bg-surface transition-colors cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-ink-muted" />
                <span>صحّح محاولتي</span>
              </button>
              <button
                type="button"
                onClick={() => onFollowUpAction("generate_similar")}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs text-ink-secondary border border-hairline hover:border-hairline-strong hover:text-ink hover:bg-surface transition-colors cursor-pointer whitespace-nowrap"
              >
                <CopyPlus className="w-3.5 h-3.5 text-ink-muted" />
                <span>ولّد فرضاً مشابهاً</span>
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
