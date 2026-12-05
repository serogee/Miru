import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { MimuRig, Outfit } from '../../../../shared/contracts';
import {
    H,
    W,
    frameAt,
    isAnimated,
    renderMimu,
    type BodyProportion,
    type MimuDrawing,
    type MimuPose,
} from '../../../../shared/mimu-rig';
import { useOptionalPreferences } from '../../app/Services';

const stills = new Map<string, string>();
let scratch: HTMLCanvasElement | null = null;

function paint(canvas: HTMLCanvasElement, pixels: Uint8ClampedArray) {
    const context = canvas.getContext('2d');
    if (!context) return false;
    const image = context.createImageData(W, H);
    image.data.set(pixels);
    context.putImageData(image, 0, 0);
    return true;
}

/** Returns a stable key for an outfit, or '' for Classic Mimu. */
function outfitKey(outfit: MimuDrawing['outfit']): string {
    if (!outfit) return '';
    return (['head', 'face', 'neck', 'hand'] as const)
        .map((slot) => outfit[slot] ?? '')
        .join(',');
}

/** Draws a still once per form, build, proportion, pose and outfit. */
export function mimuStill(drawing: MimuDrawing): string {
    const key = [
        drawing.code ?? 'unassigned',
        drawing.build ?? 'medium',
        drawing.proportion ?? 'original',
        drawing.pose ?? 'form',
        outfitKey(drawing.outfit),
    ].join('|');
    const cached = stills.get(key);
    if (cached !== undefined) return cached;
    scratch ??= Object.assign(document.createElement('canvas'), {
        width: W,
        height: H,
    });
    const url = paint(scratch, renderMimu(drawing))
        ? scratch.toDataURL('image/png')
        : '';
    stills.set(key, url);
    return url;
}

const reducedQuery = '(prefers-reduced-motion: reduce)';
function subscribeReduced(onChange: () => void) {
    const media = window.matchMedia?.(reducedQuery);
    media?.addEventListener('change', onChange);
    return () => media?.removeEventListener('change', onChange);
}
function prefersReduced() {
    return window.matchMedia?.(reducedQuery).matches ?? false;
}

export type MimuDollProps = {
    rig: MimuRig;
    className?: string;
    /** Animates blinking, waving and the slime when motion is allowed. */
    animated?: boolean;
    pose?: MimuPose;
    /** Defaults to the account's chosen body proportion. */
    proportion?: BodyProportion;
    /** Camp Pack items to wear. Null or missing draws Classic Mimu. */
    outfit?: Outfit | null;
};

/** Draws a Mimu with the pixel doll rig. Nothing is loaded over the network. */
export function MimuDoll({
    rig,
    className = '',
    animated = false,
    pose = 'form',
    proportion,
    outfit,
}: MimuDollProps) {
    const preferences = useOptionalPreferences();
    const systemReduced = useSyncExternalStore(
        subscribeReduced,
        prefersReduced,
        () => false,
    );
    const drawing: MimuDrawing = {
        code: rig.code,
        build: rig.build,
        proportion: proportion ?? preferences?.bodyProportion ?? 'original',
        pose,
        outfit,
    };
    const moving =
        animated &&
        !systemReduced &&
        !preferences?.reducedMotion &&
        isAnimated(drawing);
    const classes = `object-contain [image-rendering:pixelated] ${className}`;
    if (moving)
        return (
            <AnimatedMimu drawing={drawing} alt={rig.alt} className={classes} />
        );
    return (
        <img
            src={mimuStill(drawing)}
            alt={rig.alt}
            width={W}
            height={H}
            draggable={false}
            className={classes}
        />
    );
}

function AnimatedMimu({
    drawing,
    alt,
    className,
}: {
    drawing: MimuDrawing;
    alt: string;
    className: string;
}) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const [visible, setVisible] = useState(true);
    const { code, build, proportion, pose, outfit } = drawing;
    const worn = outfitKey(outfit);
    useEffect(() => {
        const node = canvas.current;
        if (!node || typeof IntersectionObserver === 'undefined') return;
        const observer = new IntersectionObserver(([entry]) =>
            setVisible(entry.isIntersecting),
        );
        observer.observe(node);
        return () => observer.disconnect();
    }, []);
    useEffect(() => {
        const node = canvas.current;
        if (!node) return;
        const current = { code, build, proportion, pose, outfit };
        const pixels = new Uint8ClampedArray(W * H * 4);
        const started = performance.now();
        let shown = -1;
        let request = 0;
        const draw = (now: number) => {
            const seconds = 1 + (now - started) / 1000;
            const frame = frameAt(seconds);
            if (frame !== shown) {
                shown = frame;
                paint(node, renderMimu(current, seconds, pixels));
            }
            request = requestAnimationFrame(draw);
        };
        paint(node, renderMimu(current, 1, pixels));
        if (visible) request = requestAnimationFrame(draw);
        return () => cancelAnimationFrame(request);
        // `worn` stands in for the outfit object, which changes identity.
    }, [code, build, proportion, pose, worn, visible]);
    return (
        <canvas
            ref={canvas}
            role="img"
            aria-label={alt}
            width={W}
            height={H}
            className={className}
        />
    );
}
