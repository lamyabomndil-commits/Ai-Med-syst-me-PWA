import { useMemo, useState } from "react";
import { Plus, Trash2, MessageSquare, HelpCircle, X, ChevronDown, ChevronUp, Layers, ClipboardCheck } from "lucide-react";
import type { Conversation } from "../types";
import { ACCURACY_TIPS, SUBJECT_SHORT_MAP } from "../constants";
import { groupConversationsByDate } from "../utils/storage";
import { BrandMark } from "./BrandMark";
import { PWAInstallButton } from "./PWAInstallButton";

type SessionLevelFilter = "all" | "auto" | "college" | "tc" | "bacplus";

const LEVEL_FILTER_OPTIONS: Array<{ id: SessionLevelFilter; label: string }> = [
  { id: "all", label: "الكل" },
  { id: "auto", label: "Auto" },
  { id: "college", label: "Collège" },
  { id: "tc", label: "TC" },
  { id: "bacplus", label: "Bac+" },
];

function matchesLevelFilter(conv: Conversation, filter: SessionLevelFilter): boolean {
  if (filter === "all") return true;
  if (filter === "auto") return conv.subject === "auto" || !conv.level.trim();
  const levelLower = conv.level.toLowerCase();
  if (filter === "college") {
    return (
      levelLower.includes("collège") ||
      levelLower.includes("college") ||
      levelLower.includes("إعدادي") ||
      levelLower.includes("ابتدائي") ||
      levelLower.includes("primaire")
    );
  }
  if (filter === "tc") {
    return (
      levelLower.includes("tc") ||
      levelLower.includes("tronc") ||
      levelLower.includes("جذع")
    );
  }
  if (filter === "bacplus") {
    return (
      levelLower.includes("bac") ||
      levelLower.includes("بكالوريا") ||
      levelLower.includes("cpge") ||
      levelLower.includes("univ") ||
      levelLower.includes("جامع") ||
      levelLower.includes("supérieur")
    );
  }
  return true;
}

interface SidebarProps {
  conversations: Conversation[];
  activeConversationId: string | null;
  flashcardCount: number;
  mistakesCount: number;
  isOpen: boolean;
  onCloseMobile: () => void;
  onNewChat: () => void;
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onOpenFlashcards: () => void;
  onOpenMistakesReview: () => void;
}

export function Sidebar({
  conversations,
  activeConversationId,
  flashcardCount,
  mistakesCount,
  isOpen,
  onCloseMobile,
  onNewChat,
  onSelectConversation,
  onDeleteConversation,
  onOpenFlashcards,
  onOpenMistakesReview,
}: SidebarProps) {
  const [tipsExpanded, setTipsExpanded] = useState(false);
  const [levelFilter, setLevelFilter] = useState<SessionLevelFilter>("all");

  const filteredConversations = useMemo(
    () => conversations.filter((conv) => matchesLevelFilter(conv, levelFilter)),
    [conversations, levelFilter]
  );

  const grouped = useMemo(
    () => groupConversationsByDate(filteredConversations),
    [filteredConversations]
  );

  const sidebarContent = (
    <aside className="flex flex-col h-full w-72 bg-sidebar border-l border-hairline text-ink select-none">
      {/* Brand header */}
      <div className="flex items-center justify-between px-4 h-14 border-b border-hairline shrink-0">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-ink hover:opacity-85 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          aria-label="العودة إلى الرئيسية"
        >
          <BrandMark className="w-7 h-7 shrink-0" />
          <span className="font-display-brand text-[16.5px] font-semibold leading-none" dir="ltr">
            Ai Med système
          </span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-lg text-ink-secondary hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          aria-label="إغلاق القائمة"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary sidebar actions */}
      <div className="p-3 space-y-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-surface border border-hairline-strong text-ink text-sm font-medium hover:border-accent/50 transition-colors cursor-pointer whitespace-nowrap shadow-xs dark:shadow-none"
        >
          <Plus className="w-4 h-4 text-accent" />
          <span>محادثة جديدة</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenFlashcards();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-between gap-2 py-2 px-3.5 rounded-xl bg-surface/60 border border-hairline text-ink-secondary text-xs font-bold hover:text-ink hover:border-hairline-strong transition-colors cursor-pointer whitespace-nowrap"
        >
          <span className="inline-flex items-center gap-2">
            <Layers className="w-3.5 h-3.5 text-accent" />
            <span>بطاقات المراجعة</span>
          </span>
          <span className="text-[11px] text-ink-muted tabular-nums">
            {flashcardCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenMistakesReview();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-between gap-2 py-2 px-3.5 rounded-xl bg-surface/60 border border-hairline text-ink-secondary text-xs font-bold hover:text-ink hover:border-hairline-strong transition-colors cursor-pointer whitespace-nowrap"
        >
          <span className="inline-flex items-center gap-2">
            <ClipboardCheck className="w-3.5 h-3.5 text-accent" />
            <span>مراجعة أخطائي السابقة</span>
          </span>
          <span className="text-[11px] text-ink-muted tabular-nums">
            {mistakesCount}
          </span>
        </button>

        {/* Session level/category filter chips */}
        {conversations.length > 0 && (
          <div
            className="flex items-center gap-1 overflow-x-auto pb-0.5 calm-scroll pt-1"
            role="group"
            aria-label="تصفية الجلسات حسب المستوى"
          >
            {LEVEL_FILTER_OPTIONS.map((opt) => {
              const active = levelFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLevelFilter(opt.id)}
                  dir={opt.id === "all" ? "rtl" : "ltr"}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-accent text-white border-accent"
                      : "bg-surface/75 text-ink-secondary border-hairline hover:border-hairline-strong"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Conversation list */}
      <nav
        className="flex-1 overflow-y-auto calm-scroll px-2.5 pb-4"
        aria-label="المحادثات السابقة"
      >
        {grouped.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs text-ink-muted leading-relaxed">
            {conversations.length === 0 ? (
              <>
                لا توجد محادثات محفوظة بعد.
                <br />
                ابدأ بطرح سؤال أو رفع صورة فرض.
              </>
            ) : (
              "لا توجد محادثات مطابقة لهذا المستوى."
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {grouped.map((group) => (
              <div key={group.label}>
                <div className="px-2.5 mb-1.5 text-[11px] font-medium text-ink-muted">
                  {group.label}
                </div>
                <ul className="space-y-0.5">
                  {group.items.map((conv) => {
                    const isActive = conv.id === activeConversationId;
                    return (
                      <li key={conv.id} className="group relative">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectConversation(conv.id);
                            onCloseMobile();
                          }}
                          className={`w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl text-start transition-colors cursor-pointer ${
                            isActive
                              ? "bg-surface text-ink border border-hairline shadow-xs dark:shadow-none"
                              : "text-ink-secondary hover:bg-black/[0.04] dark:hover:bg-white/[0.05] border border-transparent"
                          }`}
                        >
                          <MessageSquare
                            className={`w-3.5 h-3.5 mt-1 shrink-0 ${
                              isActive ? "text-accent" : "text-ink-muted"
                            }`}
                          />
                          <div className="min-w-0 flex-1 pl-6">
                            <div
                              dir="auto"
                              className={`text-[13px] truncate leading-snug ${
                                isActive ? "font-medium text-ink" : "font-normal"
                              }`}
                            >
                              {conv.title}
                            </div>
                            <div className="text-[11px] text-ink-muted mt-0.5 truncate tabular-nums">
                              <span>{SUBJECT_SHORT_MAP[conv.subject]}</span>
                              <span aria-hidden="true"> · </span>
                              <span>{conv.messages.length} رسائل</span>
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteConversation(conv.id);
                          }}
                          title="حذف المحادثة"
                          aria-label={`حذف محادثة ${conv.title}`}
                          className="absolute left-2 top-2.5 p-1 rounded-md text-ink-muted opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-danger hover:bg-danger-bg transition-all cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </nav>

      {/* Install button & compact study accuracy guide */}
      <div className="border-t border-hairline p-3 space-y-2 shrink-0">
        <PWAInstallButton />
        <button
          type="button"
          onClick={() => setTipsExpanded((prev) => !prev)}
          className="w-full flex items-center justify-between px-2 py-1.5 rounded-xl text-xs font-medium text-ink-secondary hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
          aria-expanded={tipsExpanded}
        >
          <span className="flex items-center gap-2">
            <HelpCircle className="w-3.5 h-3.5 text-accent" />
            <span>دليل الدقة في الإجابات</span>
          </span>
          {tipsExpanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-ink-muted" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5 text-ink-muted" />
          )}
        </button>
        {tipsExpanded && (
          <div className="mt-2 px-2 pb-1 space-y-2.5 text-[11.5px] leading-relaxed text-ink-secondary max-h-56 overflow-y-auto calm-scroll">
            {ACCURACY_TIPS.map((tip) => (
              <div key={tip.title}>
                <div className="font-semibold text-ink">{tip.title}</div>
                <p className="text-ink-muted mt-0.5">{tip.description}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );

  return (
    <>
      <div
        className={`hidden lg:block shrink-0 h-full overflow-hidden transition-[width] duration-200 ease-out ${
          isOpen ? "w-72" : "w-0"
        }`}
      >
        {sidebarContent}
      </div>

      {isOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-black/30 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 h-full shadow-2xl">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
