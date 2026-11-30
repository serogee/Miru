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

function stubMatchMedia() {
    Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: vi.fn().mockImplementation((query: string) => ({
            matches: false,
            media: query,
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
        })),
    });
}

describe('ProfilePage', () => {
    beforeEach(() => {
        vi.resetModules();
        stubMatchMedia();
        HTMLDialogElement.prototype.showModal = vi.fn(function (
            this: HTMLDialogElement,
        ) {
            this.setAttribute('open', '');
        });
        HTMLDialogElement.prototype.close = vi.fn(function (
            this: HTMLDialogElement,
        ) {
            this.removeAttribute('open');
        });
    });

    afterEach(() => {
        cleanup();
        vi.doUnmock('../../../src/app/Services');
    });

    it('advances expectedRevision across consecutive saves and keeps blank ft-in height null', async () => {
        const revisions: number[] = [];
        const savedHeights: Array<Profile['height']> = [];
        let currentRevision = 0;
        const getProfile = vi.fn(
            async (): Promise<ProfileResponse> => ({
                profile: { ...emptyProfile, displayName: 'Reader' },
                revision: currentRevision,
                ageYears: null,
                measurementGuidance: 'Guidance text.',
            }),
        );
        const saveProfile = vi.fn(
            async (
                profile: Profile,
                expectedRevision: number,
            ): Promise<ProfileResponse> => {
                revisions.push(expectedRevision);
                savedHeights.push(profile.height);
                currentRevision++;
                return {
                    profile,
                    revision: currentRevision,
                    ageYears: profile.dateOfBirth ? 16 : null,
                    measurementGuidance: 'Guidance text.',
                };
            },
        );
        const services = {
            api: { getProfile, saveProfile, clearData: vi.fn() },
            account: {
                signedIn: true,
                demo: true,
                mode: 'demo',
                capabilities: {
                    authProviders: ['demo'],
                    sampleSeeding: true,
                    demoImpersonation: true,
                },
                displayName: 'Reader',
                profileRevision: 0,
                preferences: {
                    weekStartsOn: 1,
                    reducedMotion: false,
                    suggestions: false,
                    autoAdvance: true,
                    bodyProportion: 'original',
                },
                setupStatus: 'completed',
                needsProfileSetup: false,
            },
            signedIn: true,
            isDemo: true,
            liveSignedIn: false,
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

        const { ProfilePage } = await import('../../../src/pages/AccountPages');
        render(
            createElement(MemoryRouter, null, createElement(ProfilePage, null)),
        );

        await waitFor(() =>
            expect(screen.getByLabelText('Height units')).toBeTruthy(),
        );
        fireEvent.click(screen.getByLabelText('Height units'));
        fireEvent.click(
            screen.getByRole('option', { name: 'Feet and inches' }),
        );
        fireEvent.change(screen.getByLabelText('Date of birth'), {
            target: { value: '2010-05-01' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));
        await waitFor(() =>
            expect(screen.getByText('Profile saved.')).toBeTruthy(),
        );
        expect(screen.getByText(/Last saved age: 16 years/)).toBeTruthy();

        fireEvent.change(screen.getByLabelText('What should we call you?'), {
            target: { value: 'Updated Reader' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));
        await waitFor(() => expect(saveProfile).toHaveBeenCalledTimes(2));

        expect(revisions).toEqual([0, 1]);
        expect(savedHeights).toEqual([null, null]);
    });

    it('resets measurement inputs and keeps guidance after clearing live data with an empty displayName', async () => {
        const getProfile = vi.fn(
            async (): Promise<ProfileResponse> => ({
                profile: {
                    ...emptyProfile,
                    displayName: '',
                    dateOfBirth: '2008-03-10',
                    height: { unit: 'cm', value: 165 },
                },
                revision: 0,
                ageYears: 18,
                measurementGuidance: 'Guidance text.',
            }),
        );
        const clearData = vi.fn(async () => ({
            signedIn: true,
            demo: false,
            mode: 'live' as const,
            capabilities: {
                authProviders: ['google' as const],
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
            },
            setupStatus: 'not-started' as const,
            needsProfileSetup: true,
        }));
        const services = {
            api: { getProfile, saveProfile: vi.fn(), clearData },
            account: null,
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

        const { ProfilePage } = await import('../../../src/pages/AccountPages');
        render(
            createElement(MemoryRouter, null, createElement(ProfilePage, null)),
        );

        await waitFor(() =>
            expect(
                (
                    screen.getByLabelText(
                        'Height in centimetres',
                    ) as HTMLInputElement
                ).value,
            ).toBe('165'),
        );

        fireEvent.click(screen.getByRole('button', { name: 'Clear my data' }));
        const dialogButtons = screen.getAllByRole('button', {
            name: 'Clear my data',
        });
        fireEvent.click(dialogButtons.at(-1)!);

        await waitFor(() =>
            expect(
                (
                    screen.getByLabelText(
                        'Height in centimetres',
                    ) as HTMLInputElement
                ).value,
            ).toBe(''),
        );
        expect(
            (screen.getByLabelText('Date of birth') as HTMLInputElement).value,
        ).toBe('');
        expect(screen.getByText(/Guidance text\./)).toBeTruthy();
    });
});
