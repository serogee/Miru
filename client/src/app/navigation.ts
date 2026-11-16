import type { ApplicationServices } from '../integrations/contracts';

export function returnDestination(
    value: string | null,
    fallback = '/checkin',
): string {
    if (!value?.startsWith('/') || value.startsWith('//')) return fallback;
    const url = new URL(value, window.location.origin);
    if (
        url.origin !== window.location.origin ||
        ![
            '/checkin',
            '/dashboard',
            '/mimu-forms',
            '/account-settings',
            '/settings',
        ].includes(url.pathname)
    )
        return fallback;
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
        const preview = await api.submit(session.id, {
            answers: session.answers,
            note: session.note,
            expectedRevision: session.revision,
            idempotencyKey: `profile-${session.id}`,
        });
        return `/dashboard?session=${encodeURIComponent(session.id)}&preview=${encodeURIComponent(preview.previewId)}`;
    }
    url.searchParams.set('session', session.id);
    return url.pathname + url.search;
}
