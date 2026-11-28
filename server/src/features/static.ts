import type { FastifyReply, FastifyRequest } from 'fastify';
import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const MIME_TYPES: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2',
    '.woff': 'font/woff',
    '.txt': 'text/plain; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
};

export type StaticSpaHandler = (
    request: FastifyRequest,
    reply: FastifyReply,
) => Promise<boolean>;

/**
 * Create a static-file + SPA fallback handler for a built Vite `client/dist`
 * directory. Returns `null` when no built `index.html` exists (for example in
 * Vite dev mode or isolated server tests), leaving API 404 handling unchanged.
 */
export function createClientStaticHandler(
    clientDistDir?: string,
): StaticSpaHandler | null {
    if (!clientDistDir) return null;
    const distRoot = resolve(clientDistDir);
    const indexPath = resolve(distRoot, 'index.html');
    if (!existsSync(indexPath)) return null;

    return async (request, reply) => {
        if (request.method !== 'GET' && request.method !== 'HEAD') return false;
        const rawPath = request.url.split('?')[0] || '/';
        // Retired sprite URLs under /media/ get a 404, not the app shell.
        if (rawPath.startsWith('/api/') || rawPath.startsWith('/media/')) {
            return false;
        }

        let decoded: string;
        try {
            decoded = decodeURIComponent(rawPath);
        } catch {
            return false;
        }
        if (decoded.includes('\0')) return false;

        const relativePath = decoded.replace(/^\/+/, '');
        const candidate = relativePath
            ? resolve(distRoot, relativePath)
            : indexPath;

        if (candidate !== distRoot && !candidate.startsWith(distRoot + sep)) {
            return false;
        }

        try {
            const info = await stat(candidate);
            if (info.isFile()) {
                const ext = extname(candidate).toLowerCase();
                const contentType =
                    MIME_TYPES[ext] || 'application/octet-stream';
                const cacheControl = rawPath.startsWith('/assets/')
                    ? 'public, max-age=31536000, immutable'
                    : ext === '.html'
                      ? 'no-cache'
                      : 'public, max-age=3600';
                reply
                    .code(200)
                    .header('Cache-Control', cacheControl)
                    .type(contentType);
                if (request.method === 'HEAD') {
                    reply.send();
                } else {
                    reply.send(await readFile(candidate));
                }
                return true;
            }
        } catch {
            // File does not exist; fall through to asset 404 or SPA index.html.
        }

        // Missing files under /assets/ or explicit file extensions should 404
        // rather than returning HTML.
        if (rawPath.startsWith('/assets/') || extname(relativePath) !== '') {
            return false;
        }

        reply
            .code(200)
            .header('Cache-Control', 'no-cache')
            .type('text/html; charset=utf-8');
        if (request.method === 'HEAD') {
            reply.send();
        } else {
            reply.send(await readFile(indexPath));
        }
        return true;
    };
}
