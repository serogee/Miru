// Worn Camp Pack items: 14 items in the head, face, neck and hand slots,
// drawn as SDF layers on the rig. Names and prices live in shared/cosmetics.ts.

import { cosmeticShades } from './engine.ts';
import type { Point, Rgb, Rig } from './types.ts';

export type CosmeticSlot = 'head' | 'face' | 'neck' | 'hand';

export interface CosmeticAnchor extends Point {
    /** Half eye-spacing for the `face` anchor (defaults to 8 * headScale). */
    dx?: number;
}

export interface CosmeticContext {
    /** Build factor (slender 0.84, medium 1.0, fuller 1.26). */
    bf?: number;
    /** Effective torso height multiplier. */
    torsoH?: number;
    /** True on floating / unassigned slime rigs without a bipedal torso. */
    isFloating?: boolean;
    /** Ground row in 64x96 space (defaults to 90.5). */
    ground?: number;
    /** Optional traced head width in pixels for adaptive hood framing. */
    headWidth?: number;
}

export interface CosmeticLayer {
    kind: 'sdf';
    g: string;
    skin: false;
    pal: Rgb[];
    blend: number;
    prims: Record<string, any>[];
    rank: number;
    /** Set on hand items, which the rig lifts above the ground when sitting. */
    groundClamp?: boolean;
    glow?: boolean;
    glints?: Record<string, any>[];
}

export interface CosmeticItem {
    id: string;
    slot: CosmeticSlot;
    name: string;
    /** Visual center offset in anchor-local coordinates for 32x32 shop icon cropping. */
    iconOffset: { x: number; y: number; scale: number; dx?: number };
    layers(
        anchor: CosmeticAnchor,
        headScale?: number,
        tilt?: number,
        ctx?: CosmeticContext,
    ): CosmeticLayer[];
}

export type CosmeticSelection = Partial<Record<CosmeticSlot, string | null>>;

/** Rotate a local offset (dx, dy) around an anchor using engine.ts tilt convention (radians). */
function rotPt(
    ax: number,
    ay: number,
    dx: number,
    dy: number,
    s: number,
    tilt: number,
): [number, number] {
    if (!tilt) return [ax + dx * s, ay + dy * s];
    const c = Math.cos(tilt);
    const sn = Math.sin(tilt);
    return [ax + (dx * c - dy * sn) * s, ay + (dx * sn + dy * c) * s];
}

function clamp(v: number, lo: number, hi: number): number {
    return v < lo ? lo : v > hi ? hi : v;
}

// ---------- HEAD SLOT (anchor: `top`, ranks 2.72 back / 3.38..3.52 front) ----------

const ACORN_CAP: CosmeticItem = {
    id: 'acorn-cap',
    slot: 'head',
    name: 'Acorn Cap',
    iconOffset: { x: 0, y: -1.4, scale: 1.06 },
    layers(anchor, headScale = 1, tilt = 0) {
        const s = headScale;
        const bark = cosmeticShades('#966033');
        const rim = cosmeticShades('#684021');
        const [domeX, domeY] = rotPt(anchor.x, anchor.y, 0, -0.3, s, tilt);
        const [crownX, crownY] = rotPt(anchor.x, anchor.y, 0, -2.5, s, tilt);
        const [brimX, brimY] = rotPt(anchor.x, anchor.y, 0, 3.0, s, tilt);
        const [stX1, stY1] = rotPt(anchor.x, anchor.y, 0.3, -4.3, s, tilt);
        const [stX2, stY2] = rotPt(anchor.x, anchor.y, 2.3, -7.8, s, tilt);
        const [glX, glY] = rotPt(anchor.x, anchor.y, -3.4, -1.6, s, tilt);

        return [
            {
                kind: 'sdf',
                g: 'acorn-cap-dome',
                skin: false,
                pal: bark,
                blend: 1.0,
                prims: [
                    {
                        t: 'ell',
                        x: domeX,
                        y: domeY,
                        rx: 8.6 * s,
                        ry: 4.3 * s,
                        rot: tilt,
                    },
                    {
                        t: 'ell',
                        x: crownX,
                        y: crownY,
                        rx: 6.2 * s,
                        ry: 2.7 * s,
                        rot: tilt,
                    },
                ],
                glints: [{ shape: 'blob', x: glX, y: glY }],
                rank: 3.4,
            },
            {
                kind: 'sdf',
                g: 'acorn-cap-rim',
                skin: false,
                pal: rim,
                blend: 0.4,
                prims: [
                    {
                        t: 'ell',
                        x: brimX,
                        y: brimY,
                        rx: 9.4 * s,
                        ry: 1.75 * s,
                        rot: tilt,
                    },
                    {
                        t: 'cap',
                        x1: stX1,
                        y1: stY1,
                        x2: stX2,
                        y2: stY2,
                        r: 1.15 * s,
                        r2: 1.0 * s,
                    },
                ],
                rank: 3.48,
            },
        ];
    },
};

const CLOVER_SPROUT: CosmeticItem = {
    id: 'clover-sprout',
    slot: 'head',
    name: 'Clover Sprout',
    iconOffset: { x: 0, y: -5.2, scale: 1.15 },
    layers(anchor, headScale = 1, tilt = 0) {
        const s = headScale;
        const stemPal = cosmeticShades('#4a7b3f');
        const leafPal = cosmeticShades('#6ea952');

        const [baseX, baseY] = rotPt(anchor.x, anchor.y, 0, 1.4, s, tilt);
        const [midX, midY] = rotPt(anchor.x, anchor.y, -0.5, -2.8, s, tilt);
        const [tipX, tipY] = rotPt(anchor.x, anchor.y, 0.1, -6.5, s, tilt);

        const [lX, lY] = rotPt(anchor.x, anchor.y, -3.5, -7.2, s, tilt);
        const [rX, rY] = rotPt(anchor.x, anchor.y, 3.6, -7.4, s, tilt);
        const [tX, tY] = rotPt(anchor.x, anchor.y, 0.0, -10.5, s, tilt);

        const [gl1X, gl1Y] = rotPt(anchor.x, anchor.y, -4.1, -7.8, s, tilt);
        const [gl2X, gl2Y] = rotPt(anchor.x, anchor.y, -0.5, -11.2, s, tilt);

        return [
            {
                kind: 'sdf',
                g: 'clover-stem',
                skin: false,
                pal: stemPal,
                blend: 0.6,
                prims: [
                    {
                        t: 'ell',
                        x: baseX,
                        y: baseY,
                        rx: 3.0 * s,
                        ry: 1.25 * s,
                        rot: tilt,
                    },
                    {
                        t: 'cap',
                        x1: baseX,
                        y1: baseY,
                        x2: midX,
                        y2: midY,
                        r: 1.1 * s,
                        r2: 1.0 * s,
                    },
                    {
                        t: 'cap',
                        x1: midX,
                        y1: midY,
                        x2: tipX,
                        y2: tipY,
                        r: 1.0 * s,
                        r2: 0.95 * s,
                    },
                ],
                rank: 3.4,
            },
            {
                kind: 'sdf',
                g: 'clover-leaves',
                skin: false,
                pal: leafPal,
                blend: 0.4,
                prims: [
                    {
                        t: 'ell',
                        x: lX,
                        y: lY,
                        rx: 3.3 * s,
                        ry: 2.35 * s,
                        rot: tilt - 0.3,
                    },
                    {
                        t: 'ell',
                        x: rX,
                        y: rY,
                        rx: 3.3 * s,
                        ry: 2.35 * s,
                        rot: tilt + 0.3,
                    },
                    {
                        t: 'ell',
                        x: tX,
                        y: tY,
                        rx: 2.6 * s,
                        ry: 3.0 * s,
                        rot: tilt,
                    },
                ],
                glints: [
                    { shape: 'dot', x: gl1X, y: gl1Y },
                    { shape: 'dot', x: gl2X, y: gl2Y },
                ],
                rank: 3.48,
            },
        ];
    },
};

const MUSHROOM_HAT: CosmeticItem = {
    id: 'mushroom-hat',
    slot: 'head',
    name: 'Mushroom Hat',
    iconOffset: { x: 0, y: -1.4, scale: 0.96 },
    layers(anchor, headScale = 1, tilt = 0) {
        const s = headScale;
        const gillPal = cosmeticShades('#e6ddc4');
        const capPal = cosmeticShades('#be4d3d');
        const spotPal = cosmeticShades('#f7f1df');

        const [gillX, gillY] = rotPt(anchor.x, anchor.y, 0, 2.7, s, tilt);
        const [capX, capY] = rotPt(anchor.x, anchor.y, 0, -0.8, s, tilt);
        const [topX, topY] = rotPt(anchor.x, anchor.y, 0, -3.5, s, tilt);

        const [sp1X, sp1Y] = rotPt(anchor.x, anchor.y, -5.0, -1.5, s, tilt);
        const [sp2X, sp2Y] = rotPt(anchor.x, anchor.y, 0.7, -4.3, s, tilt);
        const [sp3X, sp3Y] = rotPt(anchor.x, anchor.y, 5.5, -0.7, s, tilt);

        return [
            {
                kind: 'sdf',
                g: 'mushroom-gill',
                skin: false,
                pal: gillPal,
                blend: 0.4,
                prims: [
                    {
                        t: 'ell',
                        x: gillX,
                        y: gillY,
                        rx: 10.6 * s,
                        ry: 2.1 * s,
                        rot: tilt,
                    },
                ],
                rank: 3.38,
            },
            {
                kind: 'sdf',
                g: 'mushroom-cap',
                skin: false,
                pal: capPal,
                blend: 1.1,
                prims: [
                    {
                        t: 'ell',
                        x: capX,
                        y: capY,
                        rx: 11.4 * s,
                        ry: 4.5 * s,
                        rot: tilt,
                    },
                    {
                        t: 'ell',
                        x: topX,
                        y: topY,
                        rx: 7.4 * s,
                        ry: 3.5 * s,
                        rot: tilt,
                    },
                ],
                rank: 3.44,
            },
            {
                kind: 'sdf',
                g: 'mushroom-spots',
                skin: false,
                pal: spotPal,
                blend: 0.0,
                prims: [
                    { t: 'circ', x: sp1X, y: sp1Y, r: 2.1 * s },
                    { t: 'circ', x: sp2X, y: sp2Y, r: 1.95 * s },
                    { t: 'circ', x: sp3X, y: sp3Y, r: 1.85 * s },
                ],
                rank: 3.5,
            },
        ];
    },
};

const FLOWER_CROWN: CosmeticItem = {
    id: 'flower-crown',
    slot: 'head',
    name: 'Flower Crown',
    iconOffset: { x: 0, y: 0.6, scale: 0.96 },
    layers(anchor, headScale = 1, tilt = 0) {
        const s = headScale;
        const vinePal = cosmeticShades('#528545');
        const pinkPal = cosmeticShades('#ec95ad');
        const daisyPal = cosmeticShades('#f5edd5');
        const lavPal = cosmeticShades('#ac9bd9');
        const corePal = cosmeticShades('#f4c855');

        const [vX, vY] = rotPt(anchor.x, anchor.y, 0, 2.2, s, tilt);
        const [lfLX, lfLY] = rotPt(anchor.x, anchor.y, -10.2, 1.3, s, tilt);
        const [lfRX, lfRY] = rotPt(anchor.x, anchor.y, 10.2, 1.3, s, tilt);

        const [f1X, f1Y] = rotPt(anchor.x, anchor.y, -6.5, 0.3, s, tilt);
        const [f2X, f2Y] = rotPt(anchor.x, anchor.y, 0.0, -0.6, s, tilt);
        const [f3X, f3Y] = rotPt(anchor.x, anchor.y, 6.5, 0.3, s, tilt);

        const blossom = (cx: number, cy: number, r: number) => [
            { t: 'circ', x: cx - r * 0.52, y: cy - r * 0.35, r: r * 0.8 },
            { t: 'circ', x: cx + r * 0.52, y: cy - r * 0.35, r: r * 0.8 },
            { t: 'circ', x: cx, y: cy + r * 0.5, r: r * 0.82 },
            { t: 'circ', x: cx, y: cy - r * 0.55, r: r * 0.78 },
        ];

        return [
            {
                kind: 'sdf',
                g: 'flower-crown-vine',
                skin: false,
                pal: vinePal,
                blend: 0.5,
                prims: [
                    {
                        t: 'ell',
                        x: vX,
                        y: vY,
                        rx: 9.9 * s,
                        ry: 1.9 * s,
                        rot: tilt,
                    },
                    {
                        t: 'ell',
                        x: lfLX,
                        y: lfLY,
                        rx: 2.6 * s,
                        ry: 1.5 * s,
                        rot: tilt - 0.45,
                    },
                    {
                        t: 'ell',
                        x: lfRX,
                        y: lfRY,
                        rx: 2.6 * s,
                        ry: 1.5 * s,
                        rot: tilt + 0.45,
                    },
                ],
                rank: 3.4,
            },
            {
                kind: 'sdf',
                g: 'flower-crown-pink',
                skin: false,
                pal: pinkPal,
                blend: 0.35,
                prims: blossom(f1X, f1Y, 2.5 * s),
                rank: 3.45,
            },
            {
                kind: 'sdf',
                g: 'flower-crown-lav',
                skin: false,
                pal: lavPal,
                blend: 0.35,
                prims: blossom(f3X, f3Y, 2.5 * s),
                rank: 3.45,
            },
            {
                kind: 'sdf',
                g: 'flower-crown-daisy',
                skin: false,
                pal: daisyPal,
                blend: 0.35,
                prims: blossom(f2X, f2Y, 2.8 * s),
                rank: 3.47,
            },
            {
                kind: 'sdf',
                g: 'flower-crown-cores',
                skin: false,
                pal: corePal,
                glow: true,
                blend: 0.0,
                prims: [
                    { t: 'circ', x: f1X, y: f1Y, r: 1.35 * s },
                    { t: 'circ', x: f2X, y: f2Y, r: 1.5 * s },
                    { t: 'circ', x: f3X, y: f3Y, r: 1.35 * s },
                ],
                rank: 3.52,
            },
        ];
    },
};

const LEAF_HOOD: CosmeticItem = {
    id: 'leaf-hood',
    slot: 'head',
    name: 'Leaf Hood',
    iconOffset: { x: 0, y: 1.0, scale: 0.68 },
    layers(anchor, headScale = 1, tilt = 0, ctx) {
        const s = headScale;
        const backPal = cosmeticShades('#3e6939');
        const cowlPal = cosmeticShades('#568b49');
        const veinPal = cosmeticShades('#85b866');

        const halfW = Math.max(16.8, (ctx?.headWidth ?? 37) * 0.48);

        // Sleek back leaf cowl framing the upper/mid head cleanly (rank 2.72)
        const [bkX, bkY] = rotPt(anchor.x, anchor.y, 0, 5.2, s, tilt);
        const [pk1X, pk1Y] = rotPt(anchor.x, anchor.y, 0, -2.5, s, tilt);
        const [pk2X, pk2Y] = rotPt(anchor.x, anchor.y, -2.6, -9.8, s, tilt);
        const [earLX, earLY] = rotPt(
            anchor.x,
            anchor.y,
            -(halfW * 0.72),
            3.2,
            s,
            tilt,
        );
        const [earRX, earRY] = rotPt(
            anchor.x,
            anchor.y,
            halfW * 0.72,
            3.2,
            s,
            tilt,
        );

        // Front cozy arched leaf hood brow & curled temple flaps (rank 3.42)
        const [frCX, frCY] = rotPt(anchor.x, anchor.y, 0, -0.5, s, tilt);
        const [frLX, frLY] = rotPt(anchor.x, anchor.y, -8.8, 2.2, s, tilt);
        const [frRX, frRY] = rotPt(anchor.x, anchor.y, 8.8, 2.2, s, tilt);
        const [tipX, tipY] = rotPt(anchor.x, anchor.y, -2.8, -9.2, s, tilt);

        // Lighter sage leaf midrib accent along the hood crest
        const [vn1X, vn1Y] = rotPt(anchor.x, anchor.y, -0.3, -0.5, s, tilt);
        const [vn2X, vn2Y] = rotPt(anchor.x, anchor.y, -1.9, -6.5, s, tilt);
        const [glX, glY] = rotPt(anchor.x, anchor.y, -4.4, -1.3, s, tilt);

        return [
            {
                kind: 'sdf',
                g: 'leaf-hood-back',
                skin: false,
                pal: backPal,
                blend: 1.1,
                prims: [
                    {
                        t: 'ell',
                        x: bkX,
                        y: bkY,
                        rx: halfW * s,
                        ry: 9.4 * s,
                        rot: tilt,
                    },
                    {
                        t: 'ell',
                        x: earLX,
                        y: earLY,
                        rx: 5.8 * s,
                        ry: 6.4 * s,
                        rot: tilt - 0.25,
                    },
                    {
                        t: 'ell',
                        x: earRX,
                        y: earRY,
                        rx: 5.8 * s,
                        ry: 6.4 * s,
                        rot: tilt + 0.25,
                    },
                    {
                        t: 'cap',
                        x1: pk1X,
                        y1: pk1Y,
                        x2: pk2X,
                        y2: pk2Y,
                        r: 5.4 * s,
                        r2: 1.6 * s,
                    },
                ],
                rank: 2.72,
            },
            {
                kind: 'sdf',
                g: 'leaf-hood-brow',
                skin: false,
                pal: cowlPal,
                blend: 1.0,
                prims: [
                    {
                        t: 'ell',
                        x: frCX,
                        y: frCY,
                        rx: 10.2 * s,
                        ry: 3.6 * s,
                        rot: tilt,
                    },
                    {
                        t: 'cap',
                        x1: frLX,
                        y1: frLY,
                        x2: frCX,
                        y2: frCY - 0.5 * s,
                        r: 2.35 * s,
                        r2: 3.0 * s,
                    },
                    {
                        t: 'cap',
                        x1: frRX,
                        y1: frRY,
                        x2: frCX,
                        y2: frCY - 0.5 * s,
                        r: 2.35 * s,
                        r2: 3.0 * s,
                    },
                    {
                        t: 'cap',
                        x1: frCX,
                        y1: frCY - 1.4 * s,
                        x2: tipX,
                        y2: tipY,
                        r: 3.6 * s,
                        r2: 1.25 * s,
                    },
                ],
                glints: [{ shape: 'blob', x: glX, y: glY }],
                rank: 3.42,
            },
            {
                kind: 'sdf',
                g: 'leaf-hood-vein',
                skin: false,
                pal: veinPal,
                blend: 0.3,
                prims: [
                    {
                        t: 'cap',
                        x1: vn1X,
                        y1: vn1Y,
                        x2: vn2X,
                        y2: vn2Y,
                        r: 1.25 * s,
                        r2: 0.9 * s,
                    },
                ],
                rank: 3.48,
            },
        ];
    },
};

// ---------- FACE SLOT (anchor: `face`, ranks 3.12 blush / 3.56..3.62 eyewear) ----------

const READING_GLASSES: CosmeticItem = {
    id: 'reading-glasses',
    slot: 'face',
    name: 'Reading Glasses',
    iconOffset: { x: 0, y: 0, scale: 0.96 },
    layers(anchor, headScale = 1, tilt = 0) {
        const s = headScale;
        const framePal = cosmeticShades('#382d29');
        const dx = (anchor.dx ?? 8.0 * s) / s;
        const r = clamp(4.2 * s, 3.4, dx * s * 0.63);
        const rLocal = r / s;

        const [lX, lY] = rotPt(anchor.x, anchor.y, -dx, 0, s, tilt);
        const [rX, rY] = rotPt(anchor.x, anchor.y, dx, 0, s, tilt);

        const [b1X, b1Y] = rotPt(
            anchor.x,
            anchor.y,
            -dx + rLocal * 0.92,
            -0.4,
            s,
            tilt,
        );
        const [b2X, b2Y] = rotPt(
            anchor.x,
            anchor.y,
            dx - rLocal * 0.92,
            -0.4,
            s,
            tilt,
        );
        const [tL1X, tL1Y] = rotPt(
            anchor.x,
            anchor.y,
            -dx - rLocal * 0.95,
            -0.4,
            s,
            tilt,
        );
        const [tL2X, tL2Y] = rotPt(
            anchor.x,
            anchor.y,
            -dx - rLocal - 1.3,
            -0.5,
            s,
            tilt,
        );
        const [tR1X, tR1Y] = rotPt(
            anchor.x,
            anchor.y,
            dx + rLocal * 0.95,
            -0.4,
            s,
            tilt,
        );
        const [tR2X, tR2Y] = rotPt(
            anchor.x,
            anchor.y,
            dx + rLocal + 1.3,
            -0.5,
            s,
            tilt,
        );

        return [
            {
                kind: 'sdf',
                g: 'reading-glasses',
                skin: false,
                pal: framePal,
                blend: 0.15,
                prims: [
                    { t: 'ring', x: lX, y: lY, r, th: 1.15 },
                    { t: 'ring', x: rX, y: rY, r, th: 1.15 },
                    {
                        t: 'cap',
                        x1: b1X,
                        y1: b1Y,
                        x2: b2X,
                        y2: b2Y,
                        r: 0.55,
                        r2: 0.55,
                    },
                    {
                        t: 'cap',
                        x1: tL1X,
                        y1: tL1Y,
                        x2: tL2X,
                        y2: tL2Y,
                        r: 0.55,
                        r2: 0.5,
                    },
                    {
                        t: 'cap',
                        x1: tR1X,
                        y1: tR1Y,
                        x2: tR2X,
                        y2: tR2Y,
                        r: 0.55,
                        r2: 0.5,
                    },
                ],
                rank: 3.6,
            },
        ];
    },
};

const ROUND_SUNNIES: CosmeticItem = {
    id: 'round-sunnies',
    slot: 'face',
    name: 'Round Sunnies',
    iconOffset: { x: 0, y: 0, scale: 0.96 },
    layers(anchor, headScale = 1, tilt = 0) {
        const s = headScale;
        const lensPal = cosmeticShades('#384e4d');
        const rimPal = cosmeticShades('#aa7244');
        const dx = (anchor.dx ?? 8.0 * s) / s;
        const r = clamp(4.25 * s, 3.4, dx * s * 0.63);
        const rLocal = r / s;

        const [lX, lY] = rotPt(anchor.x, anchor.y, -dx, 0, s, tilt);
        const [rX, rY] = rotPt(anchor.x, anchor.y, dx, 0, s, tilt);

        const [b1X, b1Y] = rotPt(
            anchor.x,
            anchor.y,
            -dx + rLocal * 0.9,
            -0.7,
            s,
            tilt,
        );
        const [b2X, b2Y] = rotPt(
            anchor.x,
            anchor.y,
            dx - rLocal * 0.9,
            -0.7,
            s,
            tilt,
        );
        const [tL1X, tL1Y] = rotPt(
            anchor.x,
            anchor.y,
            -dx - rLocal * 0.92,
            -0.6,
            s,
            tilt,
        );
        const [tL2X, tL2Y] = rotPt(
            anchor.x,
            anchor.y,
            -dx - rLocal - 1.3,
            -0.7,
            s,
            tilt,
        );
        const [tR1X, tR1Y] = rotPt(
            anchor.x,
            anchor.y,
            dx + rLocal * 0.92,
            -0.6,
            s,
            tilt,
        );
        const [tR2X, tR2Y] = rotPt(
            anchor.x,
            anchor.y,
            dx + rLocal + 1.3,
            -0.7,
            s,
            tilt,
        );

        const [gLX, gLY] = rotPt(anchor.x, anchor.y, -dx - 1.3, -1.2, s, tilt);
        const [gRX, gRY] = rotPt(anchor.x, anchor.y, dx - 1.3, -1.2, s, tilt);

        return [
            {
                kind: 'sdf',
                g: 'sunnies-lens',
                skin: false,
                pal: lensPal,
                blend: 0.0,
                prims: [
                    { t: 'circ', x: lX, y: lY, r: r - 0.2 },
                    { t: 'circ', x: rX, y: rY, r: r - 0.2 },
                ],
                glints: [
                    { shape: 'blob', x: gLX, y: gLY },
                    { shape: 'blob', x: gRX, y: gRY },
                ],
                rank: 3.56,
            },
            {
                kind: 'sdf',
                g: 'sunnies-rim',
                skin: false,
                pal: rimPal,
                blend: 0.15,
                prims: [
                    { t: 'ring', x: lX, y: lY, r, th: 1.25 },
                    { t: 'ring', x: rX, y: rY, r, th: 1.25 },
                    {
                        t: 'cap',
                        x1: b1X,
                        y1: b1Y,
                        x2: b2X,
                        y2: b2Y,
                        r: 0.65,
                        r2: 0.65,
                    },
                    {
                        t: 'cap',
                        x1: tL1X,
                        y1: tL1Y,
                        x2: tL2X,
                        y2: tL2Y,
                        r: 0.6,
                        r2: 0.55,
                    },
                    {
                        t: 'cap',
                        x1: tR1X,
                        y1: tR1Y,
                        x2: tR2X,
                        y2: tR2Y,
                        r: 0.6,
                        r2: 0.55,
                    },
                ],
                rank: 3.62,
            },
        ];
    },
};

const BLUSH_STICKERS: CosmeticItem = {
    id: 'blush-stickers',
    slot: 'face',
    name: 'Blush Stickers',
    iconOffset: { x: 0, y: 4.5, scale: 1.15, dx: 4.6 },
    layers(anchor, headScale = 1, tilt = 0) {
        const s = headScale;
        const rosePal = cosmeticShades('#f1859f');
        const dx = (anchor.dx ?? 8.0 * s) / s;
        const isSmallFace = dx <= 6.4;
        // Sit below and outside the lower eye rim across all 16 forms (including tall-eyed Misty/Cozy)
        const cheekX = dx + (isSmallFace ? 1.45 : 2.15);
        const cheekY = isSmallFace ? 4.35 : 5.45;

        const [lX, lY] = rotPt(anchor.x, anchor.y, -cheekX, cheekY, s, tilt);
        const [rX, rY] = rotPt(anchor.x, anchor.y, cheekX, cheekY, s, tilt);
        const [gLX, gLY] = rotPt(
            anchor.x,
            anchor.y,
            -cheekX - 0.6,
            cheekY - 0.35,
            s,
            tilt,
        );
        const [gRX, gRY] = rotPt(
            anchor.x,
            anchor.y,
            cheekX - 0.6,
            cheekY - 0.35,
            s,
            tilt,
        );

        return [
            {
                kind: 'sdf',
                g: 'blush-stickers',
                skin: false,
                pal: rosePal,
                blend: 0.0,
                prims: [
                    {
                        t: 'ell',
                        x: lX,
                        y: lY,
                        rx: 2.45 * s,
                        ry: 1.75 * s,
                        rot: tilt,
                    },
                    {
                        t: 'ell',
                        x: rX,
                        y: rY,
                        rx: 2.45 * s,
                        ry: 1.75 * s,
                        rot: tilt,
                    },
                ],
                glints: [
                    { shape: 'dot', x: gLX, y: gLY },
                    { shape: 'dot', x: gRX, y: gRY },
                ],
                rank: 3.12,
            },
        ];
    },
};

// ---------- NECK SLOT (anchor: `chest`, rank 2.80 bipedal / 3.35 floating) ----------

const CAMPFIRE_SCARF: CosmeticItem = {
    id: 'campfire-scarf',
    slot: 'neck',
    name: 'Campfire Scarf',
    iconOffset: { x: 0.6, y: 3.1, scale: 1.08 },
    layers(anchor, headScale = 1, _tilt = 0, ctx) {
        const s = headScale;
        const bf = ctx?.bf ?? 1.0;
        const torsoH = ctx?.torsoH ?? 1.0;
        const isFloating = ctx?.isFloating ?? anchor.y >= 71;
        const baseRank = isFloating ? 3.35 : 2.8;

        const knitPal = cosmeticShades('#c7583d');
        const stripePal = cosmeticShades('#ecaf54');

        const cy = anchor.y + (isFloating ? -1.0 : 0.5);
        const collarRx = isFloating ? 8.8 * s : 3.4 * bf + 3.6;
        const tailLen = isFloating ? 2.1 : 7.2 * torsoH;
        const tailX1 = anchor.x + (isFloating ? 4.4 : 3.4);
        const tailX2 = anchor.x + (isFloating ? 6.4 : 5.6);
        const tailY1 = cy + 0.6;
        const tailY2 = tailY1 + tailLen;
        // Short cozy secondary knit fold on opposite side so silhouette reads as a wrapped scarf
        const stubX1 = anchor.x + (isFloating ? 2.2 : 1.5);
        const stubY2 = cy + (isFloating ? 2.0 : 4.2 * torsoH);

        return [
            {
                kind: 'sdf',
                g: 'campfire-scarf',
                skin: false,
                pal: knitPal,
                blend: 0.85,
                prims: [
                    {
                        t: 'ell',
                        x: anchor.x,
                        y: cy,
                        rx: collarRx,
                        ry: isFloating ? 2.15 : 2.45,
                    },
                    {
                        t: 'cap',
                        x1: tailX1,
                        y1: tailY1,
                        x2: tailX2,
                        y2: tailY2,
                        r: isFloating ? 1.7 : 2.0,
                        r2: isFloating ? 1.85 : 2.15,
                    },
                    {
                        t: 'cap',
                        x1: stubX1,
                        y1: cy + 0.8,
                        x2: stubX1 - 0.8,
                        y2: stubY2,
                        r: isFloating ? 1.5 : 1.75,
                        r2: isFloating ? 1.4 : 1.7,
                    },
                ],
                rank: baseRank,
            },
            {
                kind: 'sdf',
                g: 'campfire-scarf-stripe',
                skin: false,
                pal: stripePal,
                blend: 0.2,
                prims: [
                    {
                        t: 'ell',
                        x: (tailX1 + tailX2) * 0.5 + 0.2,
                        y: tailY1 + tailLen * 0.6,
                        rx: isFloating ? 1.7 : 2.05,
                        ry: 1.05,
                        rot: -0.22,
                    },
                ],
                rank: baseRank + 0.05,
            },
        ];
    },
};

const STARLIGHT_SCARF: CosmeticItem = {
    id: 'starlight-scarf',
    slot: 'neck',
    name: 'Starlight Scarf',
    iconOffset: { x: -0.6, y: 3.1, scale: 1.08 },
    layers(anchor, headScale = 1, _tilt = 0, ctx) {
        const s = headScale;
        const bf = ctx?.bf ?? 1.0;
        const torsoH = ctx?.torsoH ?? 1.0;
        const isFloating = ctx?.isFloating ?? anchor.y >= 71;
        const baseRank = isFloating ? 3.35 : 2.8;

        // Lighter than the first draft so the scarf edge stays visible on dark forms.
        const indigoPal = cosmeticShades('#5b6fa3');
        const starPal = cosmeticShades('#f7e08d');

        const cy = anchor.y + (isFloating ? -1.0 : 0.5);
        const collarRx = isFloating ? 9.0 * s : 3.5 * bf + 3.8;
        const tailLen = isFloating ? 2.1 : 7.4 * torsoH;
        const tailX1 = anchor.x - (isFloating ? 4.2 : 3.2);
        const tailX2 = anchor.x - (isFloating ? 6.2 : 5.4);
        const tailY1 = cy + 0.6;
        const tailY2 = tailY1 + tailLen;
        const stubX1 = anchor.x - (isFloating ? 2.0 : 1.4);
        const stubY2 = cy + (isFloating ? 2.0 : 4.2 * torsoH);

        return [
            {
                kind: 'sdf',
                g: 'starlight-scarf',
                skin: false,
                pal: indigoPal,
                blend: 0.85,
                prims: [
                    {
                        t: 'ell',
                        x: anchor.x,
                        y: cy,
                        rx: collarRx,
                        ry: isFloating ? 2.2 : 2.5,
                    },
                    {
                        t: 'cap',
                        x1: tailX1,
                        y1: tailY1,
                        x2: tailX2,
                        y2: tailY2,
                        r: isFloating ? 1.75 : 2.05,
                        r2: isFloating ? 1.9 : 2.25,
                    },
                    {
                        t: 'cap',
                        x1: stubX1,
                        y1: cy + 0.8,
                        x2: stubX1 + 0.8,
                        y2: stubY2,
                        r: isFloating ? 1.5 : 1.75,
                        r2: isFloating ? 1.4 : 1.7,
                    },
                ],
                glints: [
                    { shape: 'dot', x: anchor.x + 2.8, y: cy + 0.1 },
                    {
                        shape: 'dot',
                        x: (tailX1 + tailX2) * 0.5,
                        y: tailY1 + tailLen * 0.42,
                    },
                    {
                        shape: 'dot',
                        x: stubX1 + 0.2,
                        y: stubY2 - 1.2,
                    },
                ],
                rank: baseRank,
            },
            {
                kind: 'sdf',
                g: 'starlight-trim',
                skin: false,
                pal: starPal,
                glow: true,
                blend: 0.0,
                prims: [
                    {
                        t: 'ell',
                        x: tailX2 + 0.1,
                        y: tailY2 - 0.3,
                        rx: isFloating ? 1.5 : 1.9,
                        ry: 1.0,
                        rot: 0.22,
                    },
                ],
                rank: baseRank + 0.05,
            },
        ];
    },
};

const LEAF_BANDANA: CosmeticItem = {
    id: 'leaf-bandana',
    slot: 'neck',
    name: 'Leaf Bandana',
    iconOffset: { x: 0.6, y: 2.3, scale: 1.1 },
    layers(anchor, headScale = 1, _tilt = 0, ctx) {
        const s = headScale;
        const bf = ctx?.bf ?? 1.0;
        const torsoH = ctx?.torsoH ?? 1.0;
        const isFloating = ctx?.isFloating ?? anchor.y >= 71;
        const baseRank = isFloating ? 3.35 : 2.8;

        const mossPal = cosmeticShades('#588a4a');
        const trimPal = cosmeticShades('#96bd74');

        const cy = anchor.y + (isFloating ? -1.1 : 0.3);
        const collarRx = isFloating ? 8.6 * s : 3.3 * bf + 3.5;
        const bibDrop = isFloating ? 2.6 : 6.0 * torsoH;
        const tipY = cy + 0.4 + bibDrop;

        return [
            {
                kind: 'sdf',
                g: 'leaf-bandana',
                skin: false,
                pal: mossPal,
                blend: 0.7,
                prims: [
                    {
                        t: 'ell',
                        x: anchor.x,
                        y: cy,
                        rx: collarRx,
                        ry: 1.9,
                    },
                    {
                        t: 'cap',
                        x1: anchor.x - collarRx * 0.58,
                        y1: cy + 0.4,
                        x2: anchor.x,
                        y2: tipY,
                        r: 1.9,
                        r2: 1.45,
                    },
                    {
                        t: 'cap',
                        x1: anchor.x + collarRx * 0.58,
                        y1: cy + 0.4,
                        x2: anchor.x,
                        y2: tipY,
                        r: 1.9,
                        r2: 1.45,
                    },
                ],
                rank: baseRank,
            },
            {
                kind: 'sdf',
                g: 'leaf-bandana-knot',
                skin: false,
                pal: trimPal,
                blend: 0.3,
                prims: [
                    {
                        t: 'ell',
                        x: anchor.x + collarRx * 0.72,
                        y: cy + 0.8,
                        rx: 2.0,
                        ry: 1.35,
                        rot: 0.35,
                    },
                    {
                        t: 'cap',
                        x1: anchor.x,
                        y1: cy + 1.2,
                        x2: anchor.x,
                        y2: tipY - 0.8,
                        r: 0.85,
                        r2: 0.7,
                    },
                ],
                rank: baseRank + 0.05,
            },
        ];
    },
};

// ---------- HAND SLOT (anchor: `hand`, ranks 4.50..4.60 standing / 5.68..5.78 sitting) ----------

const POND_LANTERN: CosmeticItem = {
    id: 'pond-lantern',
    slot: 'hand',
    name: 'Pond Lantern',
    iconOffset: { x: 0, y: 9.2, scale: 1.18 },
    layers(anchor, headScale = 1, _tilt = 0, ctx) {
        const s = clamp(headScale, 0.88, 1.12);
        const ground = ctx?.ground ?? 90.5;
        const iron = cosmeticShades('#3d3531');
        const glow = cosmeticShades('#f7cf55');

        const botOffset = 15.6 * s;
        const lift = Math.max(0, anchor.y + botOffset - (ground - 0.6));
        const sittingFront = anchor.y > 74;
        const baseRank = sittingFront ? 5.68 : 4.5;
        // When sitting with hands near lap, nudge slightly right so the lantern glows cleanly in front of the right knee
        const x = clamp(
            anchor.x + (lift > 3.5 && anchor.x < 40 ? 4.2 : 0),
            6,
            58.5,
        );
        const y = anchor.y - lift;

        return [
            {
                kind: 'sdf',
                g: 'pond-lantern-glow',
                skin: false,
                pal: glow,
                glow: true,
                blend: 0.2,
                prims: [
                    {
                        t: 'rect',
                        x,
                        y: y + 10.6 * s,
                        w: 6.4 * s,
                        h: 6.8 * s,
                        rad: 0.9,
                    },
                ],
                rank: baseRank,
            },
            {
                kind: 'sdf',
                g: 'pond-lantern-frame',
                skin: false,
                pal: iron,
                blend: 0.25,
                prims: [
                    { t: 'ring', x, y: y + 3.9 * s, r: 1.85 * s, th: 0.95 },
                    {
                        t: 'ell',
                        x,
                        y: y + 6.4 * s,
                        rx: 4.4 * s,
                        ry: 1.35 * s,
                    },
                    {
                        t: 'rect',
                        x,
                        y: y + 14.8 * s,
                        w: 8.2 * s,
                        h: 1.9 * s,
                        rad: 0.5,
                    },
                ],
                rank: baseRank + 0.08,
            },
        ];
    },
};

const DANDELION: CosmeticItem = {
    id: 'dandelion',
    slot: 'hand',
    name: 'Dandelion',
    iconOffset: { x: 1.8, y: -5.2, scale: 1.12 },
    layers(anchor, headScale = 1, _tilt = 0, ctx) {
        const s = clamp(headScale, 0.88, 1.12);
        const ground = ctx?.ground ?? 90.5;
        const stemPal = cosmeticShades('#588c46');
        const puffPal = cosmeticShades('#f3ecd8');

        const sittingFront = anchor.y > 74;
        const baseRank = sittingFront ? 5.68 : 4.5;
        const baseX = anchor.x - 0.3 * s;
        const baseY = Math.min(ground - 1.5, anchor.y + 2.4 * s);
        const tipX = clamp(anchor.x + 4.0 * s, 7, 57.5);
        const tipY = Math.max(7, anchor.y - 11.2 * s);

        return [
            {
                kind: 'sdf',
                g: 'dandelion-stem',
                skin: false,
                pal: stemPal,
                blend: 0.45,
                prims: [
                    {
                        t: 'cap',
                        x1: baseX,
                        y1: baseY,
                        x2: tipX - 0.6 * s,
                        y2: tipY + 2.7 * s,
                        r: 1.0 * s,
                        r2: 0.9 * s,
                    },
                    {
                        t: 'ell',
                        x: tipX - 0.5 * s,
                        y: tipY + 2.8 * s,
                        rx: 2.4 * s,
                        ry: 1.15 * s,
                        rot: 0.25,
                    },
                ],
                rank: baseRank,
            },
            {
                kind: 'sdf',
                g: 'dandelion-puff',
                skin: false,
                pal: puffPal,
                blend: 0.8,
                prims: [
                    { t: 'circ', x: tipX, y: tipY, r: 3.6 * s },
                    {
                        t: 'circ',
                        x: tipX - 2.3 * s,
                        y: tipY - 1.1 * s,
                        r: 1.85 * s,
                    },
                    {
                        t: 'circ',
                        x: tipX + 2.3 * s,
                        y: tipY - 1.1 * s,
                        r: 1.85 * s,
                    },
                    {
                        t: 'circ',
                        x: tipX,
                        y: tipY - 2.5 * s,
                        r: 1.9 * s,
                    },
                    {
                        t: 'circ',
                        x: tipX - 2.0 * s,
                        y: tipY + 1.5 * s,
                        r: 1.65 * s,
                    },
                    {
                        t: 'circ',
                        x: tipX + 2.1 * s,
                        y: tipY + 1.4 * s,
                        r: 1.65 * s,
                    },
                ],
                glints: [
                    {
                        shape: 'blob',
                        x: tipX - 1.4 * s,
                        y: tipY - 1.4 * s,
                    },
                    {
                        shape: 'dot',
                        x: tipX + 1.2 * s,
                        y: tipY - 0.4 * s,
                    },
                ],
                rank: baseRank + 0.06,
            },
        ];
    },
};

const TINY_UMBRELLA: CosmeticItem = {
    id: 'tiny-umbrella',
    slot: 'hand',
    name: 'Tiny Umbrella',
    iconOffset: { x: 0.8, y: -5.6, scale: 0.94 },
    layers(anchor, headScale = 1, _tilt = 0, ctx) {
        const s = clamp(headScale, 0.88, 1.12);
        const ground = ctx?.ground ?? 90.5;
        const woodPal = cosmeticShades('#8e5c35');
        const canopyPal = cosmeticShades('#5d8d78');
        const stripePal = cosmeticShades('#f1e8d0');

        const sittingFront = anchor.y > 74;
        const isWavingHigh = anchor.y < 59 && anchor.x > 40;
        const baseRank = sittingFront ? 5.68 : 4.5;

        const hx = clamp(anchor.x + (isWavingHigh ? 1.5 : 0), 8, 53.5);
        const canopyX = clamp(hx + (isWavingHigh ? 2.0 : 1.0) * s, 9.5, 54.4);
        const handleY = Math.min(ground - 1.4, anchor.y + 3.2 * s);
        const canopyY = Math.max(7.5, anchor.y - 11.4 * s);

        return [
            {
                kind: 'sdf',
                g: 'tiny-umbrella-handle',
                skin: false,
                pal: woodPal,
                blend: 0.3,
                prims: [
                    {
                        t: 'cap',
                        x1: hx,
                        y1: handleY,
                        x2: canopyX,
                        y2: canopyY - 4.7 * s,
                        r: 0.92 * s,
                        r2: 0.85 * s,
                    },
                    {
                        t: 'cap',
                        x1: hx,
                        y1: handleY,
                        x2: hx + 2.2 * s,
                        y2: handleY + 0.3 * s,
                        r: 0.92 * s,
                        r2: 0.85 * s,
                    },
                ],
                rank: baseRank,
            },
            {
                kind: 'sdf',
                g: 'tiny-umbrella-canopy',
                skin: false,
                pal: canopyPal,
                blend: 0.65,
                prims: [
                    {
                        t: 'ell',
                        x: canopyX,
                        y: canopyY,
                        rx: 8.3 * s,
                        ry: 4.15 * s,
                        rot: 0.05,
                    },
                    {
                        t: 'ell',
                        x: canopyX - 5.2 * s,
                        y: canopyY + 1.9 * s,
                        rx: 2.9 * s,
                        ry: 1.8 * s,
                    },
                    {
                        t: 'ell',
                        x: canopyX,
                        y: canopyY + 2.2 * s,
                        rx: 3.1 * s,
                        ry: 1.8 * s,
                    },
                    {
                        t: 'ell',
                        x: canopyX + 5.2 * s,
                        y: canopyY + 1.9 * s,
                        rx: 2.9 * s,
                        ry: 1.8 * s,
                    },
                ],
                glints: [
                    {
                        shape: 'blob',
                        x: canopyX - 4.5 * s,
                        y: canopyY - 1.1 * s,
                    },
                ],
                rank: baseRank + 0.06,
            },
            {
                kind: 'sdf',
                g: 'tiny-umbrella-stripe',
                skin: false,
                pal: stripePal,
                blend: 0.3,
                prims: [
                    {
                        t: 'ell',
                        x: canopyX,
                        y: canopyY + 0.25 * s,
                        rx: 2.75 * s,
                        ry: 3.6 * s,
                        rot: 0.05,
                    },
                ],
                glints: [
                    {
                        shape: 'dot',
                        x: canopyX - 0.5 * s,
                        y: canopyY - 1.3 * s,
                    },
                ],
                rank: baseRank + 0.1,
            },
        ];
    },
};

export const COSMETICS: CosmeticItem[] = [
    // Head (5)
    ACORN_CAP,
    CLOVER_SPROUT,
    MUSHROOM_HAT,
    FLOWER_CROWN,
    LEAF_HOOD,
    // Face (3)
    READING_GLASSES,
    ROUND_SUNNIES,
    BLUSH_STICKERS,
    // Neck (3)
    CAMPFIRE_SCARF,
    STARLIGHT_SCARF,
    LEAF_BANDANA,
    // Hand (3)
    POND_LANTERN,
    DANDELION,
    TINY_UMBRELLA,
];

export const COSMETIC_BY_ID: Record<string, CosmeticItem> = Object.fromEntries(
    COSMETICS.map((item) => [item.id, item]),
);

export const COSMETICS_BY_SLOT: Record<CosmeticSlot, CosmeticItem[]> = {
    head: COSMETICS.filter((c) => c.slot === 'head'),
    face: COSMETICS.filter((c) => c.slot === 'face'),
    neck: COSMETICS.filter((c) => c.slot === 'neck'),
    hand: COSMETICS.filter((c) => c.slot === 'hand'),
};

const SLOT_ANCHOR_KEY: Record<CosmeticSlot, string> = {
    head: 'top',
    face: 'face',
    neck: 'chest',
    hand: 'hand',
};

/**
 * Append selected cosmetic layers onto an existing Rig built by `buildRig(...)`.
 * Safely infers headScale, tilt, headWidth, and floating state from the rig's head layer.
 */
export function applyCosmetics(
    rig: Rig,
    selection: CosmeticSelection,
    ctx: CosmeticContext = {},
): Rig {
    const headLayer = rig.layers.find((l: any) => l.kind === 'head');
    const headScale = headLayer?.scale ?? 1;
    const tilt = headLayer?.tilt ?? 0;
    const headWidth = ctx.headWidth ?? headLayer?.hd?.width ?? 38;
    const isFloating = ctx.isFloating ?? rig.fKey === 'unassigned';
    const fullCtx: CosmeticContext = {
        ...ctx,
        headWidth,
        isFloating,
    };

    const extra: CosmeticLayer[] = [];
    for (const slot of ['head', 'face', 'neck', 'hand'] as CosmeticSlot[]) {
        const id = selection[slot];
        if (!id) continue;
        const item = COSMETIC_BY_ID[id];
        if (!item) continue;
        const anchor = rig.anchors[SLOT_ANCHOR_KEY[slot]];
        if (!anchor) continue;
        const layers = item.layers(anchor, headScale, tilt, fullCtx);
        if (slot === 'hand')
            for (const layer of layers) layer.groundClamp = true;
        extra.push(...layers);
    }

    if (extra.length > 0) {
        rig.layers.push(...extra);
        rig.layers.sort((a: any, b: any) => a.rank - b.rank);
    }
    return rig;
}

/**
 * Build a standalone centered Rig for a single cosmetic item so `renderPixelRGBA`
 * can rasterize a crisp 32x32 shop icon at integer scale.
 */
export function buildCosmeticIconRig(item: CosmeticItem): Rig {
    const scale = item.iconOffset.scale;
    const anchor: CosmeticAnchor = {
        x: 32 - item.iconOffset.x * scale,
        y: 48 - item.iconOffset.y * scale,
        dx: (item.iconOffset.dx ?? 7.4) * scale,
    };
    const layers = item.layers(anchor, scale, 0, {
        bf: 1.0,
        torsoH: 1.0,
        isFloating: false,
        ground: 95,
        headWidth: 34,
    });
    layers.sort((a, b) => a.rank - b.rank);
    return {
        layers,
        anchors: { [SLOT_ANCHOR_KEY[item.slot]]: anchor },
        joints: {},
    };
}

/**
 * Crop the central 32x32 RGBA icon from a 64x96 `renderPixelRGBA(buildCosmeticIconRig(item))` output.
 */
export function cropIcon32(
    full64x96: Uint8ClampedArray,
    out = new Uint8ClampedArray(32 * 32 * 4),
): Uint8ClampedArray {
    const ox = 16;
    const oy = 32;
    for (let y = 0; y < 32; y++) {
        const srcStart = ((oy + y) * 64 + ox) * 4;
        const dstStart = y * 32 * 4;
        out.set(full64x96.subarray(srcStart, srcStart + 32 * 4), dstStart);
    }
    return out;
}
