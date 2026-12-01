// @vitest-environment jsdom
import { createElement } from 'react';
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    emptyProfile,
    type Profile,
    type ProfileResponse,
} from '../../../../shared/contracts';

describe('WelcomeOnboarding', () => {
    beforeEach(() => {
        vi.resetModules();
    });

    afterEach(() => {
        cleanup();
        vi.doUnmock('../../../src/app/Services');
    });

    it('pre-fills display name from Google metadata and steps through paired unit fields before saving', async () => {
        let savedPayload: Profile | null = null;
        const getProfile = vi.fn(
            async (): Promise<ProfileResponse> => ({
                profile: { ...emptyProfile },
                revision: 0,
                ageYears: null,
                measurementGuidance: 'Guidance text.',
            }),
        );
        const saveProfile = vi.fn(
            async (profile: Profile): Promise<ProfileResponse> => {
                savedPayload = profile;
                return {
                    profile,
                    revision: 1,
                    ageYears: 20,
                    measurementGuidance: 'Guidance text.',
                };
            },
        );
        const services = {
            api: {
                getProfile,
                saveProfile,
                skipProfileSetup: vi.fn(),
                recomputePreview: vi.fn(),
            },
            account: {
                signedIn: true,
                demo: false,
                mode: 'live',
                capabilities: {
                    authProviders: ['google'],
                    sampleSeeding: false,
                    demoImpersonation: false,
                },
                displayName: '',
                profileRevision: 0,
                preferences: {
                    weekStartsOn: 1,
                    reducedMotion: false,
                    suggestions: false,
                    autoAdvance: true,
                    bodyProportion: 'original',
                    theme: 'light',
                },
                setupStatus: 'not-started',
                needsProfileSetup: true,
            },
            authUser: {
                id: 'user-1',
                email: 'reader@example.com',
                avatarUrl: 'https://example.com/avatar.png',
                fullName: 'Google Reader',
            },
            signedIn: true,
            isDemo: false,
            liveSignedIn: true,
            authLoading: false,
            accountLoading: false,
            refreshAccount: vi.fn(async () => {}),
            setAccount: vi.fn(),
            signOut: vi.fn(async () => {}),
        };
        vi.doMock('../../../src/app/Services', async () => {
            const actual = await vi.importActual<
                typeof import('../../../src/app/Services')
            >('../../../src/app/Services');
            return {
                ...actual,
                useServices: () => services,
            };
        });

        const { WelcomeOnboarding } =
            await import('../../../src/pages/WelcomeOnboarding');
        render(
            createElement(
                MemoryRouter,
                { initialEntries: ['/welcome?returnTo=%2Fdashboard'] },
                createElement(WelcomeOnboarding, null),
            ),
        );

        await waitFor(() =>
            expect(
                (
                    screen.getByLabelText(
                        'What should we call you?',
                    ) as HTMLInputElement
                ).value,
            ).toBe('Google Reader'),
        );

        fireEvent.click(screen.getByRole('button', { name: 'Next' }));
        fireEvent.change(screen.getByLabelText('Date of birth'), {
            target: { value: '2006-04-10' },
        });

        fireEvent.click(screen.getByRole('button', { name: 'Next' }));
        fireEvent.click(screen.getByRole('radio', { name: 'Male reference' }));

        fireEvent.click(screen.getByRole('button', { name: 'Next' }));
        fireEvent.change(screen.getByLabelText('Height in centimetres'), {
            target: { value: '175' },
        });

        fireEvent.click(screen.getByRole('button', { name: 'Next' }));
        fireEvent.click(screen.getByRole('button', { name: 'Pounds (lb)' }));
        fireEvent.change(screen.getByLabelText('Weight in pounds'), {
            target: { value: '150' },
        });

        fireEvent.click(screen.getByRole('button', { name: 'Next' }));
        expect(screen.getByText('175 cm')).toBeTruthy();
        expect(screen.getByText('150 lb')).toBeTruthy();

        fireEvent.click(
            screen.getByRole('button', { name: 'Save profile and continue' }),
        );
        await waitFor(() => expect(saveProfile).toHaveBeenCalledTimes(1));
        expect(savedPayload).toMatchObject({
            displayName: 'Google Reader',
            dateOfBirth: '2006-04-10',
            referenceSex: 'male',
            height: { unit: 'cm', value: 175 },
            weight: { unit: 'lb', value: 150 },
        });
    });
});
