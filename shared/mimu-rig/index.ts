import {
    BUILD,
    FORMS,
    GROUND,
    H,
    NEUTRAL,
    PROPS,
    SIT_PRESET,
    W,
    buildRig,
    renderPixelRGBA,
} from './engine.ts';
import {
    COSMETICS,
    COSMETIC_BY_ID,
    COSMETICS_BY_SLOT,
    applyCosmetics,
    buildCosmeticIconRig,
    cropIcon32,
    type CosmeticSelection,
} from './cosmetics.ts';
import { FITTED } from './poses.ts';
import {
    UNDECIDED_FRAMES,
    isUndecidedCode,
    renderUndecided,
    undecidedTilt,
} from './undecided.ts';
import type { BodyProportion, BuildVariant, FormKey, Pose } from './types.ts';

export { BUILD, FORMS, GROUND, H, PROPS, W, buildRig, renderPixelRGBA };
export { UNDECIDED_FRAMES, isUndecidedCode, renderUndecided, undecidedTilt };
export {
    COSMETICS,
    COSMETIC_BY_ID,
    COSMETICS_BY_SLOT,
    applyCosmetics,
    buildCosmeticIconRig,
    cropIcon32,
};
export type { CosmeticSelection };
export type * from './types.ts';

export type MimuPose = 'form' | 'wave' | 'sit' | 'stand';

export const BODY_PROPORTIONS = Object.keys(PROPS) as BodyProportion[];

/** Frames per second for blinking, waving and the slime keyframes. */
export const MIMU_FPS = 7;

const FORM_BY_CODE = Object.fromEntries(
    Object.entries(FORMS)
        .filter(([key]) => key !== 'unassigned')
        .map(([key, form]) => [form.code, key as FormKey]),
) as Record<string, FormKey>;

/** Returns the rig form for a weekly form code, or `unassigned`. */
export function formKeyFor(code: string | null | undefined): FormKey {
    return (code && FORM_BY_CODE[code.toUpperCase()]) || 'unassigned';
}

const UNASSIGNED_POSE: Pose = { legA: 0, knee: 0, sit: 0 };
const UNASSIGNED_GROUND_ROW = 90;
/** The slime keyframes keep their base on this row in every frame. */
const UNASSIGNED_BASE_ROW = 73;

const PRESETS: Record<Exclude<MimuPose, 'form'>, Pose> = {
    wave: {
        aL: 34,
        eL: 10,
        aR: 54,
        eR: -78,
        openR: 1,
        zR: 4,
        legA: 12,
        knee: 3,
        thigh: 7.4,
        shin: 6.8,
        footOutL: 0.85,
        footOutR: 0.85,
        wave: 1,
        waveSide: 1,
    },
    sit: { ...SIT_PRESET },
    stand: {
        aL: 16,
        eL: 4,
        aR: 16,
        eR: 4,
        legA: 8,
        knee: 2,
        thigh: 7.4,
        shin: 6.8,
        footOutL: 0.75,
        footOutR: 0.75,
    },
};

/** Returns the full pose for a form, from its fitted pose or a preset. */
export function poseFor(key: FormKey, pose: MimuPose = 'form'): Pose {
    if (pose !== 'form') return { ...NEUTRAL, ...PRESETS[pose] };
    const fitted = FITTED[key];
    return { ...NEUTRAL, ...(fitted ? fitted.pose : UNASSIGNED_POSE) };
}

/** Returns the row the form's lowest point rests on. */
export function groundFor(key: FormKey, pose: MimuPose = 'form'): number {
    if (pose !== 'form') return GROUND;
    return (FITTED[key]?.gy ?? UNASSIGNED_GROUND_ROW) + 0.5;
}

export interface MimuDrawing {
    /** A full form code, a shape code with `?` letters, or null. */
    code: string | null;
    build?: BuildVariant;
    proportion?: BodyProportion;
    pose?: MimuPose;
    /** Camp Pack items by slot. Undecided shapes draw without them for now. */
    outfit?: CosmeticSelection | null;
}

/** Returns whether the form moves when animation is allowed. */
export function isAnimated({ code, pose = 'form' }: MimuDrawing): boolean {
    if (isUndecidedCode(code)) return true;
    const key = formKeyFor(code);
    const form = FORMS[key];
    return !!form.blinkable || !!form.floating || !!poseFor(key, pose).wave;
}

/** Returns the animation frame index for a time in seconds. */
export function frameAt(seconds: number): number {
    return Math.floor(seconds * MIMU_FPS);
}

/**
 * Draws one 64×96 RGBA frame. Without `seconds` it draws the still: eyes
 * open, no wave and no bob, at the form's own ground row. Shape codes with
 * undecided letters draw their own tilted, melting body.
 */
export function renderMimu(
    drawing: MimuDrawing,
    seconds?: number,
    out = new Uint8ClampedArray(W * H * 4),
): Uint8ClampedArray {
    if (isUndecidedCode(drawing.code))
        return renderUndecided(
            drawing.code!,
            seconds === undefined ? 0 : frameAt(seconds),
            seconds === undefined,
            out,
        );
    const key = formKeyFor(drawing.code);
    const form = FORMS[key];
    const pose = drawing.pose ?? 'form';
    const still = seconds === undefined;
    const base = poseFor(key, pose);
    const t = still ? 1 : seconds;
    const bob =
        still || base.sit || form.floating
            ? 0
            : Math.round(Math.sin(t * 2.2) * 0.45);
    const rig = buildRig(
        still ? { ...base, wave: 0, bob: 0 } : { ...base, bob },
        key,
        BUILD[drawing.build ?? 'medium'],
        {},
        t,
        {
            snap: true,
            prop: drawing.proportion ?? 'original',
            headsize: 'drawn',
            ground: groundFor(key, pose),
            staticPose: still,
            cosmetics: drawing.outfit
                ? (rig) =>
                      applyCosmetics(rig, drawing.outfit!, {
                          bf: BUILD[drawing.build ?? 'medium'],
                      })
                : undefined,
        },
    );
    renderPixelRGBA(rig, out);
    if (key === 'unassigned') {
        // Move the slime down so it rests on the same ground as the forms.
        const shift = (UNASSIGNED_GROUND_ROW - UNASSIGNED_BASE_ROW) * W * 4;
        out.copyWithin(shift, 0, out.length - shift);
        out.fill(0, 0, shift);
    }
    return out;
}
