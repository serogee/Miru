import type { ApplicationServices } from '../integrations/contracts';

export function returnDestination(
    value: string | null,
    fallback = '/checkin',
): string {
    if (!value?.startsWith('/') || value.startsWith('//')) return fallback;
    const url = new URL(value, window.location.origin);
    if (url.pathname === '/checkin-test') url.pathname = '/checkin';
    if (url.pathname === '/mimu') url.pathname = '/mimu-forms';
    const allowedPath =
        [
            '/checkin',
            '/dashboard',
            '/mimu-forms',
            '/camp-pack',
            '/history',
            '/account-settings',
            '/settings',
        ].includes(url.pathname) ||
        /^\/mimu-forms\/[a-zA-Z0-9-]+$/.test(url.pathname);
    if (url.origin !== window.location.origin || !allowedPath) return fallback;
    return url.pathname + url.search + url.hash;
}

export async function resumeAfterProfile(
    api: ApplicationServices,
    target: string,
): Promise<string> {
    const url = new URL(target, window.location.origin);
    const sessionId = url.searchParams.get('session');
    if (!sessionId || !['/checkin', '/dashboard'].includes(url.pathname))
        return target;
    const original = await api.getCheckin(sessionId);
    if (original.retakeId) return target;
    const session = await api.applyProfile(original.id, original.revision);
    if (session.id === original.id) return target;
    if (url.pathname === '/dashboard' && url.searchParams.has('preview')) {
        const previous = await api.getPreview(
            original.id,
            url.searchParams.get('preview')!,
        );
        const preview = await api.submit(session.id, {
            answers: session.answers,
            note: session.note,
            expectedRevision: session.revision,
            idempotencyKey: `profile-${session.id}`,
        });
        url.searchParams.set('session', session.id);
        url.searchParams.set('preview', preview.previewId);
        if (
            previous.reflection.result.body.variant !==
            preview.reflection.result.body.variant
        )
            url.searchParams.set('buildChanged', '1');
        return url.pathname + url.search + url.hash;
    }
    url.searchParams.set('session', session.id);
    return url.pathname + url.search + url.hash;
}
