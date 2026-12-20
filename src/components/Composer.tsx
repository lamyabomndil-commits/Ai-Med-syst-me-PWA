import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, ClipboardEvent, DragEvent, KeyboardEvent } from "react";
import {
  ArrowUp,
  Camera,
  FileCheck2,
  FilePlus2,
  ImagePlus,
  Lightbulb,
  ListChecks,
  Mic,
  MicOff,
  Plus,
  Square,
  X,
  AlertCircle,
  Trash2,
  HelpCircle,
  Layers,
  Shuffle,
} from "lucide-react";
import type { ImageAttachment, StudyAction } from "../types";
import { ACCURACY_TIPS, QUICK_ACTIONS } from "../constants";
import { formatFileSize, processImageFile } from "../utils/image";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}
interface SpeechWindow extends Window {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
}

interface ComposerProps {
  value: string;
  onChange: (val: string) => void;
  action: StudyAction;
  onActionChange: (action: StudyAction) => void;
  sameDifficultyNewNumbers: boolean;
  onSameDifficultyNewNumbersChange: (value: boolean) => void;
  attachment: ImageAttachment | null;
  onAttachmentChange: (attachment: ImageAttachment | null) => void;
  isLoading: boolean;
  isOnline: boolean;
  onSubmit: (overrideAction?: StudyAction) => void;
  onCancel: () => void;
  onPreviewImage: (url: string, alt: string) => void;
  onOpenFlashcards: () => void;
  hasConversationHistory: boolean;
}

function renderActionBadge(actionId: Exclude<StudyAction, "default">) {
  if (actionId === "correct_attempt") {
    return (
      <span className="w-6 h-6 rounded-lg bg-[#EAF3FF] dark:bg-[#1A2A46] text-[#2B6CB0] dark:text-[#7FB3FF] inline-flex items-center justify-center shrink-0">
        <FileCheck2 className="w-3.5 h-3.5 stroke-[1.9]" />
      </span>
    );
  }
  if (actionId === "generate_similar") {
    return (
      <span className="w-6 h-6 rounded-lg bg-[#F2ECFF] dark:bg-[#281E42] text-[#7B4FD6] dark:text-[#C4A5FF] inline-flex items-center justify-center shrink-0">
        <FilePlus2 className="w-3.5 h-3.5 stroke-[1.9]" />
      </span>
    );
  }
  if (actionId === "hint_only") {
    return (
      <span className="w-6 h-6 rounded-lg bg-[#FFF6E5] dark:bg-[#3A2B12] text-[#B7791F] dark:text-[#F6C868] inline-flex items-center justify-center shrink-0">
        <Lightbulb className="w-3.5 h-3.5 stroke-[1.9]" />
      </span>
    );
  }
  return (
    <span className="w-6 h-6 rounded-lg bg-[#E6F7F5] dark:bg-[#143030] text-[#0E8A80] dark:text-[#6AD8CE] inline-flex items-center justify-center shrink-0">
      <ListChecks className="w-3.5 h-3.5 stroke-[1.9]" />
    </span>
  );
}

export function Composer({
  value,
  onChange,
  action,
  onActionChange,
  sameDifficultyNewNumbers,
  onSameDifficultyNewNumbersChange,
  attachment,
  onAttachmentChange,
  isLoading,
  isOnline,
  onSubmit,
  onCancel,
  onPreviewImage,
  onOpenFlashcards,
  hasConversationHistory,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const plusMenuRef = useRef<HTMLDivElement>(null);
  const tipsMenuRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [tipsMenuOpen, setTipsMenuOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  const isMultiline = value.includes("\n") || value.length > 52 || Boolean(attachment);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value]);

  useEffect(() => {
    if (!plusMenuOpen && !tipsMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (plusMenuOpen && plusMenuRef.current && !plusMenuRef.current.contains(target)) {
        setPlusMenuOpen(false);
      }
      if (tipsMenuOpen && tipsMenuRef.current && !tipsMenuRef.current.contains(target)) {
        setTipsMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [plusMenuOpen, tipsMenuOpen]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const handleFileSelected = async (file: File | undefined | null) => {
    if (!file) return;
    setUploadError(null);
    setPlusMenuOpen(false);
    setIsProcessingImage(true);
    try {
      const processed = await processImageFile(file);
      onAttachmentChange(processed);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "تعذّر رفع الصورة. يُرجى المحاولة مجدداً."
      );
    } finally {
      setIsProcessingImage(false);
      if (galleryInputRef.current) galleryInputRef.current.value = "";
      if (cameraInputRef.current) cameraInputRef.current.value = "";
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    void handleFileSelected(e.target.files?.[0]);
  };

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith("image/")) {
        e.preventDefault();
        void handleFileSelected(item.getAsFile());
        return;
      }
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) void handleFileSelected(file);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!isLoading && (value.trim() || attachment)) {
        onSubmit();
      }
    }
  };

  const handleToggleVoice = () => {
    setSpeechNotice(null);
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as SpeechWindow;
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) {
      setSpeechNotice("الإملاء الصوتي غير مدعوم في هذا المتصفح. يمكنك الكتابة أو رفع صورة الفرض.");
      return;
    }

    try {
      const recognition = new SpeechCtor();
      recognition.lang = "ar-MA";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          onChange(value.trim() ? `${value.trim()} ${transcript}` : transcript);
        }
      };
      recognition.onerror = () => {
        setIsListening(false);
        setSpeechNotice("تعذّر التقاط الصوت. تحقّق من إذن الميكروفون ثم حاول مجدداً.");
      };
      recognition.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      setSpeechNotice("تعذّر تشغيل الميكروفون حالياً.");
    }
  };

  const activeQuickAction = QUICK_ACTIONS.find((a) => a.id === action);
  const placeholderText = !isOnline
    ? "أنت غير متصل — تصفّح المحادثات أو بطاقات المراجعة المحفوظة"
    : activeQuickAction
      ? activeQuickAction.helperPlaceholder
      : "اسأل Ai Med système...";

  const hasContent =
    value.trim().length > 0 ||
    Boolean(attachment) ||
    (hasConversationHistory && action !== "default");

  const canSubmit = !isLoading && !isProcessingImage && hasContent;

  return (
    <div className="w-full">
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={handleFileInputChange}
        className="hidden"
        aria-hidden="true"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileInputChange}
        className="hidden"
        aria-hidden="true"
      />

      {/* Smart quick action floating pills */}
      <div
        className="flex items-center justify-start gap-1.5 sm:gap-2 mb-2.5 overflow-x-auto pb-0.5 calm-scroll"
        role="group"
        aria-label="أدوات الدراسة الذكية"
      >
        {QUICK_ACTIONS.map((btn) => {
          const isActive = action === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => {
                onActionChange(isActive ? "default" : btn.id);
                textareaRef.current?.focus();
              }}
              aria-pressed={isActive}
              className={`inline-flex items-center gap-1.5 pr-3 pl-1.5 py-1.5 rounded-full text-[12.5px] font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer border ${
                isActive
                  ? "bg-accent-soft border-accent/50 text-accent shadow-xs"
                  : "bg-surface border-hairline text-ink hover:border-hairline-strong shadow-[0_2px_8px_rgba(15,23,42,0.04)] dark:shadow-none"
              }`}
            >
              <span>{btn.label}</span>
              {renderActionBadge(btn.id)}
            </button>
          );
        })}
      </div>

      {/* Inline option for generating similar exams with new numbers & identical difficulty */}
      {action === "generate_similar" && (
        <div className="mb-2.5 flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSameDifficultyNewNumbersChange(!sameDifficultyNewNumbers)}
            aria-pressed={sameDifficultyNewNumbers}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[12px] font-bold border transition-all cursor-pointer whitespace-nowrap ${
              sameDifficultyNewNumbers
                ? "bg-[#F2ECFF] dark:bg-[#281E42] border-[#9B7CF0] dark:border-[#7E60D6] text-[#5B32B8] dark:text-[#D5C0FF]"
                : "bg-surface border-hairline text-ink-secondary hover:border-hairline-strong"
            }`}
          >
            <Shuffle className="w-3.5 h-3.5 shrink-0" />
            <span>تغيير الأرقام فقط (نفس الصعوبة)</span>
          </button>
        </div>
      )}

      {/* Inline notices */}
      {(uploadError || speechNotice) && (
        <div className="mb-2.5 flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-danger-bg border border-danger-border text-danger text-xs">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span className="flex-1">{uploadError || speechNotice}</span>
          <button
            type="button"
            onClick={() => {
              setUploadError(null);
              setSpeechNotice(null);
            }}
            className="p-0.5 hover:opacity-75 cursor-pointer"
            aria-label="إغلاق التنبيه"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Signature gradient-bordered rounded composer pill */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`composer-ring relative transition-all duration-150 ${
          isMultiline ? "rounded-[26px]" : "rounded-full"
        } ${isDragging ? "scale-[1.01]" : ""}`}
      >
        <div
          className={`relative bg-surface transition-all duration-150 ${
            isMultiline ? "rounded-[24.5px]" : "rounded-full"
          }`}
        >
          {isDragging && (
            <div className="absolute inset-0 z-20 flex items-center justify-center rounded-[24px] bg-accent-soft/95 border border-dashed border-accent pointer-events-none">
              <span className="text-sm font-medium text-accent">
                أفلت صورة الفرض هنا لإرفاقها
              </span>
            </div>
          )}

          {/* Attached image preview */}
          {(attachment || isProcessingImage) && (
            <div className="px-4 pt-3 flex items-center gap-3">
              {isProcessingImage ? (
                <div className="text-xs text-ink-secondary py-1.5">
                  جارٍ تجهيز الصورة وضغطها مع الحفاظ على وضوح الأرقام والأسطر...
                </div>
              ) : attachment ? (
                <div className="flex items-center gap-2.5 p-1.5 pl-2.5 rounded-2xl bg-user-bubble border border-hairline max-w-full">
                  <button
                    type="button"
                    onClick={() => onPreviewImage(attachment.previewUrl, attachment.name)}
                    className="shrink-0 w-10 h-10 rounded-xl overflow-hidden border border-hairline cursor-pointer hover:opacity-90 transition-opacity"
                    title="معاينة الصورة"
                  >
                    <img
                      src={attachment.previewUrl}
                      alt={attachment.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-ink truncate max-w-[180px]" dir="auto">
                      {attachment.name}
                    </div>
                    <div className="text-[11px] text-ink-muted tabular-nums">
                      {formatFileSize(attachment.sizeBytes)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAttachmentChange(null)}
                    className="p-1 rounded-full text-ink-muted hover:text-danger hover:bg-danger-bg transition-colors cursor-pointer shrink-0"
                    aria-label="إزالة الصورة المرفقة"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : null}
            </div>
          )}

          {/* Main input row */}
          <div className="flex items-end gap-1.5 px-2 py-1.5 sm:px-2.5 sm:py-2">
            {/* End in RTL (left visually): Send/Stop/Wave + Camera */}
            <div className="flex items-center gap-1.5 shrink-0 order-3">
              {isLoading ? (
                <button
                  type="button"
                  onClick={onCancel}
                  className="w-10 h-10 rounded-full bg-ink text-surface inline-flex items-center justify-center hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                  aria-label="إيقاف الطلب"
                  title="إيقاف"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>
              ) : hasContent ? (
                <button
                  type="button"
                  onClick={() => onSubmit()}
                  disabled={!canSubmit}
                  className="w-10 h-10 rounded-full bg-gradient-to-tr from-[#3B63D6] to-[#7B61E8] text-white inline-flex items-center justify-center shadow-sm hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-45 shrink-0"
                  aria-label="إرسال السؤال"
                  title="إرسال (Enter)"
                >
                  <ArrowUp className="w-4 h-4 stroke-[2.4]" />
                </button>
              ) : (
                <div ref={tipsMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setTipsMenuOpen((prev) => !prev)}
                    className="w-10 h-10 rounded-full inline-flex items-center justify-center hover:bg-user-bubble transition-colors cursor-pointer shrink-0"
                    aria-label="دليل الدقة والتدقيق الذاتي"
                    title="كيف يعمل التدقيق الذاتي؟"
                  >
                    <svg
                      viewBox="0 0 28 28"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      className="w-6 h-6"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id="wave-grad" x1="3" y1="14" x2="25" y2="14" gradientUnits="userSpaceOnUse">
                          <stop offset="0%" stopColor="#1D6FEB" />
                          <stop offset="52%" stopColor="#7C5CE6" />
                          <stop offset="100%" stopColor="#D946A8" />
                        </linearGradient>
                      </defs>
                      <path
                        d="M4 14.5C6.2 9.2 9.4 9.2 14 14.5C18.6 19.8 21.8 19.8 24 14.5"
                        stroke="url(#wave-grad)"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                      />
                    </svg>
                  </button>

                  {tipsMenuOpen && (
                    <div
                      role="dialog"
                      aria-label="بروتوكول الدقة والتدقيق الذاتي"
                      className="absolute left-0 bottom-12 w-[290px] sm:w-[320px] rounded-2xl bg-surface border border-hairline shadow-[0_14px_40px_rgba(15,23,42,0.14)] dark:shadow-[0_16px_44px_rgba(0,0,0,0.5)] p-4 z-40"
                    >
                      <div className="flex items-center justify-between mb-2.5">
                        <span className="text-xs font-semibold text-ink">
                          بروتوكول الحل والتدقيق الذاتي
                        </span>
                        <button
                          type="button"
                          onClick={() => setTipsMenuOpen(false)}
                          className="p-0.5 text-ink-muted hover:text-ink cursor-pointer"
                          aria-label="إغلاق"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="space-y-2.5 text-[12px] leading-relaxed">
                        {ACCURACY_TIPS.map((tip) => (
                          <div key={tip.title}>
                            <div className="font-semibold text-accent">{tip.title}</div>
                            <p className="text-ink-secondary mt-0.5">{tip.description}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                disabled={isProcessingImage}
                className="w-10 h-10 rounded-full border border-[#D4DCFA] dark:border-[#2E3C63] bg-[#F7F9FF] dark:bg-[#17223B] text-[#5B52D6] dark:text-[#A8B2FF] inline-flex items-center justify-center hover:bg-[#EDF2FF] dark:hover:bg-[#1F2D4E] transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                aria-label="تصوير أو رفع صورة الفرض"
                title="تصوير أو رفع صورة الفرض"
              >
                <Camera className="w-[18px] h-[18px] stroke-[1.9]" />
              </button>
            </div>

            {/* Center auto-expanding textarea */}
            <textarea
              ref={textareaRef}
              dir="auto"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              rows={1}
              placeholder={placeholderText}
              aria-label="اسأل Ai Med système"
              className="flex-1 min-w-0 order-2 resize-none bg-transparent py-2.5 px-2 text-[15px] leading-snug text-ink placeholder:text-ink-muted focus:outline-none max-h-[160px] overflow-y-auto calm-scroll"
            />

            {/* Start in RTL (right visually): Plus menu + Mic */}
            <div className="flex items-center gap-0.5 shrink-0 order-1">
              <div ref={plusMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setPlusMenuOpen((prev) => !prev)}
                  className="w-10 h-10 rounded-full text-ink-secondary hover:text-ink hover:bg-user-bubble inline-flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="الأدوات الذكية والإرفاق"
                  title="المزيد من الأدوات"
                  aria-expanded={plusMenuOpen}
                >
                  <Plus
                    className={`w-5 h-5 stroke-[1.8] transition-transform duration-150 ${
                      plusMenuOpen ? "rotate-45" : ""
                    }`}
                  />
                </button>

                {plusMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 bottom-12 w-56 rounded-2xl bg-surface border border-hairline shadow-[0_14px_38px_rgba(15,23,42,0.14)] dark:shadow-[0_16px_44px_rgba(0,0,0,0.5)] p-1.5 z-40"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setPlusMenuOpen(false);
                        galleryInputRef.current?.click();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-ink hover:bg-user-bubble transition-colors cursor-pointer"
                    >
                      <ImagePlus className="w-4 h-4 text-accent shrink-0" />
                      <span>رفع صورة فرض</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setPlusMenuOpen(false);
                        cameraInputRef.current?.click();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-ink hover:bg-user-bubble transition-colors cursor-pointer"
                    >
                      <Camera className="w-4 h-4 text-accent shrink-0" />
                      <span>التقاط صورة بالكاميرا</span>
                    </button>

                    <div className="h-px bg-hairline my-1" />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onActionChange("correct_attempt");
                        setPlusMenuOpen(false);
                        textareaRef.current?.focus();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-ink hover:bg-user-bubble transition-colors cursor-pointer"
                    >
                      <FileCheck2 className="w-4 h-4 text-[#2B6CB0] dark:text-[#7FB3FF] shrink-0" />
                      <span>صحّح محاولتي (بالسطر)</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onActionChange("generate_similar");
                        setPlusMenuOpen(false);
                        textareaRef.current?.focus();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-ink hover:bg-user-bubble transition-colors cursor-pointer"
                    >
                      <FilePlus2 className="w-4 h-4 text-[#7B4FD6] dark:text-[#C4A5FF] shrink-0" />
                      <span>ولّد فرضاً مشابهاً</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onActionChange("hint_only");
                        setPlusMenuOpen(false);
                        textareaRef.current?.focus();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-ink hover:bg-user-bubble transition-colors cursor-pointer"
                    >
                      <Lightbulb className="w-4 h-4 text-[#B7791F] dark:text-[#F6C868] shrink-0" />
                      <span>تلميح فقط</span>
                    </button>

                    <div className="h-px bg-hairline my-1" />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setPlusMenuOpen(false);
                        onOpenFlashcards();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-ink hover:bg-user-bubble transition-colors cursor-pointer"
                    >
                      <Layers className="w-4 h-4 text-ink-muted shrink-0" />
                      <span>بطاقات المراجعة (دون إنترنت)</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setPlusMenuOpen(false);
                        setTipsMenuOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-ink hover:bg-user-bubble transition-colors cursor-pointer"
                    >
                      <HelpCircle className="w-4 h-4 text-ink-muted shrink-0" />
                      <span>دليل الدقة</span>
                    </button>
                    {(value.trim() || attachment) && (
                      <>
                        <div className="h-px bg-hairline my-1" />
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onChange("");
                            onAttachmentChange(null);
                            setPlusMenuOpen(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-danger hover:bg-danger-bg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4 shrink-0" />
                          <span>مسح المسودة</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleToggleVoice}
                className={`w-10 h-10 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
                  isListening
                    ? "bg-danger-bg text-danger ring-2 ring-danger/30"
                    : "text-ink-secondary hover:text-ink hover:bg-user-bubble"
                }`}
                aria-label={isListening ? "إيقاف الإملاء الصوتي" : "إملاء صوتي"}
                title={isListening ? "إيقاف الاستماع" : "تحدث لإدخال السؤال"}
              >
                {isListening ? (
                  <MicOff className="w-[18px] h-[18px] stroke-[1.9]" />
                ) : (
                  <Mic className="w-[18px] h-[18px] stroke-[1.8]" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
