import { useEffect, useRef, useState } from "react";
import { ChevronDown, Check, GraduationCap } from "lucide-react";
import type { StudyAction, StudySubject } from "../types";
import {
  ACTION_LABEL_MAP,
  LEVEL_SUGGESTIONS,
  SUBJECT_OPTIONS,
  SUBJECT_SHORT_MAP,
} from "../constants";

interface ModeSelectorDropdownProps {
  subject: StudySubject;
  onSubjectChange: (subject: StudySubject) => void;
  action: StudyAction;
  onActionChange: (action: StudyAction) => void;
  level: string;
  onLevelChange: (level: string) => void;
}

const MODE_OPTIONS: Array<{ id: StudyAction; label: string }> = [
  { id: "default", label: "حل ومدقّق" },
  { id: "detailed_solution", label: "حل تفصيلي" },
  { id: "hint_only", label: "تلميح فقط" },
  { id: "correct_attempt", label: "صحّح محاولتي" },
  { id: "generate_similar", label: "فرض مشابه" },
];

export function ModeSelectorDropdown({
  subject,
  onSubjectChange,
  action,
  onActionChange,
  level,
  onLevelChange,
}: ModeSelectorDropdownProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const modeLabel = ACTION_LABEL_MAP[action];
  const subjectLabel = SUBJECT_SHORT_MAP[subject];
  const displayLabel = `${modeLabel} · ${subjectLabel}`;

  return (
    <div ref={containerRef} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[13.5px] font-medium text-ink hover:bg-black/[0.04] dark:hover:bg-white/[0.07] transition-colors cursor-pointer max-w-[175px] sm:max-w-[260px]"
      >
        <span className="truncate">{displayLabel}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-ink-muted shrink-0 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="إعدادات المادة والوضع الدراسي"
          className="absolute right-0 mt-2 w-[300px] sm:w-[320px] rounded-2xl bg-surface border border-hairline shadow-[0_14px_40px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_44px_rgba(0,0,0,0.45)] p-3.5 z-40"
        >
          {/* Mode section */}
          <div className="mb-3">
            <div className="text-[11px] font-medium text-ink-muted px-1 mb-1.5">
              طريقة الإجابة
            </div>
            <div className="grid grid-cols-2 gap-1">
              {MODE_OPTIONS.map((opt) => {
                const active = action === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onActionChange(opt.id)}
                    className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? "bg-accent-soft text-accent border border-accent/25"
                        : "text-ink-secondary hover:bg-user-bubble border border-transparent"
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {active && <Check className="w-3 h-3 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-px bg-hairline my-2.5" />

          {/* Subject section */}
          <div className="mb-3">
            <div className="text-[11px] font-medium text-ink-muted px-1 mb-1.5">
              المادة الدراسية
            </div>
            <div className="max-h-44 overflow-y-auto calm-scroll space-y-0.5">
              {SUBJECT_OPTIONS.map((opt) => {
                const active = subject === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onSubjectChange(opt.id);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                      active
                        ? "bg-accent-soft text-accent font-medium"
                        : "text-ink-secondary hover:bg-user-bubble"
                    }`}
                  >
                    <span>{opt.label}</span>
                    {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-px bg-hairline my-2.5" />

          {/* Optional level input */}
          <div>
            <label className="text-[11px] font-medium text-ink-muted px-1 mb-1.5 block">
              المستوى الدراسي (اختياري)
            </label>
            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-user-bubble/60 border border-hairline focus-within:border-accent">
              <GraduationCap className="w-3.5 h-3.5 text-ink-muted shrink-0" />
              <input
                type="text"
                list="dropdown-levels-datalist"
                value={level}
                onChange={(e) => onLevelChange(e.target.value)}
                placeholder="مثال: الثانية بكالوريا"
                maxLength={60}
                className="w-full bg-transparent text-xs text-ink placeholder:text-ink-muted focus:outline-none"
              />
              <datalist id="dropdown-levels-datalist">
                {LEVEL_SUGGESTIONS.map((lvl) => (
                  <option key={lvl} value={lvl} />
                ))}
              </datalist>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
