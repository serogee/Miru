import { describe, expect, it } from 'vitest';
import {
    BODY_PROPORTIONS,
    FORMS,
    H,
    W,
    formKeyFor,
    isAnimated,
    renderMimu,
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
