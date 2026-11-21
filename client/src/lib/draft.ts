import type { Answer, AssessmentResult } from '../../../shared/contracts';

export interface SavedDraft {
    sessionId: string;
    previewId: string;
    weekStart: string;
    weekEnd: string;
    releaseVersion: string;
    answers: Answer[];
    note: string;
    result: AssessmentResult;
}

const DRAFT_KEY = 'miru-draft';

export function saveGuestDraft(draft: SavedDraft): void {
    try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
        // localStorage unavailable or full; draft is lost on redirect.
    }
}

export function restoreGuestDraft(): SavedDraft | null {
    try {
        const raw = localStorage.getItem(DRAFT_KEY);
        if (!raw) return null;
        return JSON.parse(raw) as SavedDraft;
    } catch {
        return null;
    }
}

export function clearGuestDraft(): void {
    try {
        localStorage.removeItem(DRAFT_KEY);
    } catch {
        // ignore
    }
}
