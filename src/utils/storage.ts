import type {
  Conversation,
  Flashcard,
  QueuedOfflineRequest,
  StudySubject,
} from "../types";

const CONVERSATIONS_KEY = "ai_med_systeme_conversations_v1";
const FLASHCARDS_KEY = "ai_med_systeme_flashcards_v1";
const QUEUE_KEY = "ai_med_systeme_offline_queue_v1";
const PREFS_KEY = "ai_med_systeme_prefs_v1";
const MAX_CONVERSATIONS = 40;
const MAX_FLASHCARDS = 120;

export function loadOfflineQueue(): QueuedOfflineRequest[] {
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is QueuedOfflineRequest =>
        Boolean(item) &&
        typeof item.id === "string" &&
        typeof item.conversationId === "string"
    );
  } catch {
    return [];
  }
}

export function saveOfflineQueue(queue: QueuedOfflineRequest[]): void {
  try {
    window.localStorage.setItem(QUEUE_KEY, JSON.stringify(queue.slice(0, 30)));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export interface StudyPrefs {
  subject: StudySubject;
  level: string;
}

export function loadStudyPrefs(): StudyPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return { subject: "auto", level: "" };
    const parsed = JSON.parse(raw) as Partial<StudyPrefs>;
    return {
      subject: typeof parsed.subject === "string" ? (parsed.subject as StudySubject) : "auto",
      level: typeof parsed.level === "string" ? parsed.level : "",
    };
  } catch {
    return { subject: "auto", level: "" };
  }
}

export function saveStudyPrefs(prefs: StudyPrefs): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadConversations(): Conversation[] {
  try {
    const raw = window.localStorage.getItem(CONVERSATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is Conversation =>
        Boolean(item) &&
        typeof item.id === "string" &&
        typeof item.title === "string" &&
        Array.isArray(item.messages)
    );
  } catch {
    return [];
  }
}

export function saveConversations(conversations: Conversation[]): void {
  const trimmed = conversations.slice(0, MAX_CONVERSATIONS);
  try {
    window.localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(trimmed));
  } catch {
    try {
      const textOnly = trimmed.map((conv) => ({
        ...conv,
        messages: conv.messages.map((msg) =>
          msg.image
            ? {
                ...msg,
                image: {
                  ...msg.image,
                  previewUrl: "",
                },
              }
            : msg
        ),
      }));
      window.localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(textOnly));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }
}

export function loadFlashcards(): Flashcard[] {
  try {
    const raw = window.localStorage.getItem(FLASHCARDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is Flashcard =>
        Boolean(item) &&
        typeof item.id === "string" &&
        typeof item.front === "string" &&
        typeof item.back === "string"
    );
  } catch {
    return [];
  }
}

export function saveFlashcards(cards: Flashcard[]): void {
  try {
    window.localStorage.setItem(
      FLASHCARDS_KEY,
      JSON.stringify(cards.slice(0, MAX_FLASHCARDS))
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function deriveConversationTitle(text: string, hasImage: boolean): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) {
    return hasImage ? "تمرين من صورة مرفوعة" : "محادثة دراسية جديدة";
  }
  return cleaned.length > 48 ? `${cleaned.slice(0, 48).trim()}…` : cleaned;
}

export function groupConversationsByDate(
  conversations: Conversation[]
): Array<{ label: string; items: Conversation[] }> {
  const sorted = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;

  const today: Conversation[] = [];
  const yesterday: Conversation[] = [];
  const earlier: Conversation[] = [];

  for (const conv of sorted) {
    if (conv.updatedAt >= startOfToday) {
      today.push(conv);
    } else if (conv.updatedAt >= startOfYesterday) {
      yesterday.push(conv);
    } else {
      earlier.push(conv);
    }
  }

  const groups: Array<{ label: string; items: Conversation[] }> = [];
  if (today.length) groups.push({ label: "اليوم", items: today });
  if (yesterday.length) groups.push({ label: "أمس", items: yesterday });
  if (earlier.length) groups.push({ label: "سابقة", items: earlier });
  return groups;
}
