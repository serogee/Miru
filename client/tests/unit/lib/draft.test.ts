import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    clearGuestDraft,
    restoreGuestDraft,
    saveGuestDraft,
    type SavedDraft,
} from '../../../src/lib/draft';

const draft: SavedDraft = {
    sessionId: 's1',
    previewId: 'p1',
    entryDate: '2026-11-16',
    releaseVersion: 'miru-weekly-demo-6',
    answers: [{ questionId: 'q1', choiceId: 'c1' }],
    note: 'A quiet week.',
    result: {
        status: 'complete',
        code: 'RPTE',
        name: 'Test',
        description: 'Test',
        disclosure: 'Test',
        releaseId: 'miru-weekly-demo-6',
        profileRevision: 0,
        versions: {},
        dimensions: [],
        categories: [],
        contextDimensions: [],
        contextCode: null,
        weeklyCode: null,
        body: {
            variant: 'medium',
            source: 'default',
            reason: null,
            bmi: null,
            ageAtMeasurementDays: null,
            ageAtMeasurementMonths: null,
            ageAtMeasurementYears: null,
            ageMethod: 'date-of-birth',
            referenceId: 'test',
        },
        artwork: { url: '/x.webp', width: 1, height: 1, alt: 'x' },
    },
};

describe('guest draft persistence', () => {
    let store: Map<string, string>;
    beforeEach(() => {
        store = new Map();
        vi.stubGlobal('localStorage', {
            getItem: (k: string) => store.get(k) ?? null,
            setItem: (k: string, v: string) => void store.set(k, v),
            removeItem: (k: string) => void store.delete(k),
        });
    });
    afterEach(() => vi.unstubAllGlobals());

    it('stores before redirect and restores afterwards', () => {
        saveGuestDraft(draft);
        expect(restoreGuestDraft()).toEqual(draft);
    });

    it('tolerates corrupted data and ignores legacy weekStart drafts', () => {
        store.set('miru-draft', 'not json');
        expect(restoreGuestDraft()).toBeNull();
        store.set(
            'miru-draft',
            JSON.stringify({
                sessionId: 's1',
                previewId: 'p1',
                weekStart: '2026-11-16',
                weekEnd: '2026-11-22',
            }),
        );
        expect(restoreGuestDraft()).toBeNull();
    });

    it('tolerates missing data', () => {
        expect(restoreGuestDraft()).toBeNull();
    });

    it('clears after a successful save', () => {
        saveGuestDraft(draft);
        clearGuestDraft();
        expect(restoreGuestDraft()).toBeNull();
    });

    it('does not throw when localStorage is unavailable', () => {
        vi.stubGlobal('localStorage', {
            getItem: () => {
                throw new Error('denied');
            },
            setItem: () => {
                throw new Error('denied');
            },
            removeItem: () => {
                throw new Error('denied');
            },
        });
        expect(() => saveGuestDraft(draft)).not.toThrow();
        expect(restoreGuestDraft()).toBeNull();
        expect(() => clearGuestDraft()).not.toThrow();
    });
});
