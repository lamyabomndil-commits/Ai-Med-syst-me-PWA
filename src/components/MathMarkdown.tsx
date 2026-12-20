import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ListChecks,
  ShieldCheck,
} from "lucide-react";
import type { Components } from "react-markdown";

interface MathMarkdownProps {
  content: string;
  direction?: "rtl" | "ltr";
}

export function detectTextDirection(text: string): "rtl" | "ltr" {
  if (!text) return "rtl";
  const arabicMatches = text.match(/[\u0600-\u06FF]/g)?.length ?? 0;
  const latinMatches = text.match(/[a-zA-ZÀ-ÿ]/g)?.length ?? 0;
  if (latinMatches > arabicMatches * 1.15 && latinMatches > 8) {
    return "ltr";
  }
  return "rtl";
}

type SectionKey = "steps" | "verify" | "conclusion" | "pitfall";

interface ParsedSection {
  key: SectionKey;
  title: string;
  body: string;
}

const HEADING_PATTERNS: Array<{ key: SectionKey; regex: RegExp }> = [
  {
    key: "pitfall",
    regex: /^#{1,3}\s*(?:تنبيه\s+الفخاخ\s+الشائعة[^\n]*|Pièges\s+(?:courants|à\s+éviter)[^\n]*)\s*$/i,
  },
  {
    key: "verify",
    regex: /^#{1,3}\s*(?:التحقق\s*(?:\(\s*Vérification\s*\))?[^\n]*|Vérification[^\n]*|مؤشرات\s+التحقق[^\n]*)\s*$/i,
  },
  {
    key: "conclusion",
    regex: /^#{1,3}\s*(?:الخلاصة\s+النهائية[^\n]*|Conclusion\s+finale[^\n]*|النتيجة\s+النهائية[^\n]*)\s*$/i,
  },
  {
    key: "steps",
    regex: /^#{1,3}\s*(?:الخطوات(?:\s+الحسابية|\s+والبرهان)?[^\n]*|Étapes(?:\s+de\s+résolution)?[^\n]*)\s*$/i,
  },
];

function matchSectionHeading(line: string): { key: SectionKey; title: string } | null {
  const trimmed = line.trim();
  for (const pattern of HEADING_PATTERNS) {
    if (pattern.regex.test(trimmed)) {
      return {
        key: pattern.key,
        title: trimmed.replace(/^#{1,3}\s*/, "").trim(),
      };
    }
  }
  return null;
}

function parseVerifySections(markdown: string): {
  intro: string;
  steps?: ParsedSection;
  verify?: ParsedSection;
  conclusion?: ParsedSection;
  pitfall?: ParsedSection;
} {
  const lines = markdown.split(/\r?\n/);
  const introLines: string[] = [];
  const sections: Partial<Record<SectionKey, ParsedSection>> = {};
  let current: ParsedSection | null = null;
  let inFence = false;

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
    }

    if (!inFence) {
      const matched = matchSectionHeading(line);
      if (matched) {
        if (current) {
          current.body = current.body.trim();
          sections[current.key] = sections[current.key]
            ? {
                key: current.key,
                title: sections[current.key]!.title,
                body: `${sections[current.key]!.body}\n\n${current.body}`.trim(),
              }
            : current;
        }
        current = {
          key: matched.key,
          title: matched.title,
          body: "",
        };
        continue;
      }
    }

    if (current) {
      current.body += `${line}\n`;
    } else {
      introLines.push(line);
    }
  }

  if (current) {
    current.body = current.body.trim();
    sections[current.key] = sections[current.key]
      ? {
          key: current.key,
          title: sections[current.key]!.title,
          body: `${sections[current.key]!.body}\n\n${current.body}`.trim(),
        }
      : current;
  }

  return {
    intro: introLines.join("\n").trim(),
    steps: sections.steps?.body ? sections.steps : undefined,
    verify: sections.verify?.body ? sections.verify : undefined,
    conclusion: sections.conclusion?.body ? sections.conclusion : undefined,
    pitfall: sections.pitfall?.body ? sections.pitfall : undefined,
  };
}

type Segment =
  | { type: "markdown"; value: string }
  | { type: "display-math"; value: string };

/**
 * Splits standalone $$...$$ blocks (outside fenced code blocks) into pure React segments
 * so each display equation gets an exact one-click LaTeX copy button without mutating DOM.
 */
function splitDisplayMathSegments(markdown: string): Segment[] {
  const segments: Segment[] = [];
  const lines = markdown.split(/\r?\n/);
  let mdBuffer: string[] = [];
  let mathBuffer: string[] = [];
  let inFence = false;
  let inDisplayMath = false;

  const flushMd = () => {
    const joined = mdBuffer.join("\n");
    if (joined.trim()) {
      segments.push({ type: "markdown", value: joined });
    }
    mdBuffer = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();

    if (!inDisplayMath && /^\s*```/.test(line)) {
      inFence = !inFence;
      mdBuffer.push(line);
      continue;
    }

    if (!inFence) {
      // Single-line display math: $$ ... $$
      const singleMatch = trimmed.match(/^\$\$(.+?)\$\$$/);
      if (!inDisplayMath && singleMatch) {
        flushMd();
        segments.push({ type: "display-math", value: singleMatch[1].trim() });
        continue;
      }

      if (trimmed === "$$") {
        if (!inDisplayMath) {
          flushMd();
          inDisplayMath = true;
          mathBuffer = [];
        } else {
          const expr = mathBuffer.join("\n").trim();
          if (expr) {
            segments.push({ type: "display-math", value: expr });
          }
          inDisplayMath = false;
          mathBuffer = [];
        }
        continue;
      }

      if (!inDisplayMath && trimmed.startsWith("$$") && !trimmed.endsWith("$$")) {
        flushMd();
        inDisplayMath = true;
        mathBuffer = [trimmed.slice(2)];
        continue;
      }

      if (inDisplayMath && trimmed.endsWith("$$") && trimmed !== "$$") {
        mathBuffer.push(trimmed.slice(0, -2));
        const expr = mathBuffer.join("\n").trim();
        if (expr) {
          segments.push({ type: "display-math", value: expr });
        }
        inDisplayMath = false;
        mathBuffer = [];
        continue;
      }
    }

    if (inDisplayMath) {
      mathBuffer.push(line);
    } else {
      mdBuffer.push(line);
    }
  }

  // Unclosed $$ falls back to normal markdown safely
  if (inDisplayMath && mathBuffer.length > 0) {
    mdBuffer.push(`$$\n${mathBuffer.join("\n")}`);
  }
  flushMd();

  return segments;
}

const markdownComponents: Components = {
  table: ({ children }) => (
    <div className="table-wrap" dir="auto">
      <table>{children}</table>
    </div>
  ),
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-accent underline decoration-accent/40 hover:decoration-accent"
    >
      {children}
    </a>
  ),
};

function DisplayMathBlock({ latex, dir }: { latex: string; dir: "rtl" | "ltr" }) {
  const [copied, setCopied] = useState(false);

  const handleCopyLatex = async () => {
    try {
      await navigator.clipboard.writeText(latex);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <div className="group relative my-3">
      <ReactMarkdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: false }]]}
      >
        {`$$\n${latex}\n$$`}
      </ReactMarkdown>
      <button
        type="button"
        onClick={handleCopyLatex}
        dir={dir}
        className="inline-flex items-center gap-1 absolute top-2 right-2 px-2 py-1 rounded-lg bg-surface/95 border border-hairline-strong text-[11px] font-bold text-ink-secondary hover:text-accent hover:border-accent/50 shadow-xs transition-all cursor-pointer opacity-90 sm:opacity-75 sm:group-hover:opacity-100 focus:opacity-100"
        title={dir === "ltr" ? "Copier l'équation en LaTeX" : "نسخ المعادلة بصيغة LaTeX"}
        aria-label={dir === "ltr" ? "Copier l'équation en LaTeX" : "نسخ المعادلة بصيغة LaTeX"}
      >
        {copied ? (
          <>
            <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
            <span className="text-emerald-700 dark:text-emerald-300">
              {dir === "ltr" ? "Copié" : "تم النسخ"}
            </span>
          </>
        ) : (
          <>
            <Copy className="w-3 h-3" />
            <span dir="ltr">LaTeX</span>
          </>
        )}
      </button>
    </div>
  );
}

function RichMarkdownChunk({
  markdown,
  dir,
  className,
}: {
  markdown: string;
  dir: "rtl" | "ltr";
  className?: string;
}) {
  const segments = splitDisplayMathSegments(markdown);

  return (
    <div className={className ?? "study-prose"} dir={dir}>
      {segments.map((seg, idx) =>
        seg.type === "display-math" ? (
          <DisplayMathBlock key={idx} latex={seg.value} dir={dir} />
        ) : (
          <ReactMarkdown
            key={idx}
            remarkPlugins={[remarkGfm, remarkMath]}
            rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: false }]]}
            components={markdownComponents}
          >
            {seg.value}
          </ReactMarkdown>
        )
      )}
    </div>
  );
}

export function MathMarkdown({ content, direction }: MathMarkdownProps) {
  const dir = direction ?? detectTextDirection(content);
  const { intro, steps, verify, conclusion, pitfall } = parseVerifySections(content);
  const hasVerifyCard = Boolean((steps && verify) || (steps && conclusion) || (verify && conclusion));

  const [cardOpen, setCardOpen] = useState(true);

  if (!hasVerifyCard) {
    return (
      <div dir={dir}>
        {intro && <RichMarkdownChunk markdown={intro} dir={dir} />}
        {steps && <RichMarkdownChunk markdown={`## ${steps.title}\n\n${steps.body}`} dir={dir} />}
        {verify && (
          <aside
            dir={dir}
            className="mt-4 rounded-2xl bg-sky-50/75 dark:bg-sky-950/28 border border-sky-200/85 dark:border-sky-800/55 px-4 py-3"
          >
            <div className="flex items-center gap-2 text-[13.5px] font-bold text-sky-900 dark:text-sky-200 mb-1.5">
              <ShieldCheck className="w-4 h-4 shrink-0 text-sky-600 dark:text-sky-400" />
              <span>{verify.title}</span>
            </div>
            <RichMarkdownChunk markdown={verify.body} dir={dir} className="study-prose !text-[0.96rem]" />
          </aside>
        )}
        {conclusion && (
          <aside
            dir={dir}
            className="mt-4 rounded-2xl bg-emerald-50/75 dark:bg-emerald-950/28 border border-emerald-200/85 dark:border-emerald-800/55 px-4 py-3"
          >
            <div className="flex items-center gap-2 text-[13.5px] font-bold text-emerald-900 dark:text-emerald-200 mb-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{conclusion.title}</span>
            </div>
            <RichMarkdownChunk markdown={conclusion.body} dir={dir} className="study-prose !text-[0.98rem]" />
          </aside>
        )}
        {pitfall && (
          <aside
            dir={dir}
            className="mt-4 rounded-2xl bg-amber-50/75 dark:bg-amber-950/28 border border-amber-200/85 dark:border-amber-800/55 px-4 py-3"
          >
            <div className="flex items-center gap-2 text-[13.5px] font-bold text-amber-800 dark:text-amber-300 mb-1">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{pitfall.title}</span>
            </div>
            <RichMarkdownChunk
              markdown={pitfall.body}
              dir={dir}
              className="study-prose !text-[0.94rem] text-amber-950/90 dark:text-amber-100/90"
            />
          </aside>
        )}
      </div>
    );
  }

  return (
    <div dir={dir}>
      {intro && <RichMarkdownChunk markdown={intro} dir={dir} />}

      {/* Collapsible Verify-Then-Answer structured card */}
      {(steps || verify) && (
        <section
          aria-label={dir === "ltr" ? "Vérification et étapes" : "بطاقة الخطوات والتحقق"}
          className="mt-4 rounded-2xl border border-hairline-strong bg-surface/90 overflow-hidden shadow-[0_4px_16px_-12px_rgba(15,23,42,0.12)] dark:shadow-none"
        >
          <button
            type="button"
            onClick={() => setCardOpen((prev) => !prev)}
            aria-expanded={cardOpen}
            className="w-full flex items-center justify-between gap-3 px-4 py-3 bg-user-bubble/65 hover:bg-user-bubble transition-colors cursor-pointer text-start"
          >
            <span className="inline-flex items-center gap-2 text-[13.5px] font-bold text-ink">
              <ShieldCheck className="w-4 h-4 text-accent shrink-0" />
              <span>
                {dir === "ltr"
                  ? "Étapes & Vérification (Verify-Then-Answer)"
                  : "الخطوات والتحقق الذاتي (Verify-Then-Answer)"}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-[12px] font-bold text-ink-secondary shrink-0">
              <span>
                {cardOpen
                  ? dir === "ltr"
                    ? "Masquer"
                    : "إخفاء"
                  : dir === "ltr"
                    ? "Afficher"
                    : "عرض"}
              </span>
              {cardOpen ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </span>
          </button>

          {cardOpen && (
            <div className="divide-y divide-hairline">
              {steps && (
                <div className="px-4 py-3.5">
                  <div className="flex items-center gap-2 text-[13px] font-bold text-ink-secondary mb-2">
                    <ListChecks className="w-4 h-4 text-accent shrink-0" />
                    <span>{steps.title}</span>
                  </div>
                  <RichMarkdownChunk
                    markdown={steps.body}
                    dir={dir}
                    className="study-prose !text-[0.98rem]"
                  />
                </div>
              )}

              {verify && (
                <div className="px-4 py-3.5 bg-sky-50/55 dark:bg-sky-950/22">
                  <div className="flex items-center gap-2 text-[13px] font-bold text-sky-900 dark:text-sky-200 mb-1.5">
                    <ShieldCheck className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                    <span>{verify.title}</span>
                  </div>
                  <RichMarkdownChunk
                    markdown={verify.body}
                    dir={dir}
                    className="study-prose !text-[0.95rem]"
                  />
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Always-visible Final Conclusion summary */}
      {conclusion && (
        <aside
          dir={dir}
          className="mt-3.5 rounded-2xl bg-emerald-50/75 dark:bg-emerald-950/28 border border-emerald-200/85 dark:border-emerald-800/55 px-4 py-3.5"
        >
          <div className="flex items-center gap-2 text-[13.5px] font-bold text-emerald-900 dark:text-emerald-200 mb-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{conclusion.title}</span>
          </div>
          <RichMarkdownChunk
            markdown={conclusion.body}
            dir={dir}
            className="study-prose !text-[1rem]"
          />
        </aside>
      )}

      {/* Calm amber exam pitfall callout */}
      {pitfall && (
        <aside
          dir={dir}
          className="mt-3.5 rounded-2xl bg-amber-50/75 dark:bg-amber-950/28 border border-amber-200/85 dark:border-amber-800/55 px-4 py-3"
        >
          <div className="flex items-center gap-2 text-[13.5px] font-bold text-amber-800 dark:text-amber-300 mb-1">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>{pitfall.title}</span>
          </div>
          <RichMarkdownChunk
            markdown={pitfall.body}
            dir={dir}
            className="study-prose !text-[0.94rem] text-amber-950/90 dark:text-amber-100/90"
          />
        </aside>
      )}
    </div>
  );
}
