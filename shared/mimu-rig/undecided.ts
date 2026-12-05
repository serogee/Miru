// Draws Mimus whose shape code has undecided letters (`?`), such as `RP??`.
// One `?` tilts the head 12°, two or more tilt it 15°. Each open letter adds
// its own cue: dot eyes (Rest), a wavy mouth (Feelings), a one-sided shrug
// (Pressure) and two legs melting into a floor puddle (Energy). Three open
// letters draw the Melting Echo and `????` draws the Drip-Finger Melt.
import { ASSETS } from './assets.ts';
import { H, W } from './engine.ts';
import type { Rgb } from './types.ts';

/** Frames in one undecided loop, played at the rig's 7 fps. */
export const UNDECIDED_FRAMES = 12;

const SHAPE_CODE = /^[RS?][PL?][CT?][ED?]$/;

/** Returns whether a code is a shape code with at least one undecided letter. */
export function isUndecidedCode(code: string | null | undefined): boolean {
    return !!code && code.includes('?') && SHAPE_CODE.test(code.toUpperCase());
}

/** Returns the base head tilt in degrees: 0, 12 for one `?`, 15 for more. */
export function undecidedTilt(code: string): number {
    const open = [...code].filter((c) => c === '?').length;
    return open === 0 ? 0 : open === 1 ? 12 : 15;
}

const CYAN: Rgb[] = ASSETS.unassigned.palette;
const WHITE: Rgb = [255, 255, 255];
const INK: Rgb = [14, 14, 22];
const IRIS: Rgb = [36, 98, 212];

type Tile = string[];

const EYE_RESTED: Tile = [
    '.####.',
    '#ww###',
    '#w####',
    '######',
    '#iiii#',
    '.####.',
];
const EYE_SLEEPY: Tile = ['......', '######', 'm#w##m', '.#ii#.', '..##..'];
const EYE_DOT: Tile = ['.##.', '#w##', '####', '.##.'];
const EYE_BLINK: Tile = ['.....', '#...#', '.###.'];
const EYE_HOLLOW_PIN: Tile = [
    '.####.',
    '######',
    '##w###',
    '######',
    '##ii##',
    '.####.',
];
const EYE_MELT_LONG: Tile = [
    '.###.',
    '#####',
    '#w###',
    '#####',
    '##i##',
    '#####',
    '.###.',
];
const EYE_MELT_STRETCH: Tile = [
    '.###.',
    '#####',
    '#w###',
    '#####',
    '##i##',
    '#####',
    '#####',
    '.###.',
];
const MOUTH_POS: Tile = ['#...#', '.###.'];
const MOUTH_LOW: Tile = ['.###.', '#...#'];
const MOUTH_TILDE_A: Tile = ['.##..#', '#..##.'];
const MOUTH_TILDE_B: Tile = ['#..##.', '.##..#'];
const BROW_TENSE_L: Tile = ['b..', '.bb'];
const BROW_TENSE_R: Tile = ['..b', 'bb.'];
const BROW_LIFT: Tile = ['.bb', 'b..'];
const DROP_TEAR: Tile = ['..0..', '.040.', '05320', '03210', '.000.'];
const DROP_TINY: Tile = ['.00.', '0530', '0320', '.00.'];
const DROP_BEAD: Tile = ['.0.', '050', '.0.'];
const SPLASH_SMALL: Tile = ['0...0', '.050.'];
const SPARKLE_A: Tile = ['..0..', '.050.', '05550', '.050.', '..0..'];
const SPARKLE_B: Tile = ['.....', '..0..', '.050.', '..0..', '.....'];

function smin(a: number, b: number, k: number) {
    if (k <= 0.001) return a < b ? a : b;
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
}
function smax(a: number, b: number, k: number) {
    return -smin(-a, -b, k);
}
function sdEllipse(
    px: number,
    py: number,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    rot = 0,
) {
    let u = px - cx,
        v = py - cy;
    if (rot) {
        const c = Math.cos(rot),
            s = Math.sin(rot);
        const uu = u * c + v * s;
        v = -u * s + v * c;
        u = uu;
    }
    const ex = u / rx,
        ey = v / ry;
    const k0 = Math.hypot(ex, ey);
    if (k0 < 1e-6) return -Math.min(rx, ry);
    const k1 = Math.hypot(ex / rx, ey / ry);
    return (k0 * (k0 - 1)) / k1;
}
function sdCapsule(
    px: number,
    py: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    r1: number,
    r2: number,
) {
    const vx = x2 - x1,
        vy = y2 - y1;
    const l2 = vx * vx + vy * vy;
    const u =
        l2 > 1e-6
            ? Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / l2))
            : 0;
    const qx = x1 + vx * u,
        qy = y1 + vy * u;
    return Math.hypot(px - qx, py - qy) - (r1 + (r2 - r1) * u);
}
function sdCurve(
    px: number,
    py: number,
    x0: number,
    y0: number,
    cx: number,
    cy: number,
    x1: number,
    y1: number,
    rAt: (t: number) => number,
    steps = 4,
) {
    let d = 999;
    let prevX = x0,
        prevY = y0,
        prevR = rAt(0);
    for (let i = 1; i <= steps; i++) {
        const t = i / steps,
            it = 1 - t;
        const nx = it * it * x0 + 2 * it * t * cx + t * t * x1;
        const ny = it * it * y0 + 2 * it * t * cy + t * t * y1;
        const nr = rAt(t);
        const seg = sdCapsule(px, py, prevX, prevY, nx, ny, prevR, nr);
        if (seg < d) d = seg;
        prevX = nx;
        prevY = ny;
        prevR = nr;
    }
    return d;
}

const LIGHT = (() => {
    const v = [-0.5, -0.6, 0.62];
    const m = Math.hypot(...v);
    return v.map((x) => x / m);
})();

interface Glint {
    shape: 'dot' | 'blob' | 'dash';
    x: number;
    y: number;
    ux?: number;
    uy?: number;
    len?: number;
}
interface Face {
    cx: number;
    cy: number;
    tiltDeg: number;
    eyeL: Tile;
    eyeR: Tile;
    browL: Tile | null;
    browR: Tile | null;
    mouth: Tile;
    spread: number;
    mouthDy: number;
    eyeRDrop?: number;
}
interface Drop {
    x: number;
    y: number;
    rows: Tile;
}
interface Crease {
    cx: number;
    cy: number;
    rx: number;
    tiltDeg: number;
}

function renderOrganic(
    evalSdf: (px: number, py: number) => number,
    pal: Rgb[],
    glints: Glint[],
    face: Face,
    drops: Drop[],
    crease: Crease | null,
    out: Uint8ClampedArray,
) {
    const n = W * H;
    const groundClipY = 91.5;
    const sdf = new Float32Array(n).fill(99);
    const inside = new Uint8Array(n);
    const col: (Rgb | null)[] = new Array(n).fill(null);

    for (let y = 5; y < 94; y++) {
        const py = y + 0.5;
        const dFloor = py - groundClipY;
        for (let x = 0; x < W; x++) {
            const d = smax(evalSdf(x + 0.5, py), dFloor, 1.1);
            const k = y * W + x;
            sdf[k] = d;
            if (d <= 0) inside[k] = 1;
        }
    }

    const boost = (c: number) => Math.min(255, Math.round(c + (255 - c) * 0.3));
    const hiBoost: Rgb = [
        boost(pal[4]![0]!),
        boost(pal[4]![1]!),
        boost(pal[4]![2]!),
    ];
    const empty = (x: number, y: number) =>
        x < 0 || x >= W || y < 0 || y >= H || !inside[y * W + x];

    for (let y = 5; y < 94; y++) {
        for (let x = 0; x < W; x++) {
            const k = y * W + x;
            if (!inside[k]) continue;
            const h = -sdf[k]!;
            const gx =
                (x < W - 1 ? sdf[k + 1]! : 99) - (x > 0 ? sdf[k - 1]! : 99);
            const gy =
                (y < H - 1 ? sdf[k + W]! : 99) - (y > 0 ? sdf[k - W]! : 99);
            const gm = Math.hypot(gx, gy) || 1;
            const edgeT = Math.min(1, Math.max(0, 1 - h / 4.6));
            const nx = (gx / gm) * edgeT,
                ny = (gy / gm) * edgeT;
            const nz = Math.sqrt(Math.max(0, 1 - edgeT * edgeT));
            const light = nx * LIGHT[0]! + ny * LIGHT[1]! + nz * LIGHT[2]!;
            if (
                light < 0.08 ||
                empty(x, y + 1) ||
                (empty(x + 1, y + 1) && empty(x, y + 2))
            )
                col[k] = pal[1]!;
            else if (light < 0.35 || empty(x + 1, y) || empty(x + 1, y + 1))
                col[k] = pal[2]!;
            else if (light > 0.63 && h > 0.45) col[k] = hiBoost;
            else col[k] = pal[3]!;
        }
    }

    const own = (x: number, y: number) =>
        x >= 0 &&
        x < W &&
        y >= 0 &&
        y < H &&
        !!inside[y * W + x] &&
        sdf[y * W + x]! < -0.2;
    for (const gl of glints) {
        const x = Math.round(gl.x - 0.5),
            y = Math.round(gl.y - 0.5);
        const pts: [number, number][] = [];
        if (gl.shape === 'dot') pts.push([x, y]);
        else if (gl.shape === 'blob') pts.push([x, y], [x + 1, y], [x, y + 1]);
        else {
            const len = gl.len ?? 3;
            for (let i = 0; i < len; i++) {
                const u = i - (len - 1) / 2;
                pts.push([
                    Math.round(gl.x - 0.5 + (gl.ux ?? 0) * u),
                    Math.round(gl.y - 0.5 + (gl.uy ?? 1) * u),
                ]);
            }
        }
        for (const [px, py] of pts) if (own(px, py)) col[py * W + px] = WHITE;
    }

    const outCol = col.slice();
    for (let y = 4; y < 95; y++) {
        for (let x = 0; x < W; x++) {
            const k = y * W + x;
            if (inside[k]) continue;
            if (
                (x > 0 && inside[k - 1]) ||
                (x < W - 1 && inside[k + 1]) ||
                (y > 0 && inside[k - W]) ||
                (y < H - 1 && inside[k + W])
            )
                outCol[k] = pal[0]!;
        }
    }

    if (crease) {
        const rad = (crease.tiltDeg * Math.PI) / 180;
        const cr = Math.cos(rad),
            sr = Math.sin(rad);
        for (let u = -crease.rx; u <= crease.rx; u += 0.6) {
            const v = 11.4 - (u * u) / (crease.rx * crease.rx * 1.45);
            const sx = Math.round(crease.cx + u * cr - v * sr);
            const sy = Math.round(crease.cy + u * sr + v * cr);
            if (sx >= 0 && sx < W && sy >= 0 && sy < H && inside[sy * W + sx])
                outCol[sy * W + sx] = pal[0]!;
        }
    }

    const rad = (face.tiltDeg * Math.PI) / 180;
    const cr = Math.cos(rad),
        sr = Math.sin(rad);
    const mid: Rgb = [0, 1, 2].map((i) =>
        Math.round((pal[0]![i]! + pal[1]![i]!) * 0.5),
    );
    const faceColors: Record<string, Rgb> = {
        '#': INK,
        w: WHITE,
        i: IRIS,
        b: pal[0]!,
        m: mid,
    };
    const stamp = (rows: Tile | null, relX: number, relY: number) => {
        if (!rows) return;
        const scx = face.cx + (relX * cr - relY * sr);
        const scy = face.cy + (relX * sr + relY * cr);
        const h = rows.length,
            w = rows[0]!.length;
        const x0 = Math.round(scx - w / 2),
            y0 = Math.round(scy - h / 2);
        for (let r = 0; r < h; r++)
            for (let c = 0; c < w; c++) {
                const ch = rows[r]![c]!;
                if (ch === '.') continue;
                const sx = x0 + c,
                    sy = y0 + r;
                if (sx >= 0 && sx < W && sy >= 0 && sy < H)
                    outCol[sy * W + sx] = faceColors[ch] ?? INK;
            }
    };
    const sp = face.spread;
    stamp(face.eyeL, -sp, -1);
    stamp(face.eyeR, sp, -1 + (face.eyeRDrop ?? 0));
    stamp(face.browL, -sp + 0.5, -5.5);
    stamp(face.browR, sp - 0.5, -5.5);
    stamp(face.mouth, 0, face.mouthDy);

    const dropColors: Record<string, Rgb> = {
        '0': CYAN[0]!,
        '1': CYAN[1]!,
        '2': CYAN[2]!,
        '3': CYAN[3]!,
        '4': CYAN[4]!,
        '5': WHITE,
    };
    for (const dr of drops) {
        const dx = Math.round(dr.x),
            dy = Math.round(dr.y);
        for (let r = 0; r < dr.rows.length; r++)
            for (let c = 0; c < dr.rows[r]!.length; c++) {
                const ch = dr.rows[r]![c]!;
                if (ch === '.') continue;
                const sx = dx + c,
                    sy = dy + r;
                if (sx >= 0 && sx < W && sy >= 0 && sy < H)
                    outCol[sy * W + sx] = dropColors[ch] ?? CYAN[0]!;
            }
    }

    out.fill(0);
    for (let k = 0; k < n; k++) {
        const c = outCol[k];
        if (!c) continue;
        out[k * 4] = c[0]!;
        out[k * 4 + 1] = c[1]!;
        out[k * 4 + 2] = c[2]!;
        out[k * 4 + 3] = 255;
    }
}

function renderMelt(
    code: string,
    fi: number,
    reduced: boolean,
    out: Uint8ClampedArray,
) {
    const [R, F, P, E] = code;
    const u = reduced ? 0 : fi / UNDECIDED_FRAMES;
    const a = u * Math.PI * 2;
    const slump = reduced ? 0.4 : 0.5 + 0.5 * Math.sin(a);
    const sway = reduced ? 0 : Math.cos(a);
    const dropR = reduced ? 78 : 73 + ((u + 0.2) % 1) * 14;
    const dropL = reduced ? 76 : 71 + ((u + 0.7) % 1) * 15;
    const dropCurl = reduced ? 28 : 24 + ((u + 0.55) % 1) * 18;
    const energized = E === 'E';
    const drained = E === 'D';
    const tense = P === 'T';
    const calm = P === 'C';
    const hyBase = drained ? 46 : energized ? 34 : 38;
    const bounce = reduced
        ? 0
        : energized
          ? Math.sin(a) * 2.5
          : slump * (calm ? 1.8 : 2.5);
    const tiltDeg = reduced ? 15 : 15 + (slump - 0.5) * 5;
    const blink = !reduced && fi === 10 && R !== 'S';
    const eyeL = blink
        ? EYE_BLINK
        : R === 'R'
          ? EYE_RESTED
          : R === 'S'
            ? EYE_SLEEPY
            : EYE_HOLLOW_PIN;
    const eyeR = blink
        ? EYE_BLINK
        : R === 'R'
          ? EYE_RESTED
          : R === 'S'
            ? EYE_SLEEPY
            : !reduced && slump > 0.55
              ? EYE_MELT_STRETCH
              : EYE_MELT_LONG;
    const eyeRDrop = R === '?' ? (reduced ? 1.6 : 1.2 + slump * 1.8) : 0.3;
    const mouth =
        F === 'P'
            ? MOUTH_POS
            : F === 'L'
              ? MOUTH_LOW
              : reduced || fi % 6 < 3
                ? MOUTH_TILDE_A
                : MOUTH_TILDE_B;
    const hy = hyBase + bounce;
    const headRot = (tiltDeg * Math.PI) / 180;
    const shLift = tense ? -3.0 : calm ? 1.5 : 0;
    const legGrow = energized ? 0.7 : 1.4;

    renderOrganic(
        (px, py) => {
            let d = sdEllipse(
                px,
                py,
                31 + sway * 0.6,
                hy,
                13.6 + slump * 0.7 + (drained ? 0.8 : 0),
                12.2 - slump * 0.5,
                headRot,
            );
            d = smin(
                d,
                sdCurve(
                    px,
                    py,
                    33,
                    hy - 11,
                    42 + sway,
                    hy - 26 + slump * 2,
                    50,
                    hy - 18 + slump * 3 + (tense ? -3 : 0),
                    (t) => 5.0 * (1 - t * 0.58) + (t > 0.72 ? 1.2 : 0),
                ),
                4.6,
            );
            d = smin(
                d,
                sdCapsule(
                    px,
                    py,
                    31.5,
                    hy + 10,
                    32,
                    68 + slump,
                    3.4,
                    5.2 + slump * 0.4,
                ),
                2.8,
            );
            d = smin(
                d,
                sdCurve(
                    px,
                    py,
                    27,
                    hy + 15 + shLift,
                    17,
                    hy + 20 + shLift + slump,
                    14,
                    71 + slump,
                    (t) => 3.2 - 1.1 * t,
                ),
                2.4,
            );
            d = smin(
                d,
                sdCurve(
                    px,
                    py,
                    14,
                    70 + slump,
                    13 + sway * 0.8,
                    79,
                    14,
                    86,
                    (t) => 1.65 - 0.65 * Math.sin(t * Math.PI),
                ),
                2.2,
            );
            d = smin(
                d,
                sdCurve(
                    px,
                    py,
                    37,
                    hy + 15 + shLift,
                    47,
                    hy + 18 + shLift + slump,
                    51,
                    68 + slump * 1.5,
                    (t) => 3.2 - 1.0 * t,
                ),
                2.4,
            );
            d = smin(
                d,
                sdCapsule(
                    px,
                    py,
                    50,
                    68 + slump,
                    51,
                    75 + slump * 4,
                    1.8,
                    1.15,
                ),
                1.8,
            );
            d = smin(
                d,
                sdCapsule(
                    px,
                    py,
                    43,
                    hy + 20 + shLift,
                    44,
                    hy + 27 + (1 - slump) * 3,
                    1.4,
                    0.9,
                ),
                1.6,
            );
            if (drained) {
                d = smin(
                    d,
                    sdCurve(
                        px,
                        py,
                        27.5,
                        70 + slump,
                        24,
                        78,
                        21,
                        86,
                        (t) => 3.5 + 1.5 * t,
                    ),
                    2.8,
                );
                d = smin(
                    d,
                    sdCurve(
                        px,
                        py,
                        36.5,
                        70 + slump,
                        40,
                        78,
                        43,
                        86,
                        (t) => 3.5 + 1.5 * t,
                    ),
                    2.8,
                );
                d = smin(
                    d,
                    sdEllipse(px, py, 32, 87, 24.5 + slump * 2.2, 4.4),
                    4.2,
                );
                d = smax(
                    d,
                    -sdEllipse(
                        px,
                        py,
                        32,
                        79.5 + slump * 0.4,
                        3.4,
                        4.0 - slump * 0.5,
                    ),
                    0.9,
                );
            } else {
                d = smin(
                    d,
                    sdCurve(
                        px,
                        py,
                        28,
                        67 + slump,
                        25,
                        76,
                        23,
                        86,
                        (t) => 3.4 + legGrow * t,
                    ),
                    2.8,
                );
                d = smin(
                    d,
                    sdCurve(
                        px,
                        py,
                        36,
                        67 + slump,
                        39,
                        76,
                        41,
                        86,
                        (t) => 3.4 + legGrow * t,
                    ),
                    2.8,
                );
                d = smin(
                    d,
                    sdEllipse(
                        px,
                        py,
                        32,
                        87,
                        (energized ? 19.0 : 22.0) + slump * 2.0,
                        4.2,
                    ),
                    4.0,
                );
                d = smax(
                    d,
                    -sdEllipse(
                        px,
                        py,
                        32,
                        77.5 + slump * 0.5,
                        energized ? 4.0 : 3.4,
                        energized ? 6.4 : 5.2 - slump * 0.8,
                    ),
                    0.9,
                );
            }
            return d;
        },
        CYAN,
        [
            { shape: 'blob', x: 24, y: hyBase - 6 + bounce },
            { shape: 'dash', x: 29.5, y: 58 + slump, ux: 0.05, uy: 1, len: 3 },
            { shape: 'blob', x: 20, y: 86 },
        ],
        {
            cx: 31 + sway * 0.6,
            cy: hyBase + 1 + bounce,
            tiltDeg,
            eyeL,
            eyeR,
            browL: tense ? BROW_TENSE_L : null,
            browR: tense ? BROW_TENSE_R : null,
            mouth,
            spread: 6.2,
            mouthDy: 5.5,
            eyeRDrop,
        },
        [
            { x: 49, y: dropR, rows: dropR > 84 ? SPLASH_SMALL : DROP_TEAR },
            ...(dropL < 83 ? [{ x: 11, y: dropL, rows: DROP_BEAD }] : []),
            ...(dropCurl < 39 ? [{ x: 48, y: dropCurl, rows: DROP_TINY }] : []),
            ...(R === 'R'
                ? [
                      {
                          x: 8,
                          y: 24 + sway * 2,
                          rows: reduced || fi % 4 < 2 ? SPARKLE_A : SPARKLE_B,
                      },
                  ]
                : []),
        ],
        null,
        out,
    );
}

function renderDoll(
    code: string,
    fi: number,
    reduced: boolean,
    out: Uint8ClampedArray,
) {
    const [R, F, P, E] = code;
    const open = [...code].filter((c) => c === '?').length;
    const u = reduced ? 0 : fi / UNDECIDED_FRAMES;
    const a = u * Math.PI * 2;
    const breath = reduced ? 0 : Math.sin(a);
    const sway = reduced ? 0 : Math.cos(a);
    const tiltDeg = undecidedTilt(code) + sway * 2.5;
    const sit = E === 'D';
    const puddle = E === '?';
    const tense = P === 'T';
    const shrug = P === '?';
    const hy = (sit ? 46 : 37) + breath * (sit ? 0.6 : 1.1);
    const blink = !reduced && fi === 10 && R !== 'S';
    const eye = blink
        ? EYE_BLINK
        : R === 'R'
          ? EYE_RESTED
          : R === 'S'
            ? EYE_SLEEPY
            : EYE_DOT;
    const mouth =
        F === 'P'
            ? MOUTH_POS
            : F === 'L'
              ? MOUTH_LOW
              : reduced || fi % 6 < 3
                ? MOUTH_TILDE_A
                : MOUTH_TILDE_B;
    const drops: Drop[] = [];
    if (open >= 1) drops.push({ x: 8, y: 24 + breath * 2.5, rows: DROP_TINY });
    if (open >= 2) drops.push({ x: 54, y: 36 - breath * 2.5, rows: DROP_BEAD });
    if (puddle && open >= 2) {
        const dy = reduced ? 74 : 68 + ((u + 0.3) % 1) * 16;
        if (dy < 84) drops.push({ x: 47, y: dy, rows: DROP_BEAD });
    }
    const headRot = (tiltDeg * Math.PI) / 180;
    const curlX = Math.sin(headRot) * 10;
    const curlY = Math.sin(headRot) * 3.5;
    const torsoBottom = sit ? 74 : 69;
    const shY = hy + 14.5 + (tense ? -2.2 : 0);
    const shL = shY + (shrug ? -2.4 - breath * 0.6 : 0);
    const shR = shY + (shrug ? 1.6 : 0);

    renderOrganic(
        (px, py) => {
            let d = sdEllipse(px, py, 32, hy, 13.6, 12.2, headRot * 0.55);
            d = smin(
                d,
                sdCurve(
                    px,
                    py,
                    34 + curlX * 0.3,
                    hy - 10,
                    43 + curlX * 0.6,
                    hy - 25 + curlY,
                    51 + curlX * 0.5,
                    hy - 17 + curlY + (tense ? -2 : 0),
                    (t) => 5.0 * (1 - t * 0.58) + (t > 0.72 ? 1.2 : 0),
                ),
                4.5,
            );
            d = smin(
                d,
                sdCapsule(px, py, 32, hy + 10, 32, torsoBottom, 3.6, 5.2),
                2.4,
            );
            if (sit) {
                d = smin(
                    d,
                    sdCurve(
                        px,
                        py,
                        27,
                        shL,
                        20,
                        shL + 10,
                        24,
                        73,
                        (t) => 2.8 - 0.3 * t,
                    ),
                    2.2,
                );
                d = smin(
                    d,
                    sdCurve(
                        px,
                        py,
                        37,
                        shR,
                        44,
                        shR + 10,
                        40,
                        73,
                        (t) => 2.8 - 0.3 * t,
                    ),
                    2.2,
                );
            } else if (tense) {
                d = smin(
                    d,
                    sdCurve(
                        px,
                        py,
                        27,
                        shL,
                        17,
                        shL + 5,
                        22,
                        shL + 12,
                        (t) => 2.9 - 0.2 * t,
                    ),
                    2.2,
                );
                d = smin(
                    d,
                    sdCurve(
                        px,
                        py,
                        37,
                        shR,
                        47,
                        shR + 5,
                        42,
                        shR + 12,
                        (t) => 2.9 - 0.2 * t,
                    ),
                    2.2,
                );
            } else if (shrug) {
                d = smin(
                    d,
                    sdCurve(
                        px,
                        py,
                        27,
                        shL,
                        17,
                        shL + 6,
                        13,
                        shL + 2 + breath * 1.5,
                        (t) => 2.9 - 0.3 * t,
                    ),
                    2.2,
                );
                d = smin(
                    d,
                    sdCurve(
                        px,
                        py,
                        37,
                        shR,
                        44,
                        shR + 9,
                        47,
                        shR + 15 + (puddle ? 4 : 0),
                        (t) => 2.8 - 0.4 * t,
                    ),
                    2.2,
                );
            } else {
                d = smin(
                    d,
                    sdCurve(
                        px,
                        py,
                        27,
                        shL,
                        19,
                        shL + 8,
                        15,
                        shL + 13 + breath * 1.2,
                        (t) => 2.9 - 0.3 * t,
                    ),
                    2.2,
                );
                d = smin(
                    d,
                    sdCurve(
                        px,
                        py,
                        37,
                        shR,
                        45,
                        shR + 8,
                        49,
                        shR + 13 - breath * 1.2,
                        (t) => 2.9 - 0.3 * t,
                    ),
                    2.2,
                );
            }
            if (puddle) {
                d = smin(
                    d,
                    sdCurve(
                        px,
                        py,
                        28,
                        67,
                        25,
                        76,
                        23,
                        86,
                        (t) => 3.2 + 1.3 * t,
                    ),
                    2.6,
                );
                d = smin(
                    d,
                    sdCurve(
                        px,
                        py,
                        36,
                        67,
                        39,
                        76,
                        41,
                        86,
                        (t) => 3.2 + 1.3 * t,
                    ),
                    2.6,
                );
                d = smin(
                    d,
                    sdEllipse(px, py, 32, 87, 21.5 + breath * 1.6, 4.2),
                    3.8,
                );
                d = smax(
                    d,
                    -sdEllipse(px, py, 32, 77.5, 3.6, 5.4 - breath * 0.3),
                    0.9,
                );
            } else if (sit) {
                d = smin(d, sdEllipse(px, py, 24.5, 76, 5.2, 5.8, -0.2), 2.4);
                d = smin(d, sdEllipse(px, py, 39.5, 76, 5.2, 5.8, 0.2), 2.4);
                d = smin(d, sdEllipse(px, py, 23.5, 86, 5.6, 3.6), 2.2);
                d = smin(d, sdEllipse(px, py, 40.5, 86, 5.6, 3.6), 2.2);
            } else {
                d = smin(
                    d,
                    sdCurve(
                        px,
                        py,
                        28.5,
                        67,
                        26,
                        76,
                        25,
                        86,
                        (t) => 3.1 - 0.2 * t,
                    ),
                    2.2,
                );
                d = smin(
                    d,
                    sdCurve(
                        px,
                        py,
                        35.5,
                        67,
                        38,
                        76,
                        39,
                        86,
                        (t) => 3.1 - 0.2 * t,
                    ),
                    2.2,
                );
                d = smin(d, sdEllipse(px, py, 23.5, 87, 5.2, 3.2), 2.0);
                d = smin(d, sdEllipse(px, py, 40.5, 87, 5.2, 3.2), 2.0);
            }
            return d;
        },
        CYAN,
        [
            { shape: 'blob', x: 25, y: hy - 6 },
            { shape: 'dash', x: 30, y: hy + 20, ux: 0, uy: 1, len: 3 },
            { shape: 'blob', x: 22, y: 86 },
        ],
        {
            cx: 32,
            cy: hy + 1,
            tiltDeg,
            eyeL: eye,
            eyeR: eye,
            browL: tense ? BROW_TENSE_L : shrug ? BROW_LIFT : null,
            browR: tense ? BROW_TENSE_R : null,
            mouth,
            spread: 6.2,
            mouthDy: 5.0,
        },
        drops,
        { cx: 32, cy: hy + 0.5, rx: 6.5, tiltDeg },
        out,
    );
}

/**
 * Draws one 64×96 RGBA frame of an undecided shape code. `reduced` draws the
 * single still frame: exact tilt, eyes open and the droplets at rest.
 */
export function renderUndecided(
    code: string,
    frame: number,
    reduced: boolean,
    out = new Uint8ClampedArray(W * H * 4),
): Uint8ClampedArray {
    const shape = code.toUpperCase();
    const fi = reduced
        ? 0
        : ((frame % UNDECIDED_FRAMES) + UNDECIDED_FRAMES) % UNDECIDED_FRAMES;
    const open = [...shape].filter((c) => c === '?').length;
    if (open >= 3) renderMelt(shape, fi, reduced, out);
    else renderDoll(shape, fi, reduced, out);
    return out;
}
