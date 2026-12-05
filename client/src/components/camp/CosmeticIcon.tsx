import {
    COSMETIC_BY_ID,
    buildCosmeticIconRig,
    cropIcon32,
    renderPixelRGBA,
} from '../../../../shared/mimu-rig';

const icons = new Map<string, string>();

/** Draws a Camp Pack item as a 32×32 icon once, then reuses it. */
function iconFor(id: string): string {
    const cached = icons.get(id);
    if (cached !== undefined) return cached;
    const item = COSMETIC_BY_ID[id];
    let url = '';
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const context = canvas.getContext('2d');
    if (item && context) {
        const full = renderPixelRGBA(buildCosmeticIconRig(item));
        const image = context.createImageData(32, 32);
        image.data.set(cropIcon32(full));
        context.putImageData(image, 0, 0);
        url = canvas.toDataURL('image/png');
    }
    icons.set(id, url);
    return url;
}

export function CosmeticIcon({
    id,
    className = '',
}: {
    id: string;
    className?: string;
}) {
    const src = iconFor(id);
    if (!src) return <span className={className} aria-hidden="true" />;
    return (
        <img
            src={src}
            width={32}
            height={32}
            alt=""
            draggable={false}
            className={`[image-rendering:pixelated] ${className}`}
        />
    );
}
