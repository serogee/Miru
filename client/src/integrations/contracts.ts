import type {
    Account,
    AiTarget,
    ApiError,
    AnswersResponse,
    BadgesResponse,
    CheckinSession,
    DraftInput,
    HistoryPage,
    MimuForm,
    Outfit,
    Preferences,
    Preview,
    Profile,
    ProfileResponse,
    RecapOpenResponse,
    ReferencesResponse,
    Reflection,
    SampleReplacement,
    Wallet,
} from '../../../shared/contracts';
import type {
    PulseDimensionId,
    PulseDriftResponse,
    PulseDriftScope,
    PulseDriftWindow,
    PulseLeanFilters,
    PulseOverviewResponse,
    PulseReleaseKind,
    PulseResponse,
    PulseWaveWindow,
} from '../../../shared/pulse';

export type Suggestions = {
    intro: string;
    suggestions: string[];
};

export type SuggestionResult =
    | ({ status: 'ok' } & Suggestions)
    | ({
          status: 'fallback';
          reason: 'unavailable' | 'blocked' | 'error';
      } & Suggestions)
    | { status: 'error'; message: string };

export type ReadyResult = Exclude<SuggestionResult, { status: 'error' }>;

export type ChatTurn = {
    role: 'assistant' | 'user';
    text: string;
    tone?: 'crisis' | 'support';
};

export type ChatReply =
    | { status: 'ok'; text: string }
    | {
          status: 'fallback';
          reason: 'crisis' | 'support' | 'blocked' | 'unavailable' | 'error';
          text: string;
      }
    | { status: 'error'; message: string };

export const REPORTED_MESSAGE = 'Thanks for letting us know.';

export class ApiFailure extends Error {
    readonly detail: ApiError;
    constructor(detail: ApiError) {
        super(detail.message);
        this.detail = detail;
    }
}
export interface ApplicationServices {
    getAccount(signal?: AbortSignal): Promise<Account>;
    signIn(mode: 'first' | 'returning'): Promise<Account>;
    signOut(): Promise<Account>;
    getProfile(signal?: AbortSignal): Promise<ProfileResponse>;
    saveProfile(
        profile: Profile,
        expectedRevision: number,
    ): Promise<ProfileResponse>;
    skipProfileSetup(expectedRevision: number): Promise<Account>;
    applyProfile(id: string, expectedRevision: number): Promise<CheckinSession>;
    savePreferences(value: Preferences): Promise<Preferences>;
    getReferences(
        signal?: AbortSignal,
        releaseId?: string,
    ): Promise<ReferencesResponse>;
    startCheckin(input: {
        entryDate?: string;
        retakeId?: string;
        ageYears?: number;
    }): Promise<CheckinSession>;
    getCheckin(id: string, signal?: AbortSignal): Promise<CheckinSession>;
    saveDraft(id: string, input: DraftInput): Promise<CheckinSession>;
    submit(
        id: string,
        input: DraftInput & { idempotencyKey: string },
    ): Promise<Preview>;
    getPreview(
        id: string,
        previewId: string,
        signal?: AbortSignal,
    ): Promise<Preview>;
    getPreviewAnswers(
        id: string,
        previewId: string,
        signal?: AbortSignal,
    ): Promise<AnswersResponse>;
    save(
        id: string,
        previewId: string,
        idempotencyKey: string,
        options?:
            | SampleReplacement
            | {
                  replaceSample?: SampleReplacement;
                  rolloverAction?: 'save-for-today' | 'update-today';
                  expectedTargetRevision?: number;
              },
    ): Promise<Reflection>;
    listHistory(
        input?: {
            cursor?: string;
            limit?: number;
        },
        signal?: AbortSignal,
    ): Promise<HistoryPage>;
    getReflection(id: string, signal?: AbortSignal): Promise<Reflection>;
    getAnswers(id: string, signal?: AbortSignal): Promise<AnswersResponse>;
    getForms(signal?: AbortSignal): Promise<MimuForm[]>;
    getForm(code: string, signal?: AbortSignal): Promise<MimuForm>;
    removeReflection(id: string, expectedRevision: number): Promise<void>;
    exportAccount(): Promise<Blob>;
    clearData(): Promise<Account>;
    /** Reads Dew, unlocked items and the default outfit for a signed-in account. */
    getWallet(signal?: AbortSignal): Promise<Wallet>;
    /** Reads earned badges, filling in any that past check-ins qualify for. */
    getBadges(signal?: AbortSignal): Promise<BadgesResponse>;
    /** Spends Dew on a Camp Pack item. Owned items cost nothing. */
    unlockItem(itemId: string): Promise<Wallet>;
    /** Sets the outfit each new day starts from. Null is Classic Mimu. */
    setDefaultOutfit(outfit: Outfit | null): Promise<Wallet>;
    /** Sets today's saved check-in outfit without changing the default outfit. */
    setTodayOutfit(outfit: Outfit | null): Promise<Reflection>;
    /** Lists every distinct resolved 4-letter form code the user has met. */
    getMetForms(signal?: AbortSignal): Promise<string[]>;
    /** Opens a finished week's recap, which awards its Dew once. */
    openRecap(weekStart: string): Promise<RecapOpenResponse>;
    exportReflection(
        id: string,
        input: { answers: boolean; result: boolean; format: 'json' | 'text' },
    ): Promise<Blob>;
    exportPreview(
        id: string,
        previewId: string,
        input: { answers: boolean; result: boolean; format: 'json' | 'text' },
    ): Promise<Blob>;
    requestSuggestions(
        target: AiTarget,
        signal?: AbortSignal,
    ): Promise<SuggestionResult>;
    sendChatTurn(
        target: AiTarget,
        transcript: ChatTurn[],
        onDelta: (text: string) => void,
        signal?: AbortSignal,
    ): Promise<ChatReply>;
    getPulse(
        input?: {
            window?: PulseWaveWindow;
            release?: PulseReleaseKind;
        },
        signal?: AbortSignal,
    ): Promise<PulseResponse>;
    getPulseDrift(
        input?: {
            scope?: PulseDriftScope;
            window?: PulseDriftWindow;
            dims?: readonly PulseDimensionId[];
            leans?: Partial<PulseLeanFilters>;
        },
        signal?: AbortSignal,
    ): Promise<PulseDriftResponse>;
    getPulseOverview(
        input?: {
            window?: '7d' | '30d';
        },
        signal?: AbortSignal,
    ): Promise<PulseOverviewResponse>;
}
