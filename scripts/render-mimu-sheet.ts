// Renders a contact sheet of every Mimu still for visual review.
// Usage: npm run mimu:sheet [-- --proportions]
// Writes .local/mimu-sheet/mimu-sheet.png and never touches tracked files.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';
import {
    BODY_PROPORTIONS,
    FORMS,
    H,
    W,
    groundFor,
    renderMimu,
    type BodyProportion,
    type BuildVariant,
    type FormKey,
} from '../shared/mimu-rig/index.ts';

const SCALE = 4;
const GAP = 4;
const BUILDS: BuildVariant[] = ['slender', 'medium', 'fuller'];
const proportions: BodyProportion[] = process.argv.includes('--proportions')
    ? BODY_PROPORTIONS
    : ['original'];
const keys = Object.keys(FORMS) as FormKey[];
const columns = BUILDS.length * proportions.length;
const cellW = W * SCALE + GAP;
const cellH = H * SCALE + GAP;
const sheetW = columns * cellW + GAP;
const sheetH = keys.length * cellH + GAP;
const sheet = new Uint8Array(sheetW * sheetH * 4);

function fill(x: number, y: number, rgba: number[]) {
    const i = (y * sheetW + x) * 4;
    sheet.set(rgba, i);
}
for (let y = 0; y < sheetH; y++)
    for (let x = 0; x < sheetW; x++) fill(x, y, [236, 240, 230, 255]);

keys.forEach((key, row) => {
    const code = key === 'unassigned' ? null : FORMS[key].code;
    const groundRow = Math.floor(groundFor(key));
    proportions.forEach((proportion, p) =>
        BUILDS.forEach((build, b) => {
            const pixels = renderMimu({ code, build, proportion });
            const ox = GAP + (p * BUILDS.length + b) * cellW;
            const oy = GAP + row * cellH;
            for (let y = 0; y < H; y++)
                for (let x = 0; x < W; x++) {
                    const i = (y * W + x) * 4;
                    const a = pixels[i + 3] / 255;
                    const bg =
                        y === groundRow ? [200, 90, 80] : [250, 250, 246];
                    const rgba = [0, 1, 2].map((c) =>
                        Math.round(pixels[i + c] * a + bg[c] * (1 - a)),
                    );
                    for (let sy = 0; sy < SCALE; sy++)
                        for (let sx = 0; sx < SCALE; sx++)
                            fill(ox + x * SCALE + sx, oy + y * SCALE + sy, [
                                ...rgba,
                                255,
                            ]);
                }
        }),
    );
});

const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
});
function crc32(bytes: Uint8Array) {
    let c = 0xffffffff;
    for (const byte of bytes) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array) {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 'ascii');
    out.set(data, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
}
const header = Buffer.alloc(13);
header.writeUInt32BE(sheetW, 0);
header.writeUInt32BE(sheetH, 4);
header.set([8, 6, 0, 0, 0], 8);
const raw = Buffer.alloc((sheetW * 4 + 1) * sheetH);
for (let y = 0; y < sheetH; y++)
    raw.set(
        sheet.subarray(y * sheetW * 4, (y + 1) * sheetW * 4),
        y * (sheetW * 4 + 1) + 1,
    );
const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', new Uint8Array()),
]);

const outDir = resolve(import.meta.dirname, '../.local/mimu-sheet');
mkdirSync(outDir, { recursive: true });
const file = resolve(outDir, 'mimu-sheet.png');
writeFileSync(file, png);
console.log(
    `Wrote ${keys.length} forms × ${columns} stills (${proportions.join(', ')}) to ${file}`,
);
