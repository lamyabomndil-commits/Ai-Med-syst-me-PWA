import type { StudyAction, StudySubject } from "./types";

export interface SubjectOption {
  id: StudySubject;
  label: string;
  shortLabel: string;
}

export const SUBJECT_OPTIONS: SubjectOption[] = [
  { id: "auto", label: "تحديد تلقائي للمادة", shortLabel: "كل المواد" },
  { id: "math", label: "الرياضيات", shortLabel: "الرياضيات" },
  { id: "physics", label: "الفيزياء والكيمياء", shortLabel: "الفيزياء والكيمياء" },
  { id: "svt", label: "علوم الحياة والأرض (SVT)", shortLabel: "SVT" },
  { id: "arabic", label: "اللغة العربية", shortLabel: "العربية" },
  { id: "french", label: "اللغة الفرنسية", shortLabel: "الفرنسية" },
  { id: "history", label: "التاريخ والجغرافيا", shortLabel: "التاريخ والجغرافيا" },
  { id: "other", label: "مادة أخرى", shortLabel: "مادة أخرى" },
];

export const SUBJECT_LABEL_MAP: Record<StudySubject, string> = SUBJECT_OPTIONS.reduce(
  (acc, item) => {
    acc[item.id] = item.label;
    return acc;
  },
  {} as Record<StudySubject, string>
);

export const SUBJECT_SHORT_MAP: Record<StudySubject, string> = SUBJECT_OPTIONS.reduce(
  (acc, item) => {
    acc[item.id] = item.shortLabel;
    return acc;
  },
  {} as Record<StudySubject, string>
);

export interface QuickActionOption {
  id: Exclude<StudyAction, "default">;
  label: string;
  helperPlaceholder: string;
}

export const QUICK_ACTIONS: QuickActionOption[] = [
  {
    id: "correct_attempt",
    label: "صحّح محاولتي",
    helperPlaceholder: "ارفع صورة حلك أو اكتبه سطراً بسطر وسأحدد رقم السطر الذي فيه الخطأ...",
  },
  {
    id: "generate_similar",
    label: "ولّد فرضاً مشابهاً",
    helperPlaceholder: "أرفق تمريناً أو حدد الدرس لتوليد فرض جديد مع سلم التنقيط...",
  },
  {
    id: "hint_only",
    label: "تلميح فقط",
    helperPlaceholder: "اطلب تلميحاً للبدء دون كشف الحل النهائي...",
  },
  {
    id: "detailed_solution",
    label: "حل تفصيلي",
    helperPlaceholder: "أضف التمرين أو ارفع صورته لحل رسمي مدقّق خطوة بخطوة...",
  },
];

export const ACTION_LABEL_MAP: Record<StudyAction, string> = {
  default: "حل ومدقّق",
  detailed_solution: "حل تفصيلي",
  correct_attempt: "تصحيح محاولة",
  generate_similar: "فرض مشابه",
  hint_only: "تلميح فقط",
};

export const LEVEL_SUGGESTIONS: string[] = [
  "الابتدائي (Primaire)",
  "الأولى إعدادي",
  "الثانية إعدادي",
  "الثالثة إعدادي",
  "Tronc Commun (جذع مشترك)",
  "1ère Bac (الأولى بكالوريا)",
  "2ème Bac (الثانية بكالوريا)",
  "CPGE / جامعي",
];

export interface AccuracyTip {
  title: string;
  description: string;
}

export const ACCURACY_TIPS: AccuracyTip[] = [
  {
    title: "التدقيق الذاتي في المواد العلمية",
    description:
      "كل جواب رياضي أو علمي يمر بمراجعة المعطيات ثم الحل والتحقق بالتعويض أو مثال عددي مع فحص الإشارات والمجالات.",
  },
  {
    title: "تصحيح المحاولة بالسطر",
    description:
      "عند استخدام «صحّح محاولتي» مع صورة واضحة لحلك، يُحدَّد رقم السطر الخاطئ ويُصلَح مباشرة دون إعادة التمرين كاملاً.",
  },
  {
    title: "التلميح وبطاقات المراجعة",
    description:
      "استعمل «تلميح فقط» لاختبار نفسك قبل رؤية الحل، واحفظ القواعد والفخاخ كبطاقات مراجعة تعمل دون إنترنت.",
  },
];

export interface StarterExample {
  id: string;
  chipLabel: string;
  subject: StudySubject;
  action: StudyAction;
  level: string;
  prompt: string;
}

export const STARTER_EXAMPLES: StarterExample[] = [
  {
    id: "trig-eq",
    chipLabel: "حل معادلة مثلثية",
    subject: "math",
    action: "detailed_solution",
    level: "Tronc Commun (جذع مشترك)",
    prompt: "Résoudre dans [0 ; 2π] l'équation trigonométrique : 2cos(x) − √3 = 0",
  },
  {
    id: "ibp-hint",
    chipLabel: "تلميح لتكامل بالتجزيء",
    subject: "math",
    action: "hint_only",
    level: "2ème Bac (الثانية بكالوريا)",
    prompt: "أعطني تلميحاً فقط لحساب التكامل بالتجزيء للعبارة ∫ x·eˣ dx دون كشف الحل النهائي.",
  },
  {
    id: "projectile",
    chipLabel: "حركة قذيفة",
    subject: "physics",
    action: "detailed_solution",
    level: "2ème Bac (الثانية بكالوريا)",
    prompt:
      "قُذف جسم بسرعة بدئية v₀ = 10 m/s وبزاوية α = 30° فوق المستوى الأفقي (g = 9,8 m/s² بدون احتكاك). احسب أقصى ارتفاع والمدى الأفقي.",
  },
  {
    id: "arabic-irab",
    chipLabel: "إعراب جملة",
    subject: "arabic",
    action: "default",
    level: "الثالثة إعدادي",
    prompt: "أعرب الجملة التالية إعراباً تاماً: «الطالبُ المجتهدُ يراجعُ دروسَهُ بانتظامٍ».",
  },
];

export const CLIENT_TIMEOUT_MS = 45_000;
