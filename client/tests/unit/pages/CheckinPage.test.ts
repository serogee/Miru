// @vitest-environment jsdom
import { createElement } from 'react';
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CheckinSession } from '../../../../shared/contracts';

function makeSession(overrides: Partial<CheckinSession> = {}): CheckinSession {
    return {
        id: 'session-1',
        releaseId: 'miru-weekly-v1-pediatric',
        questionnaireVersion: '1.0.0',
        entryDate: '2026-11-02',
        revision: 0,
        retakeId: null,
        categories: [
            {
                id: 'rest',
                label: 'Rest',
                description: 'Sleep and daytime rest',
                themeKey: 'rest',
            },
            {
                id: 'movement',
                label: 'Movement',
                description: 'Weekly movement context',
                themeKey: 'movement',
            },
        ],
        questions: [
            {
                id: 'w001c',
                categoryId: 'rest',
                stem: 'In the past 7 days...',
                prompt: 'I was sleepy during the daytime',
                help: null,
                allowNotSure: false,
                referenceId: 'promis-ped-sri-4a',
                citationText:
                    'PROMIS Pediatric Short Form v1.0 - Sleep-Related Impairment 4a | © 2008-2018 PROMIS Health Organization (PHO)',
                choices: [
                    { id: 'c1', label: 'Never', kind: 'frequency' },
                    { id: 'c2', label: 'Always', kind: 'frequency' },
                ],
            },
            {
                id: 'ctx1',
                categoryId: 'movement',
                stem: null,
                prompt: 'I moved my body in ways that felt good',
                help: 'Includes walking, sports, stretching, or chores.',
                allowNotSure: true,
                referenceId: null,
                citationText: null,
                choices: [
                    { id: 'm1', label: 'Never', kind: 'frequency' },
                    { id: 'm2', label: 'Often', kind: 'frequency' },
                    { id: 'ns', label: 'Not sure', kind: 'not-sure' },
                ],
            },
        ],
        answers: [],
        note: '',
        ...overrides,
    };
}

function mockServices(options: {
    signedIn?: boolean;
    startCheckin: ReturnType<typeof vi.fn>;
    getCheckin: ReturnType<typeof vi.fn>;
    saveDraft?: ReturnType<typeof vi.fn>;
    submit?: ReturnType<typeof vi.fn>;
}) {
    const preferences = {
        weekStartsOn: 1,
        reducedMotion: true,
        suggestions: false,
        autoAdvance: false,
        bodyProportion: 'original' as const,
        theme: 'light' as const,
        timeZone: null,
    };
    const saveDraft =
        options.saveDraft ??
        vi.fn(
            async (
                _id: string,
                input: {
                    answers: CheckinSession['answers'];
                    note: string;
                    expectedRevision: number;
                },
            ) => ({
                ...makeSession(),
                answers: input.answers,
                note: input.note,
                revision: input.expectedRevision + 1,
            }),
        );
    const submit = options.submit ?? vi.fn();
    const api = {
        startCheckin: options.startCheckin,
        getCheckin: options.getCheckin,
        saveDraft,
        submit,
        savePreferences: vi.fn(async (p) => p),
    };
    const account = options.signedIn
        ? {
              signedIn: true,
              demo: false,
              mode: 'live' as const,
              capabilities: {
                  authProviders: ['google' as const],
                  sampleSeeding: false,
                  demoImpersonation: false,
              },
              displayName: 'Alex',
              profileRevision: 0,
              preferences,
              setupStatus: 'skipped' as const,
              needsProfileSetup: false,
          }
        : null;
    const services = {
        api,
        isDemo: false,
        signedIn: Boolean(options.signedIn),
        account,
        setAccount: vi.fn(),
        accountError: null,
        refreshAccount: vi.fn(),
        authUser: null,
        signOut: vi.fn(),
    };
    vi.doMock('../../../src/app/Services', () => ({
        asError: (reason: unknown) =>
            reason instanceof Error ? reason : new Error(String(reason)),
        useOptionalPreferences: () => preferences,
        useServices: () => services,
    }));
    return { saveDraft, submit };
}

describe('CheckinPage', () => {
    beforeEach(() => {
        vi.resetModules();
    });
    afterEach(() => {
        cleanup();
        vi.doUnmock('../../../src/app/Services');
    });

    it('opens the age gate on requiresAgeInput, rejects under-13, and starts a session with ageYears', async () => {
        const { ApiFailure } =
            await import('../../../src/integrations/contracts');
        const session = makeSession();
        const startCheckin = vi.fn(async (input: { ageYears?: number }) => {
            if (!input.ageYears) {
                throw new ApiFailure({
                    code: 'VALIDATION',
                    message: 'Age is required',
                    retryable: false,
                    requiresAgeInput: true,
                });
            }
            return session;
        });
        const getCheckin = vi.fn(async () => session);
        mockServices({ signedIn: true, startCheckin, getCheckin });

        const { CheckinPage } = await import('../../../src/pages/CheckinPage');
        render(
            createElement(
                MemoryRouter,
                { initialEntries: ['/checkin'] },
                createElement(
                    Routes,
                    null,
                    createElement(Route, {
                        path: '/checkin',
                        element: createElement(CheckinPage),
                    }),
                ),
            ),
        );

        await screen.findByRole('heading', { name: 'Before we begin' });
        expect(
            screen
                .getByRole('link', {
                    name: /Save your date of birth in your profile/i,
                })
                .getAttribute('href'),
        ).toBe('/account-settings');

        const input = screen.getByLabelText(/How old are you/i);
        fireEvent.change(input, { target: { value: '12' } });
        fireEvent.click(screen.getByRole('button', { name: 'Start check-in' }));
        expect(
            await screen.findByText(
                'Miru check-ins are currently designed for ages 13 and up.',
            ),
        ).toBeTruthy();

        fireEvent.change(input, { target: { value: '16' } });
        fireEvent.click(screen.getByRole('button', { name: 'Start check-in' }));

        await waitFor(() => {
            expect(startCheckin).toHaveBeenCalledWith(
                expect.objectContaining({ ageYears: 16 }),
            );
        });
        expect(
            await screen.findByRole('heading', {
                name: 'I was sleepy during the daytime',
            }),
        ).toBeTruthy();
    });

    it('renders stem, conditional help/not-sure, muted citation above footer with no top border, and blocks Finish when a required question is unanswered', async () => {
        const session = makeSession();
        const startCheckin = vi.fn(async () => session);
        const getCheckin = vi.fn(async () => session);
        const { submit } = mockServices({
            signedIn: false,
            startCheckin,
            getCheckin,
        });

        const { CheckinPage } = await import('../../../src/pages/CheckinPage');
        const { container } = render(
            createElement(
                MemoryRouter,
                { initialEntries: ['/checkin?session=session-1'] },
                createElement(
                    Routes,
                    null,
                    createElement(Route, {
                        path: '/checkin',
                        element: createElement(CheckinPage),
                    }),
                ),
            ),
        );

        await screen.findByRole('heading', {
            name: 'I was sleepy during the daytime',
        });

        expect(screen.getByText('In the past 7 days...')).toBeTruthy();
        expect(
            screen.queryByRole('button', { name: /About this question/i }),
        ).toBeNull();
        expect(screen.queryByRole('button', { name: 'Not sure' })).toBeNull();

        const citation = container.querySelector('[data-question-citation]');
        expect(citation).toBeTruthy();
        expect(citation?.className).not.toContain('border-t');
        expect(citation?.nextElementSibling?.tagName).toBe('FOOTER');
        const citationLink = citation?.querySelector('a');
        expect(citationLink?.getAttribute('href')).toBe(
            '/references?release=miru-weekly-v1-pediatric#promis-ped-sri-4a',
        );
        expect(citationLink?.getAttribute('target')).toBe('_blank');

        // Advance without answering required Q1 to reach Q2
        fireEvent.click(screen.getByRole('button', { name: 'Next' }));
        await screen.findByRole('heading', {
            name: 'I moved my body in ways that felt good',
        });

        expect(screen.getByText('Think about your past 7 days.')).toBeTruthy();
        expect(
            screen.getByRole('button', { name: /About this question/i }),
        ).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Not sure' })).toBeTruthy();
        expect(container.querySelector('[data-question-citation]')).toBeNull();

        // Try to finish while required Q1 is unanswered
        fireEvent.click(screen.getByRole('button', { name: 'Finish' }));

        await screen.findByRole('heading', {
            name: 'I was sleepy during the daytime',
        });
        expect(
            screen.getByText(
                'Answer every required question before finishing.',
            ),
        ).toBeTruthy();
        expect(submit).not.toHaveBeenCalled();
    });

    it('shows a clear message when an open retake crosses midnight and returns editLocked', async () => {
        if (!HTMLDialogElement.prototype.showModal) {
            HTMLDialogElement.prototype.showModal = function () {
                this.setAttribute('open', '');
            };
        }
        if (!HTMLDialogElement.prototype.close) {
            HTMLDialogElement.prototype.close = function () {
                this.removeAttribute('open');
            };
        }
        const { ApiFailure } =
            await import('../../../src/integrations/contracts');
        const session = makeSession({ retakeId: 'past-entry-1' });
        const startCheckin = vi.fn(async () => session);
        const getCheckin = vi.fn(async () => session);
        const saveDraft = vi.fn(async () => {
            throw new ApiFailure({
                code: 'FORBIDDEN',
                message:
                    'Because it is now a new day, edits to a past entry can no longer be saved. Past entries are locked and can only be deleted.',
                retryable: false,
                editLocked: true,
            });
        });
        mockServices({
            signedIn: true,
            startCheckin,
            getCheckin,
            saveDraft,
        });

        const { CheckinPage } = await import('../../../src/pages/CheckinPage');
        render(
            createElement(
                MemoryRouter,
                { initialEntries: ['/checkin?session=session-1'] },
                createElement(
                    Routes,
                    null,
                    createElement(Route, {
                        path: '/checkin',
                        element: createElement(CheckinPage),
                    }),
                ),
            ),
        );

        await screen.findByRole('heading', {
            name: 'I was sleepy during the daytime',
        });
        fireEvent.click(screen.getByLabelText('Never'));
        fireEvent.click(screen.getByRole('button', { name: 'Next' }));

        expect(
            await screen.findByText(/Because it is now a new day/i),
        ).toBeTruthy();
        expect(
            screen.getByRole('button', { name: /Start today's check-in/i }),
        ).toBeTruthy();
        expect(
            screen.getByRole('link', { name: /Back to dashboard/i }),
        ).toBeTruthy();
    });
});
