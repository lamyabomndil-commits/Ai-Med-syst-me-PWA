import { useEffect, useMemo, useState } from "react";
import { X, ClipboardCheck, ArrowUpLeft, CheckCircle2, AlertTriangle } from "lucide-react";
import type { Conversation } from "../types";
import { SUBJECT_SHORT_MAP } from "../constants";
import { MathMarkdown, detectTextDirection } from "./MathMarkdown";
import {
  errorTypeBadgeClasses,
  extractErrorType,
  type MistakeCategory,
} from "./MessageItem";

interface MistakeEntry {
  id: string;
  conversationId: string;
  conversationTitle: string;
  subjectLabel: string;
  timestamp: number;
  attemptSnippet: string;
  correctionText: string;
  category: MistakeCategory;
  categoryLabel: string;
}

interface MistakesReviewModalProps {
  isOpen: boolean;
  conversations: Conversation[];
  onClose: () => void;
  onSelectConversation: (conversationId: string) => void;
}

const FILTER_OPTIONS: Array<{ id: "all" | MistakeCategory; label: string }> = [
  { id: "all", label: "الكل" },
  { id: "signe", label: "إشارة" },
  { id: "encadrement", label: "تأطير" },
  { id: "methodologie", label: "منهجية" },
  { id: "lecture", label: "قراءة" },
];

export function MistakesReviewModal({
  isOpen,
  conversations,
  onClose,
  onSelectConversation,
}: MistakesReviewModalProps) {
  const [filter, setFilter] = useState<"all" | MistakeCategory>("all");

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  const entries = useMemo<MistakeEntry[]>(() => {
    const collected: MistakeEntry[] = [];
    for (const conv of conversations) {
      for (let i = 0; i < conv.messages.length; i++) {
        const msg = conv.messages[i];
        if (msg.role !== "assistant" || msg.isError || msg.action !== "correct_attempt") {
          continue;
        }

        let attemptSnippet = "";
        for (let j = i - 1; j >= 0; j--) {
          if (conv.messages[j].role === "user") {
            attemptSnippet = conv.messages[j].text.trim();
            break;
          }
        }

        const extracted = extractErrorType(msg.text);
        collected.push({
          id: msg.id,
          conversationId: conv.id,
          conversationTitle: conv.title,
          subjectLabel: SUBJECT_SHORT_MAP[conv.subject],
          timestamp: msg.timestamp,
          attemptSnippet,
          correctionText: msg.text,
          category: extracted?.category ?? "other",
          categoryLabel: extracted?.labelAr ?? "ملاحظة تصحيح",
        });
      }
    }

    return collected.sort((a, b) => b.timestamp - a.timestamp).slice(0, 20);
  }, [conversations]);

  const counts = useMemo(() => {
    const map: Record<string, number> = {
      all: entries.length,
      signe: 0,
      encadrement: 0,
      methodologie: 0,
      lecture: 0,
      other: 0,
      none: 0,
    };
    for (const entry of entries) {
      map[entry.category] = (map[entry.category] ?? 0) + 1;
    }
    return map;
  }, [entries]);

  const filteredEntries = useMemo(() => {
    if (filter === "all") return entries;
    return entries.filter((e) => e.category === filter);
  }, [entries, filter]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="مراجعة أخطائي السابقة"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[88dvh] flex flex-col rounded-3xl bg-surface border border-hairline-strong shadow-[0_24px_60px_-18px_rgba(15,23,42,0.35)] dark:shadow-[0_24px_60px_-18px_rgba(0,0,0,0.75)] overflow-hidden"
      >
        {/* Header */}
        <header className="flex items-center justify-between gap-3 px-5 py-4 border-b border-hairline bg-sidebar/80 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-accent-soft text-accent inline-flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[18px] font-bold text-ink truncate">
                مراجعة أخطائي السابقة
              </h2>
              <p className="text-[12px] text-ink-muted truncate">
                ملخص آخر المحاولات المصحّحة لمراجعتها بسرعة قبل الفرض
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة المراجعة"
            className="w-9 h-9 rounded-full text-ink-secondary hover:text-ink hover:bg-user-bubble inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Summary & filter pills */}
        {entries.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 px-5 py-3 border-b border-hairline bg-canvas/80 shrink-0">
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.id;
              const count = counts[opt.id] ?? 0;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilter(opt.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? "bg-accent text-white border-accent"
                      : "bg-surface text-ink-secondary border-hairline hover:border-hairline-strong"
                  }`}
                >
                  <span>{opt.label}</span>
                  <span
                    className={`tabular-nums text-[11px] ${
                      active ? "text-white/90" : "text-ink-muted"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto calm-scroll p-5 space-y-4">
          {entries.length === 0 ? (
            <div className="py-12 px-4 text-center">
              <div className="w-12 h-12 rounded-2xl bg-accent-soft text-accent inline-flex items-center justify-center mx-auto mb-3">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-[16px] font-bold text-ink">
                لا توجد محاولات مصحّحة بعد
              </h3>
              <p className="mt-1.5 text-[13.5px] text-ink-secondary max-w-md mx-auto leading-relaxed">
                عند استعمال زر «صحّح محاولتي» لتصحيح حلك، سيجمع Ai Med système هنا نوع الخطأ وتصحيحه تلقائياً لمراجعته قبل الفروض.
              </p>
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="py-10 text-center text-[13.5px] text-ink-muted">
              لا توجد أخطاء مسجّلة ضمن هذا التصنيف حالياً.
            </div>
          ) : (
            filteredEntries.map((entry) => {
              const dir = detectTextDirection(entry.correctionText);
              const dateStr = new Date(entry.timestamp).toLocaleDateString("ar-MA", {
                day: "numeric",
                month: "short",
                year: "numeric",
              });

              return (
                <article
                  key={entry.id}
                  className="rounded-2xl border border-hairline-strong bg-canvas overflow-hidden"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-user-bubble/60 border-b border-hairline">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] font-bold border ${errorTypeBadgeClasses(
                          entry.category
                        )}`}
                      >
                        {entry.category === "none" ? (
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                        )}
                        <span>{entry.categoryLabel}</span>
                      </span>
                      <span className="text-[12px] font-bold text-ink-secondary truncate max-w-[200px]">
                        {entry.conversationTitle}
                      </span>
                      <span className="text-[11px] text-ink-muted">
                        {entry.subjectLabel} · {dateStr}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onSelectConversation(entry.conversationId);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface border border-hairline text-[11.5px] font-bold text-accent hover:border-accent/50 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <span>فتح المحادثة</span>
                      <ArrowUpLeft className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="p-4 space-y-3">
                    {entry.attemptSnippet && (
                      <div className="rounded-xl bg-user-bubble/50 border border-hairline px-3 py-2 text-[12.5px] text-ink-secondary">
                        <span className="font-bold text-ink ml-1">المحاولَة:</span>
                        <span dir="auto" className="line-clamp-3">
                          {entry.attemptSnippet}
                        </span>
                      </div>
                    )}

                    <MathMarkdown content={entry.correctionText} direction={dir} />
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
