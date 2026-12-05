import { describe, expect, it } from 'vitest';
import {
    BODY_PROPORTIONS,
    FORMS,
    H,
    W,
    formKeyFor,
    isAnimated,
    isUndecidedCode,
    renderMimu,
    renderUndecided,
    undecidedTilt,
    type BuildVariant,
    type FormKey,
    type MimuPose,
} from '../../../../shared/mimu-rig';
import {
    formRig,
    presentResult,
    resultRig,
} from '../../../../shared/presentation';
import {
    BodyProportionSchema,
    type AssessmentResult,
} from '../../../../shared/contracts';

const builds: BuildVariant[] = ['slender', 'medium', 'fuller'];
const poses: MimuPose[] = ['form', 'wave', 'sit', 'stand'];
const keys = Object.keys(FORMS) as FormKey[];
const codeOf = (key: FormKey) =>
    key === 'unassigned' ? null : FORMS[key].code;

function bounds(pixels: Uint8ClampedArray) {
    let top = H,
        bottom = -1,
        left = W,
        right = -1,
        opaque = 0;
    for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++)
            if (pixels[(y * W + x) * 4 + 3] > 0) {
                opaque++;
                top = Math.min(top, y);
                bottom = Math.max(bottom, y);
                left = Math.min(left, x);
                right = Math.max(right, x);
            }
    return { top, bottom, left, right, opaque };
}

describe('Mimu pixel doll rig', () => {
    it('draws every form, build, proportion and pose inside the 64×96 grid', () => {
        let renders = 0;
        for (const key of keys)
            for (const build of builds)
                for (const proportion of BODY_PROPORTIONS)
                    for (const pose of poses) {
                        const pixels = renderMimu({
                            code: codeOf(key),
                            build,
                            proportion,
                            pose,
                        });
                        const box = bounds(pixels);
                        expect(pixels).toHaveLength(W * H * 4);
                        expect(box.opaque).toBeGreaterThan(400);
                        expect(box.top).toBeGreaterThan(0);
                        expect(box.left).toBeGreaterThan(0);
                        expect(box.right).toBeLessThan(W - 1);
                        expect(box.bottom).toBeLessThan(H - 1);
                        renders++;
                    }
        expect(renders).toBe(17 * 3 * 5 * 4);
    }, 60_000);

    it('draws the same still every time and rests each form on its ground row', () => {
        for (const key of keys) {
            const drawing = { code: codeOf(key), build: 'fuller' as const };
            expect(renderMimu(drawing)).toEqual(renderMimu(drawing));
            const bottom = bounds(renderMimu(drawing)).bottom;
            expect(bottom).toBeGreaterThanOrEqual(86);
            expect(bottom).toBeLessThanOrEqual(93);
        }
        expect(bounds(renderMimu({ code: null })).bottom).toBe(90);
    });

    it('offers the same body proportions that preferences accept', () => {
        expect(BODY_PROPORTIONS).toEqual(BodyProportionSchema.options);
    });

    it('maps weekly codes to forms and animates only moving forms', () => {
        expect(formKeyFor('rpce')).toBe('sunny');
        expect(formKeyFor('SLTD')).toBe('stormy');
        expect(formKeyFor(null)).toBe('unassigned');
        expect(formKeyFor('XXXX')).toBe('unassigned');
        expect(isAnimated({ code: null })).toBe(true);
        expect(isAnimated({ code: 'SPCD' })).toBe(false);
        expect(isAnimated({ code: 'SPCD', pose: 'wave' })).toBe(true);
    });

    it('changes the drawing between animation frames', () => {
        const drawing = { code: 'SPCE', pose: 'wave' as const };
        const frames = [1, 1.2, 1.4, 1.6].map((t) =>
            renderMimu(drawing, t).join(),
        );
        expect(new Set(frames).size).toBeGreaterThan(1);
    });
});

describe('Mimu rig descriptors', () => {
    const legacy = {
        code: 'RPCD',
        name: 'Cozy Mimu',
        body: { variant: 'fuller' },
        artwork: {
            url: '/media/v2/rpcd-fuller.png',
            width: 1024,
            height: 1536,
            alt: 'Cozy Mimu sits — fuller build.',
        },
    } as unknown as AssessmentResult;

    it('draws saved weeks from their own code and build', () => {
        expect(resultRig(legacy)).toEqual({
            code: 'RPCD',
            build: 'fuller',
            alt: 'Cozy Mimu sits - fuller build.',
        });
        expect(
            resultRig({
                ...legacy,
                code: null,
                artwork: undefined,
                name: 'Your Mimu this week',
            }),
        ).toEqual({
            code: null,
            build: 'fuller',
            alt: 'Your Mimu this week',
        });
    });

    it('adds the rig and drops the legacy sprite when a saved week is presented', () => {
        const presented = presentResult({
            ...legacy,
            description: '',
            disclosure: '',
            dimensions: [],
            categories: [],
            contextDimensions: [],
        } as AssessmentResult);
        expect(presented.rig?.code).toBe('RPCD');
        expect(presented.artwork).toBeUndefined();
    });

    it('uses the catalog rig or falls back to the medium build', () => {
        expect(
            formRig({
                code: 'SPCE',
                name: 'Firefly Mimu',
                description: '',
                traits: [],
            }),
        ).toEqual({ code: 'SPCE', build: 'medium', alt: 'Firefly Mimu' });
    });
});

/** A small FNV-1a hash of rendered pixels, to pin the full forms. */
function pixelHash(parts: Uint8ClampedArray[]): string {
    let h = 0x811c9dc5;
    for (const part of parts)
        for (let i = 0; i < part.length; i++) {
            h ^= part[i]!;
            h = Math.imul(h, 0x01000193) >>> 0;
        }
    return h.toString(16).padStart(8, '0');
}

/** Returns the opaque runs on one row as [start, end] pairs. */
function runs(pixels: Uint8ClampedArray, y: number): [number, number][] {
    const found: [number, number][] = [];
    let start = -1;
    for (let x = 0; x <= W; x++) {
        const solid = x < W && pixels[(y * W + x) * 4 + 3]! > 0;
        if (solid && start < 0) start = x;
        if (!solid && start >= 0) {
            found.push([start, x - 1]);
            start = -1;
        }
    }
    return found;
}

const shapeCodes: string[] = [];
for (const r of 'RS?')
    for (const f of 'PL?')
        for (const p of 'CT?')
            for (const e of 'ED?') shapeCodes.push(r + f + p + e);

describe('undecided shape codes', () => {
    it('draws all 81 shape codes inside the 64×96 grid', () => {
        expect(shapeCodes).toHaveLength(81);
        for (const code of shapeCodes) {
            const still = renderMimu({ code });
            const moving = renderMimu({ code }, 1.5);
            for (const pixels of [still, moving]) {
                const box = bounds(pixels);
                expect(box.opaque, code).toBeGreaterThan(400);
                expect(box.top).toBeGreaterThan(0);
                expect(box.bottom).toBeLessThan(H - 1);
            }
        }
    });

    it('draws the 16 full forms and the slime exactly as before', () => {
        const before: Record<string, string> = {
            RPCE: '6b0661a5',
            RPCD: '2d179ee1',
            RPTE: 'bd1ab001',
            RPTD: '82e393e5',
            RLCE: 'ed616b09',
            RLCD: '41f6e83d',
            RLTE: 'ce7ca281',
            RLTD: 'da92b301',
            SPCE: '976bf0a2',
            SPCD: '2bc027c5',
            SPTE: 'd2105bed',
            SPTD: '5e2204e5',
            SLCE: '8a4222bd',
            SLCD: '1c43eee5',
            SLTE: '6cb50ff1',
            SLTD: '446cfb8d',
        };
        for (const [code, hash] of Object.entries(before)) {
            expect(isUndecidedCode(code)).toBe(false);
            const parts = builds.flatMap((build) => [
                renderMimu({ code, build }),
                renderMimu({ code, build }, 2.3),
            ]);
            expect(pixelHash(parts), code).toBe(hash);
        }
        expect(
            pixelHash([
                renderMimu({ code: null }),
                renderMimu({ code: null }, 2.3),
            ]),
        ).toBe('039d8325');
    });

    it('tilts the head whenever a letter is undecided', () => {
        expect(undecidedTilt('RPCE')).toBe(0);
        for (const code of shapeCodes.filter((c) => c.includes('?'))) {
            const open = [...code].filter((c) => c === '?').length;
            expect(undecidedTilt(code), code).toBe(open === 1 ? 12 : 15);
            expect(isUndecidedCode(code)).toBe(true);
            expect(formKeyFor(code)).toBe('unassigned');
        }
        expect(isUndecidedCode('R?')).toBe(false);
        expect(isUndecidedCode('X???')).toBe(false);
        expect(isUndecidedCode(null)).toBe(false);
    });

    it('draws two melting legs over a floor puddle when Energy is open', () => {
        for (const code of ['RPC?', 'S?T?', '?L??', '????']) {
            const pixels = renderMimu({ code });
            const puddle = runs(pixels, 87);
            expect(puddle.length, code).toBe(1);
            expect(puddle[0]![1] - puddle[0]![0], code).toBeGreaterThan(30);
            expect(runs(pixels, 80).length, code).toBeGreaterThanOrEqual(2);
        }
        const standing = renderMimu({ code: 'RPC?' });
        const decided = renderMimu({ code: 'R?CE' });
        expect(runs(decided, 87).every(([a, b]) => b - a < 20)).toBe(true);
        expect(
            runs(standing, 87)[0]![1] - runs(standing, 87)[0]![0],
        ).toBeGreaterThan(30);
    });

    it('animates undecided codes and draws one still frame for reduced motion', () => {
        for (const code of ['R?CE', 'RP??', '?L??', '????']) {
            expect(isAnimated({ code })).toBe(true);
            expect(renderMimu({ code })).toEqual(
                renderUndecided(code, 7, true),
            );
            expect(renderUndecided(code, 3, true)).toEqual(
                renderUndecided(code, 9, true),
            );
            const frames = [1, 1.3, 1.6, 1.9].map((t) =>
                renderMimu({ code }, t).join(),
            );
            expect(new Set(frames).size, code).toBeGreaterThan(1);
        }
    });

    it('gives partial results an undecided rig without scores in the alt text', () => {
        const dimension = (letter: string | null) => ({
            id: 'x',
            label: 'X',
            percentage: null,
            letter,
            answered: 0,
            total: 4,
        });
        const partial = {
            code: null,
            name: 'Half formed',
            body: { variant: 'medium' },
            dimensions: [
                dimension('R'),
                dimension('P'),
                dimension(null),
                dimension(null),
            ],
        } as unknown as AssessmentResult;
        expect(resultRig(partial)).toEqual({
            code: 'RP??',
            build: 'medium',
            alt: 'Half formed Mimu tilts its head, with 2 of 4 letters still open.',
        });
        expect(resultRig({ ...partial, shapeCode: '????' }).code).toBe('????');
    });
});
