// @vitest-environment jsdom
import { createElement } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

function tDimension(
    id: string,
    label: string,
    letter: string,
    tScore: number,
    orientation?: 'high' | 'low',
) {
    return {
        id,
        label,
        percentage: null,
        letter,
        answered: 4,
        total: 4,
        rawScore: 12,
        tScore,
        standardError: 3,
        normBand: null as string | null,
        ...(orientation ? { orientation } : {}),
    };
}

function reflection(dimensions: ReturnType<typeof tDimension>[]) {
    return {
        id: 'w1',
        entryDate: '2026-11-16',
        createdAt: '',
        updatedAt: '',
        revision: 1,
        sample: false,
        sampleEdited: false,
        result: {
            code: 'SPTE',
            name: 'Test Mimu',
            description: 'Test',
            disclosure: 'Test',
            releaseId: 'miru-weekly-v1-adult',
            profileRevision: 0,
            versions: {},
            dimensions,
            categories: [],
            contextDimensions: [],
            contextCode: 'MFA',
            weeklyCode: 'SPTE-MFA',
            body: {
                variant: 'medium',
                source: 'default',
                reason: null,
                bmi: null,
                ageAtMeasurementDays: null,
                ageAtMeasurementMonths: null,
                ageAtMeasurementYears: 20,
                ageMethod: 'date-of-birth',
                referenceId: 'test',
            },
            artwork: { url: '/x.webp', width: 1, height: 1, alt: 'x' },
        },
    } as never;
}

async function renderOverview(record: unknown) {
    // One stable services object, as the real provider gives.
    const services = {
        api: { requestSuggestions: vi.fn(), sendChatTurn: vi.fn() },
    };
    vi.doMock('../../../src/app/Services', () => ({
        useServices: () => services,
        useOptionalPreferences: () => null,
    }));
    const { ReflectionOverview } =
        await import('../../../src/pages/ReflectionOverview');
    render(
        createElement(
            MemoryRouter,
            null,
            createElement(ReflectionOverview, {
                record,
                preview: true,
                signedIn: false,
                sessionId: 's1',
                busy: false,
                buildChanged: false,
                save: async () => {},
                open: () => {},
            } as never),
        ),
    );
}

function barWidth(caption: string) {
    const row = screen
        .getByTitle(caption)
        .closest('[data-stat-row]') as HTMLElement;
    const bar = row.querySelector('dt span[aria-hidden] span') as HTMLElement;
    return parseFloat(bar.style.width);
}

describe('overview statistics for T-scores', () => {
    beforeEach(() => {
        vi.resetModules();
        window.sessionStorage.clear();
    });
    afterEach(() => {
        cleanup();
        vi.doUnmock('../../../src/app/Services');
    });

    it('fills bars toward the high letter and keeps the raw T in the text', async () => {
        await renderOverview(
            reflection([
                tDimension('rest', 'Rest', 'S', 65, 'low'),
                tDimension('feelings', 'Feelings', 'P', 62, 'high'),
                tDimension('energy', 'Energy', 'E', 50, 'low'),
            ]),
        );
        const rest = 'T 65 | average is 50 | less rested than average';
        const feelings = 'T 62 | average is 50 | more positive than average';
        expect(screen.getByText('T 65')).toBeTruthy();
        expect(barWidth(rest)).toBeCloseTo(((35 - 20) / 65) * 100, 3);
        expect(barWidth(feelings)).toBeCloseTo(((62 - 20) / 65) * 100, 3);
        expect(
            screen.getByTitle('T 50 | average is 50 | about average'),
        ).toBeTruthy();
    });

    it('fills bars from the raw T when a reflection has no orientation', async () => {
        await renderOverview(reflection([tDimension('rest', 'Rest', 'S', 65)]));
        expect(barWidth('T 65 | average is 50')).toBeCloseTo(
            ((65 - 20) / 65) * 100,
            3,
        );
    });

    it('never displays clinical normBand or near-cut labels on the overview or tooltips', async () => {
        const energy = {
            ...tDimension('energy', 'Energy', 'D', 71.6, 'low'),
            normBand: 'Severe',
            nearCut: true,
        };
        await renderOverview(reflection([energy]));
        expect(screen.queryByText(/Severe/i)).toBeNull();
        expect(screen.queryByText(/Near the cut/i)).toBeNull();
        expect(document.querySelector('[data-near-cut]')).toBeNull();
        expect(document.querySelector('[title*="Severe"]')).toBeNull();
        expect(
            screen.getByTitle(
                'T 72 | average is 50 | less energized than average',
            ),
        ).toBeTruthy();
    });
});
