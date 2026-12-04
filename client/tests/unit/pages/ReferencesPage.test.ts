// @vitest-environment jsdom
import { createElement } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReferencesResponse } from '../../../../shared/contracts';

function mockServices(
    references: ReferencesResponse,
    theme: 'light' | 'dark' = 'light',
) {
    const preferences = {
        weekStartsOn: 1,
        reducedMotion: false,
        suggestions: false,
        autoAdvance: true,
        bodyProportion: 'original' as const,
        theme,
    };
    const api = {
        getReferences: vi.fn(async () => references),
    };
    const services = {
        api,
        isDemo: false,
        signedIn: true,
        account: {
            signedIn: true,
            demo: false,
            mode: 'live' as const,
            capabilities: {
                authProviders: ['google' as const],
                sampleSeeding: false,
                demoImpersonation: false,
            },
            displayName: 'Reader',
            profileRevision: 0,
            preferences,
            setupStatus: 'completed' as const,
            needsProfileSetup: false,
        },
        authUser: null,
        signOut: vi.fn(),
    };
    vi.doMock('../../../src/app/Services', async () => {
        const actual = await vi.importActual<
            typeof import('../../../src/app/Services')
        >('../../../src/app/Services');
        return {
            ...actual,
            useOptionalPreferences: () => preferences,
            useServices: () => services,
        };
    });
    return api;
}

const bodyReference = {
    id: 'who-2007-bmi-for-age',
    source: 'https://www.who.int/tools/growth-reference-data-for-5to19-years/indicators/bmi-for-age',
    version: 'WHO 2007 BMI-for-age (5-19 years)',
    supportedAgeYears: [13, 17] as [number, number],
};

describe('ReferencesPage', () => {
    beforeEach(() => {
        vi.resetModules();
    });
    afterEach(() => {
        cleanup();
        vi.doUnmock('../../../src/app/Services');
    });

    it('renders empty-safe single release with placeholder notice in light theme', async () => {
        mockServices({
            mode: 'single',
            groups: [
                {
                    releaseId: 'miru-weekly-demo-8',
                    label: 'Miru Weekly Demo 8',
                    ageRange: null,
                    placeholder: true,
                    notice: 'Placeholder preview questions while instrument permissions are pending.',
                    disclosure: 'Demo reflection disclosure.',
                    scoringNotes: ['Weighted mean preview scoring.'],
                    entries: [],
                },
            ],
            bodyReference,
        });

        const { ReferencesPage } =
            await import('../../../src/pages/ReferencesPage');
        render(
            createElement(
                MemoryRouter,
                { initialEntries: ['/references'] },
                createElement(ReferencesPage),
            ),
        );

        await screen.findByText('Miru Weekly Demo 8');
        const main = screen.getByRole('main');
        expect(main.getAttribute('data-references-theme')).toBe('light');
        expect(main.textContent).not.toMatch(/[\u2014\u2013\u00B7]/);
        expect(
            screen.getByText(
                'Placeholder preview questions while instrument permissions are pending.',
            ),
        ).toBeTruthy();
        expect(
            screen.getByText(
                'No separate instrument citations are listed for this release yet.',
            ),
        ).toBeTruthy();
        expect(screen.getAllByText(/T 55 \/ T 45/).length).toBeGreaterThan(0);
        expect(
            screen.getByText(/Teen \(13-17\) vs\. Adult \(18\+\) constructs/),
        ).toBeTruthy();

        const officialGroup = main.querySelector(
            '[data-boundary-group="official-promis"]',
        );
        const miruGroup = main.querySelector(
            '[data-boundary-group="miru-choices"]',
        );
        expect(officialGroup?.textContent).toContain('Published standard');
        expect(officialGroup?.textContent).toContain('54 / 59 / 65');
        expect(officialGroup?.textContent).toContain('30 / 40 / 60 / 70');
        expect(miruGroup?.textContent).toContain('Miru choice');
        expect(miruGroup?.textContent).toContain(
            'T 55 / T 45 Mimu letter split (0.5 SD) on rounded T-scores',
        );
        expect(miruGroup?.textContent).toContain('Math.round(T)');
        expect(miruGroup?.textContent).toContain(
            '"Near the cut" 1-SE cue in Result Details',
        );
        expect(miruGroup?.textContent).toContain(
            'Daily check-ins with 7-day recall and dotted > 7-day trend gaps',
        );
        expect(miruGroup?.textContent).toContain('4-point likely-shift cutoff');
        expect(miruGroup?.textContent).toContain('7-day comparison rule');
        expect(miruGroup?.textContent).toContain('Why:');

        const permissionNote = main.querySelector('[data-permission-note]');
        expect(permissionNote?.textContent).toContain(
            'non-commercial use, including academic demonstration',
        );
        expect(permissionNote?.textContent).toContain('4 Dec 2026');
        expect(permissionNote?.textContent).toContain('HEAP');

        for (const [label, href] of [
            [
                'HealthMeasures Measure Library',
                'https://healthmeasures.net/select-measures/measure-library/',
            ],
            [
                'Manual Scoring Resources',
                'https://healthmeasures.net/implement/scoring/manual-scoring-resources/',
            ],
            [
                'Score Cut Points',
                'https://healthmeasures.net/interpret-scores/score-cut-points/',
            ],
            [
                'Meaningful Change',
                'https://healthmeasures.net/interpret-scores/meaningful-change/',
            ],
            [
                'T-Score Maps',
                'https://healthmeasures.net/interpret-scores/t-score-maps/',
            ],
        ] as const) {
            const link = screen.getByRole('link', {
                name: new RegExp(label),
            });
            expect(link.getAttribute('href')).toBe(href);
        }
    });

    it('renders paired pediatric and adult reference groups with entry anchors in dark theme', async () => {
        mockServices(
            {
                mode: 'pair',
                groups: [
                    {
                        releaseId: 'miru-weekly-v1-pediatric',
                        label: 'Pediatric Weekly Check-in',
                        ageRange: '13-17',
                        placeholder: false,
                        notice: null,
                        disclosure: 'Pediatric reflection disclosure.',
                        scoringNotes: ['T-score lookup from official manuals.'],
                        entries: [
                            {
                                id: 'promis-ped-sri-4a',
                                domain: 'Rest',
                                title: 'PROMIS Pediatric Short Form v1.0 - Sleep-Related Impairment 4a',
                                version: 'v1.0',
                                ageRange: '13-17',
                                recallWindow: 'Past 7 days',
                                copyright:
                                    '© 2008-2018 PROMIS Health Organization (PHO)',
                                tableSource:
                                    'PROMIS-Sleep-Scoring-Manual 2023-12-05 p.13',
                                url: 'https://www.healthmeasures.net',
                            },
                        ],
                    },
                    {
                        releaseId: 'miru-weekly-v1-adult',
                        label: 'Adult Weekly Check-in',
                        ageRange: '18+',
                        placeholder: false,
                        notice: null,
                        disclosure: 'Adult reflection disclosure.',
                        scoringNotes: ['T-score lookup from official manuals.'],
                        entries: [
                            {
                                id: 'promis-adult-dep-4a',
                                domain: 'Feelings',
                                title: 'PROMIS Short Form v1.0 - Emotional Distress-Depression 4a',
                                version: 'v1.0',
                                ageRange: '18+',
                                recallWindow: 'Past 7 days',
                                copyright:
                                    '© 2008-2022 PROMIS Health Organization (PHO)',
                                tableSource:
                                    'PROMIS-Depression-Scoring-Manual 2023-12-05 p.5',
                            },
                        ],
                    },
                ],
                bodyReference,
            },
            'dark',
        );

        const { ReferencesPage } =
            await import('../../../src/pages/ReferencesPage');
        const { container } = render(
            createElement(
                MemoryRouter,
                { initialEntries: ['/references#promis-ped-sri-4a'] },
                createElement(ReferencesPage),
            ),
        );

        await screen.findByText('Pediatric Weekly Check-in');
        expect(screen.getByText('Adult Weekly Check-in')).toBeTruthy();
        expect(
            screen.getByRole('main').getAttribute('data-references-theme'),
        ).toBe('dark');
        expect(screen.getByText('Age-matched pair')).toBeTruthy();
        expect(container.querySelector('#promis-ped-sri-4a')).toBeTruthy();
        expect(container.querySelector('#promis-adult-dep-4a')).toBeTruthy();
    });

    it('loads the release named in the URL and links back to the current references', async () => {
        const api = mockServices({
            mode: 'single',
            groups: [
                {
                    releaseId: 'miru-weekly-v1-adult',
                    label: 'Selected weekly questionnaire',
                    ageRange: '18+',
                    placeholder: false,
                    notice: null,
                    disclosure: 'Adult disclosure.',
                    scoringNotes: [],
                    entries: [],
                },
            ],
            bodyReference,
        });

        const { ReferencesPage } =
            await import('../../../src/pages/ReferencesPage');
        const { container } = render(
            createElement(
                MemoryRouter,
                {
                    initialEntries: [
                        '/references?release=miru-weekly-v1-adult#promis-adult-dep-4a',
                    ],
                },
                createElement(ReferencesPage),
            ),
        );

        await screen.findByText('Selected weekly questionnaire');
        expect(api.getReferences).toHaveBeenCalledWith(
            expect.anything(),
            'miru-weekly-v1-adult',
        );
        const notice = container.querySelector('[data-selected-release]');
        expect(notice?.textContent).toContain('miru-weekly-v1-adult');
        expect(
            screen
                .getByRole('link', { name: 'See the current references' })
                .getAttribute('href'),
        ).toBe('/references');
        expect(screen.getByText('Selected Setup')).toBeTruthy();
    });
});
