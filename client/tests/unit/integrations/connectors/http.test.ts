import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHttpServices } from '../../../../src/integrations/connectors/http';

describe('demo service error responses', () => {
    const fetchResponse = vi.fn<typeof fetch>();
    beforeEach(() => {
        vi.stubGlobal('fetch', fetchResponse);
        vi.stubGlobal('window', {
            setTimeout: globalThis.setTimeout,
            clearTimeout: globalThis.clearTimeout,
        });
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        fetchResponse.mockReset();
    });
    it.each([502, 503, 504])(
        'recognizes an empty or non-JSON %i gateway error',
        async (status) => {
            fetchResponse.mockResolvedValue(
                new Response(
                    status === 502 ? '' : '<html>Service unavailable</html>',
                    { status, headers: { 'Content-Type': 'text/plain' } },
                ),
            );
            await expect(
                createHttpServices('/api/v1').startCheckin({}),
            ).rejects.toMatchObject({
                detail: {
                    code: 'UNAVAILABLE',
                    message:
                        'The demo service is unavailable. Make sure it is running, then try again.',
                    retryable: true,
                },
            });
        },
    );
    it('keeps typed application errors and their recovery details', async () => {
        const detail = {
            code: 'CONFLICT',
            message: 'This week is already saved. Choose Update.',
            retryable: false,
        };
        fetchResponse.mockResolvedValue(
            Response.json({ error: detail }, { status: 409 }),
        );
        await expect(
            createHttpServices('/api/v1').startCheckin({}),
        ).rejects.toMatchObject({ detail });
    });
    it('does not treat an unrelated malformed response as a missing backend', async () => {
        fetchResponse.mockResolvedValue(
            new Response('Invalid request', { status: 400 }),
        );
        await expect(
            createHttpServices('/api/v1').startCheckin({}),
        ).rejects.toMatchObject({ detail: { code: 'UNEXPECTED' } });
    });
});
