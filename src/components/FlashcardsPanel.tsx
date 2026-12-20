import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  X,
  Plus,
  RotateCw,
  Trash2,
  Check,
  RefreshCw,
  AlertTriangle,
  ChevronRight,
  ChevronLeft,
  Layers,
} from "lucide-react";
import type { Flashcard, StudySubject } from "../types";
import { SUBJECT_OPTIONS, SUBJECT_SHORT_MAP } from "../constants";

interface FlashcardsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  flashcards: Flashcard[];
  defaultSubject: StudySubject;
  defaultLevel: string;
  onAddFlashcard: (card: Omit<Flashcard, "id" | "createdAt" | "mastered">) => void;
  onToggleMastered: (id: string, mastered: boolean) => void;
  onDeleteFlashcard: (id: string) => void;
}

export function FlashcardsPanel({
  isOpen,
  onClose,
  flashcards,
  defaultSubject,
  defaultLevel,
  onAddFlashcard,
  onToggleMastered,
  onDeleteFlashcard,
}: FlashcardsPanelProps) {
  const [filterSubject, setFilterSubject] = useState<StudySubject | "all">("all");
  const [activeIndex, setActiveIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);

  // Manual offline card creation form
  const [frontInput, setFrontInput] = useState("");
  const [backInput, setBackInput] = useState("");
  const [pitfallInput, setPitfallInput] = useState("");
  const [cardSubject, setCardSubject] = useState<StudySubject>(
    defaultSubject === "auto" ? "math" : defaultSubject
  );

  const filteredCards = useMemo(() => {
    if (filterSubject === "all") return flashcards;
    return flashcards.filter((c) => c.subject === filterSubject);
  }, [flashcards, filterSubject]);

  const masteredCount = useMemo(
    () => flashcards.filter((c) => c.mastered).length,
    [flashcards]
  );

  if (!isOpen) return null;

  const safeIndex =
    filteredCards.length > 0 ? Math.min(activeIndex, filteredCards.length - 1) : 0;
  const currentCard = filteredCards[safeIndex] ?? null;

  const handleSelectFilter = (subject: StudySubject | "all") => {
    setFilterSubject(subject);
    setActiveIndex(0);
    setIsFlipped(false);
  };

  const handleNext = () => {
    if (filteredCards.length === 0) return;
    setIsFlipped(false);
    setActiveIndex((safeIndex + 1) % filteredCards.length);
  };

  const handlePrev = () => {
    if (filteredCards.length === 0) return;
    setIsFlipped(false);
    setActiveIndex((safeIndex - 1 + filteredCards.length) % filteredCards.length);
  };

  const handleCreateCard = (e: FormEvent) => {
    e.preventDefault();
    if (!frontInput.trim() || !backInput.trim()) return;
    onAddFlashcard({
      front: frontInput.trim(),
      back: backInput.trim(),
      pitfall: pitfallInput.trim() || undefined,
      subject: cardSubject,
      level: defaultLevel || undefined,
    });
    setFrontInput("");
    setBackInput("");
    setPitfallInput("");
    setShowAddForm(false);
    setFilterSubject("all");
    setActiveIndex(0);
    setIsFlipped(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-[2px] p-3 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="بطاقات المراجعة"
    >
      <div
        className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-3xl bg-surface border border-hairline shadow-[0_24px_60px_rgba(15,23,42,0.2)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.6)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-hairline shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-accent-soft text-accent inline-flex items-center justify-center shrink-0">
              <Layers className="w-[18px] h-[18px]" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold text-ink leading-tight">
                بطاقات المراجعة
              </h2>
              <p className="text-[11.5px] text-ink-muted mt-0.5 tabular-nums">
                <span>{flashcards.length} بطاقة محفوظة محلياً</span>
                <span aria-hidden="true"> · </span>
                <span>{masteredCount} متقَنة</span>
                <span aria-hidden="true"> · </span>
                <span>تعمل دون إنترنت</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-accent-soft text-accent text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAddForm ? "العودة للبطاقات" : "بطاقة جديدة"}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full text-ink-muted hover:text-ink hover:bg-user-bubble inline-flex items-center justify-center transition-colors cursor-pointer"
              aria-label="إغلاق بطاقات المراجعة"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto calm-scroll p-5">
          {showAddForm ? (
            <form onSubmit={handleCreateCard} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                  المادة
                </label>
                <select
                  value={cardSubject}
                  onChange={(e) => setCardSubject(e.target.value as StudySubject)}
                  className="w-full px-3.5 py-2 rounded-xl bg-user-bubble/60 border border-hairline text-sm text-ink focus:outline-none focus:border-accent"
                >
                  {SUBJECT_OPTIONS.filter((s) => s.id !== "auto").map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                  الوجه الأمامي (السؤال أو القاعدة)
                </label>
                <textarea
                  required
                  dir="auto"
                  rows={2}
                  value={frontInput}
                  onChange={(e) => setFrontInput(e.target.value)}
                  placeholder="مثال: ما شرط حل المعادلة |x| = a ؟"
                  className="w-full resize-none px-3.5 py-2.5 rounded-xl bg-user-bubble/60 border border-hairline text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                  الوجه الخلفي (الجواب المركز)
                </label>
                <textarea
                  required
                  dir="auto"
                  rows={3}
                  value={backInput}
                  onChange={(e) => setBackInput(e.target.value)}
                  placeholder="إذا كان a < 0 فالمجموعة S = ∅. وإذا كان a ≥ 0 فإن x = a أو x = −a."
                  className="w-full resize-none px-3.5 py-2.5 rounded-xl bg-user-bubble/60 border border-hairline text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                  تنبيه الفخ الشائع (اختياري)
                </label>
                <input
                  type="text"
                  dir="auto"
                  value={pitfallInput}
                  onChange={(e) => setPitfallInput(e.target.value)}
                  placeholder="تجنب نسيان الحل السالب x = −a عند فتح القيمة المطلقة."
                  className="w-full px-3.5 py-2 rounded-xl bg-user-bubble/60 border border-hairline text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-4 py-2 rounded-full text-xs font-medium text-ink-secondary border border-hairline hover:bg-user-bubble transition-colors cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-full text-xs font-medium bg-accent text-white hover:bg-accent-hover transition-colors cursor-pointer"
                >
                  حفظ البطاقة محلياً
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* Subject filter bar */}
              {flashcards.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-4 calm-scroll">
                  <button
                    type="button"
                    onClick={() => handleSelectFilter("all")}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                      filterSubject === "all"
                        ? "bg-accent text-white border-accent"
                        : "bg-surface text-ink-secondary border-hairline hover:border-hairline-strong"
                    }`}
                  >
                    الكل ({flashcards.length})
                  </button>
                  {SUBJECT_OPTIONS.filter(
                    (opt) =>
                      opt.id !== "auto" &&
                      flashcards.some((c) => c.subject === opt.id)
                  ).map((opt) => {
                    const count = flashcards.filter((c) => c.subject === opt.id).length;
                    const active = filterSubject === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSelectFilter(opt.id)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                          active
                            ? "bg-accent text-white border-accent"
                            : "bg-surface text-ink-secondary border-hairline hover:border-hairline-strong"
                        }`}
                      >
                        {opt.shortLabel} ({count})
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Empty state */}
              {!currentCard ? (
                <div className="py-12 px-4 text-center">
                  <div className="w-12 h-12 rounded-2xl bg-user-bubble text-ink-muted inline-flex items-center justify-center mb-3">
                    <Layers className="w-6 h-6" />
                  </div>
                  <h3 className="text-[15px] font-semibold text-ink">
                    لا توجد بطاقات مراجعة بعد
                  </h3>
                  <p className="text-xs text-ink-muted mt-1.5 max-w-sm mx-auto leading-relaxed">
                    اضغط على «احفظ كبطاقة» أسفل أي حل لاستخراج قاعدة وفخ شائع تلقائياً، أو أنشئ بطاقة يدوياً لتراجعها دون إنترنت.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowAddForm(true)}
                    className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-accent text-white text-xs font-medium hover:bg-accent-hover transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة أول بطاقة</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Interactive flip card */}
                  <button
                    type="button"
                    onClick={() => setIsFlipped((prev) => !prev)}
                    className="w-full min-h-[220px] flex flex-col justify-between p-6 rounded-2xl bg-user-bubble/60 border border-hairline-strong hover:border-accent/45 text-start transition-colors cursor-pointer"
                  >
                    <div className="w-full flex items-center justify-between gap-2 text-[11.5px] text-ink-muted">
                      <span>
                        {SUBJECT_SHORT_MAP[currentCard.subject]}
                        {currentCard.level ? ` · ${currentCard.level}` : ""}
                        {" · "}
                        {isFlipped ? "الجواب" : "السؤال"}
                      </span>
                      <span className="tabular-nums">
                        {safeIndex + 1} / {filteredCards.length}
                      </span>
                    </div>

                    <div
                      dir="auto"
                      className="my-5 text-[16px] sm:text-[17px] leading-relaxed font-medium text-ink whitespace-pre-wrap"
                    >
                      {isFlipped ? currentCard.back : currentCard.front}
                    </div>

                    {isFlipped && currentCard.pitfall ? (
                      <div
                        dir="auto"
                        className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 text-[12.5px] text-amber-900 dark:text-amber-200"
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                        <span>{currentCard.pitfall}</span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-center gap-1.5 text-xs text-ink-muted">
                        <RotateCw className="w-3.5 h-3.5" />
                        <span>اضغط لقلب البطاقة</span>
                      </div>
                    )}
                  </button>

                  {/* Mastery & navigation controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handlePrev}
                        disabled={filteredCards.length <= 1}
                        className="w-9 h-9 rounded-full border border-hairline bg-surface text-ink-secondary hover:text-ink hover:border-hairline-strong inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
                        aria-label="البطاقة السابقة"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleNext}
                        disabled={filteredCards.length <= 1}
                        className="w-9 h-9 rounded-full border border-hairline bg-surface text-ink-secondary hover:text-ink hover:border-hairline-strong inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
                        aria-label="البطاقة التالية"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onToggleMastered(currentCard.id, false);
                          handleNext();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border border-hairline text-ink-secondary hover:bg-user-bubble transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>أعد المراجعة</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onToggleMastered(currentCard.id, true);
                          handleNext();
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                          currentCard.mastered
                            ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                            : "bg-accent text-white border-accent hover:bg-accent-hover"
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{currentCard.mastered ? "متقَنة" : "أتقنتها"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteFlashcard(currentCard.id);
                          setIsFlipped(false);
                        }}
                        className="w-8 h-8 rounded-full text-ink-muted hover:text-danger hover:bg-danger-bg inline-flex items-center justify-center transition-colors cursor-pointer"
                        aria-label="حذف البطاقة"
                        title="حذف البطاقة"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
