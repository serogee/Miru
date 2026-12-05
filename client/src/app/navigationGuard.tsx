import { useContext, useEffect, useRef } from 'react';
import {
    UNSAFE_DataRouterContext,
    useBlocker,
    type Blocker,
    type Location,
} from 'react-router';
import type { Answer, CheckinSession } from '../../../shared/contracts';

export type NavigationBlockerState = {
    state: 'unblocked' | 'blocked' | 'proceeding';
    location?: Location;
    proceed?: () => void;
    reset?: () => void;
};

export const IDLE_NAVIGATION_BLOCKER: NavigationBlockerState = {
    state: 'unblocked',
};

/**
 * Returns true when leaving an unsaved check-in preview on `/dashboard` would
 * abandon the preview instead of returning to its answers or signing in to save it.
 */
export function isPreviewLeaveLoss(
    nextLocation: Pick<Location, 'pathname' | 'search'>,
    sessionId: string,
    previewId: string,
): boolean {
    const nextParams = new URLSearchParams(nextLocation.search);
    if (
        nextLocation.pathname === '/dashboard' &&
        nextParams.get('session') === sessionId &&
        nextParams.get('preview') === previewId
    ) {
        return false;
    }
    if (
        nextLocation.pathname === '/checkin' &&
        nextParams.get('session') === sessionId
    ) {
        return false;
    }
    if (
        nextLocation.pathname === '/login' ||
        nextLocation.pathname === '/welcome'
    ) {
        const returnTo = nextParams.get('returnTo');
        if (returnTo) {
            try {
                const parsed = new URL(returnTo, 'http://local');
                if (
                    parsed.pathname === '/dashboard' &&
                    parsed.searchParams.get('session') === sessionId &&
                    parsed.searchParams.get('preview') === previewId
                ) {
                    return false;
                }
            } catch {
                // Malformed returnTo cannot safely resume this preview.
            }
        }
    }
    return true;
}

/**
 * Returns true when an active check-in draft has local answers, note edits, or
 * an in-flight/debounced save that would be lost by leaving right now.
 */
export function hasUnsavedDraftChanges(
    session: CheckinSession | null,
    answers: Answer[],
    note: string,
    hasPendingWork: boolean,
): boolean {
    if (!session) return false;
    if (hasPendingWork) return true;
    if (note !== session.note) return true;
    if (answers.length !== session.answers.length) return true;
    const saved = new Map(
        session.answers.map((answer) => [answer.questionId, answer.choiceId]),
    );
    return answers.some(
        (answer) => saved.get(answer.questionId) !== answer.choiceId,
    );
}

/**
 * Returns true when leaving `/checkin?session=<id>` moves to another route or
 * different check-in session.
 */
export function isDraftLeaveLoss(
    nextLocation: Pick<Location, 'pathname' | 'search'>,
    sessionId: string,
): boolean {
    if (nextLocation.pathname !== '/checkin') return true;
    const nextParams = new URLSearchParams(nextLocation.search);
    return nextParams.get('session') !== sessionId;
}

function toBlockerState(blocker: Blocker): NavigationBlockerState {
    if (blocker.state === 'blocked') {
        return {
            state: 'blocked',
            location: blocker.location,
            proceed: blocker.proceed,
            reset: blocker.reset,
        };
    }
    if (blocker.state === 'proceeding') {
        return {
            state: 'proceeding',
            location: blocker.location,
        };
    }
    return IDLE_NAVIGATION_BLOCKER;
}

function DataRouterNavigationGuard({
    shouldBlockRef,
    onStateChange,
}: {
    shouldBlockRef: React.RefObject<(nextLocation: Location) => boolean>;
    onStateChange: (state: NavigationBlockerState) => void;
}) {
    const blocker = useBlocker(({ nextLocation }) =>
        Boolean(shouldBlockRef.current?.(nextLocation)),
    );
    useEffect(() => {
        onStateChange(toBlockerState(blocker));
    }, [blocker, onStateChange]);
    useEffect(
        () => () => onStateChange(IDLE_NAVIGATION_BLOCKER),
        [onStateChange],
    );
    return null;
}

/**
 * Guards both browser unload (`beforeunload`) and in-app React Router
 * navigations whenever leaving the current screen would lose unsaved work.
 * Safely degrades to `beforeunload`-only inside legacy `<MemoryRouter>` tests.
 */
export function NavigationGuard({
    warnBeforeUnload,
    shouldBlock,
    onStateChange,
}: {
    warnBeforeUnload: boolean;
    shouldBlock: (nextLocation: Location) => boolean;
    onStateChange: (state: NavigationBlockerState) => void;
}) {
    const dataRouter = useContext(UNSAFE_DataRouterContext);
    const shouldBlockRef = useRef(shouldBlock);
    shouldBlockRef.current = shouldBlock;

    useEffect(() => {
        if (!warnBeforeUnload) return;
        const warn = (event: BeforeUnloadEvent) => {
            event.preventDefault();
        };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [warnBeforeUnload]);

    if (!dataRouter) return null;
    return (
        <DataRouterNavigationGuard
            shouldBlockRef={shouldBlockRef}
            onStateChange={onStateChange}
        />
    );
}
