import type { StudyAction, StudySubject } from "../types";

const CACHE_KEY = "ai_med_systeme_response_cache_v1";
const MAX_CACHE_ENTRIES = 40;
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface CachedStudyResponse {
  key: string;
  answer: string;
  thinkingSummary?: string;
  createdAt: number;
}

function normalizePrompt(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

export function buildCacheKey(params: {
  promptText: string;
  action: StudyAction;
  subject: StudySubject;
  level: string;
  sameDifficultyNewNumbers?: boolean;
}): string {
  return [
    params.action,
    params.subject,
    normalizePrompt(params.level),
    params.sameDifficultyNewNumbers ? "same-diff" : "std",
    normalizePrompt(params.promptText),
  ].join("||");
}

function readCacheMap(): CachedStudyResponse[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed.filter(
      (item): item is CachedStudyResponse =>
        Boolean(item) &&
        typeof (item as CachedStudyResponse).key === "string" &&
        typeof (item as CachedStudyResponse).answer === "string" &&
        typeof (item as CachedStudyResponse).createdAt === "number" &&
        now - (item as CachedStudyResponse).createdAt < CACHE_TTL_MS
    );
  } catch {
    return [];
  }
}

function writeCacheMap(entries: CachedStudyResponse[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(entries.slice(0, MAX_CACHE_ENTRIES)));
  } catch {
    // Ignore storage quota limits silently
  }
}

export function getCachedStudyResponse(key: string): CachedStudyResponse | null {
  const entries = readCacheMap();
  return entries.find((item) => item.key === key) ?? null;
}

export function setCachedStudyResponse(entry: {
  key: string;
  answer: string;
  thinkingSummary?: string;
}): void {
  if (!entry.answer.trim()) return;
  const entries = readCacheMap().filter((item) => item.key !== entry.key);
  entries.unshift({
    key: entry.key,
    answer: entry.answer,
    thinkingSummary: entry.thinkingSummary,
    createdAt: Date.now(),
  });
  writeCacheMap(entries);
}
