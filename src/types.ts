export type StudyAction =
  | "default"
  | "detailed_solution"
  | "correct_attempt"
  | "generate_similar"
  | "hint_only";

export type StudySubject =
  | "auto"
  | "math"
  | "physics"
  | "svt"
  | "arabic"
  | "french"
  | "history"
  | "other";

export interface ImageAttachment {
  data: string; // raw base64 without data URL prefix
  mimeType: string;
  previewUrl: string; // data URL for rendering in UI
  name: string;
  sizeBytes: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: number;
  action: StudyAction;
  subject: StudySubject;
  level?: string;
  image?: {
    previewUrl: string;
    mimeType: string;
    name: string;
  };
  thinkingSummary?: string;
  flashcardSaved?: boolean;
  fromCache?: boolean;
  isError?: boolean;
  errorCode?: string;
}

export interface Conversation {
  id: string;
  title: string;
  subject: StudySubject;
  level: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  pitfall?: string;
  subject: StudySubject;
  level?: string;
  mastered: boolean;
  createdAt: number;
  lastReviewedAt?: number;
}

export interface FailedRequestPayload {
  conversationId: string;
  userMessageId: string;
  promptText: string;
  action: StudyAction;
  subject: StudySubject;
  level: string;
  sameDifficultyNewNumbers?: boolean;
  image: {
    data: string;
    mimeType: string;
    previewUrl: string;
    name: string;
    sizeBytes: number;
  } | null;
  history: Array<{ role: "user" | "assistant"; text: string }>;
  errorMessage: string;
  errorCode: string;
}

export interface QueuedOfflineRequest {
  id: string;
  conversationId: string;
  userMessageId: string;
  promptText: string;
  action: StudyAction;
  subject: StudySubject;
  level: string;
  hasImage: boolean;
  createdAt: number;
}

export interface AuthUser {
  email: string;
  displayName?: string;
  photoURL?: string;
  provider?: "password" | "google";
}
