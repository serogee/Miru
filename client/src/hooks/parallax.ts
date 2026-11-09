type Point = [number, number];
interface Bounds {
    left: number;
    right: number;
    top: number;
    bottom: number;
}
interface ReflectionGeometry {
    fire: DOMRect;
    water: DOMRect;
    frame: DOMRect;
    window: DOMRect;
}

/** Intersect the light's footprint with the reference pond's inner waterline. */
export function clippedWaterArea(outline: Point[], bounds: Bounds): number {
    let points = outline;
    const edges: [0 | 1, number, number][] = [
        [0, bounds.left, 1],
        [0, bounds.right, -1],
        [1, bounds.top, 1],
        [1, bounds.bottom, -1],
    ];
    for (const [axis, edge, sign] of edges) {
        const output: Point[] = [];
        for (let i = 0; i < points.length; i++) {
            const a = points[i],
                b = points[(i + 1) % points.length];
            const insideA = (a[axis] - edge) * sign >= 0;
            const insideB = (b[axis] - edge) * sign >= 0;
            if (insideA) output.push(a);
            if (insideA !== insideB) {
                const t = (edge - a[axis]) / (b[axis] - a[axis]);
                output.push([
                    a[0] + t * (b[0] - a[0]),
                    a[1] + t * (b[1] - a[1]),
                ]);
            }
        }
        points = output;
        if (!points.length) return 0;
    }
    return (
        Math.abs(
            points.reduce((sum, a, i) => {
                const b = points[(i + 1) % points.length];
                return sum + a[0] * b[1] - b[0] * a[1];
            }, 0),
        ) / 2
    );
}

/** Port of v2/parallax.js. All queries and initialization state belong to this hero. */
export function createParallaxController(hero: HTMLElement): () => void {
    const document = hero.ownerDocument;
    const view = document.defaultView!;
    const query = <T extends HTMLElement = HTMLElement>(selector: string) =>
        hero.querySelector<T>(selector);
    const staticMode = new URLSearchParams(view.location.search).has('static');
    const layers = [...hero.querySelectorAll<HTMLElement>('[data-depth]')];
    const reduced = view.matchMedia('(prefers-reduced-motion: reduce)');
    const desktop = view.matchMedia('(min-width:761px)');
    const fireReflection = query<HTMLImageElement>('.fire-reflection');
    const fireWindow = query('.fire-reflection-window');
    const fireSource = query('.fire-source-anchor');
    const fireWater = query('.fire-water-anchor');
    const scene = query('.camp-scene');
    const world = query('.hero-world');
    const pond = query('.pond-insert');
    const frontGrass = query('.grass-band-6');
    const bubble = query('.speech-bubble');
    const copy = query('.hero-copy');
    const heroButtons = [
        ...hero.querySelectorAll<HTMLElement>(
            '.hero-actions button,.hero-actions a',
        ),
    ];
    const campLayer = layers.find((layer) => layer.dataset.depth === 'camp');
    const waterOutline: Point[] = (fireWindow?.dataset.waterOutline || '')
        .split(' ')
        .filter(Boolean)
        .map((pair) => {
            const [x, y] = pair.split(',').map(Number);
            return [x, y];
        });
    let sceneDrop =
        Number.parseFloat(hero.style.getPropertyValue('--scene-drop')) || 0;
    let grassTailRoom =
        Number.parseFloat(hero.style.getPropertyValue('--grass-tail-room')) ||
        0;
    let geometry: ReflectionGeometry | null = null;
    let dirty = true,
        visible = true,
        heroTop = 0,
        disposed = false;
    let frame: number | null = null,
        revealFrame: number | null = null;

    hero.classList.add('scene-initializing');
    if (fireWindow)
        fireWindow.style.clipPath = `polygon(${waterOutline.map(([x, y]) => `${(x / 1987) * 100}% ${(y / 791) * 100}%`).join(',')})`;

    function updateFireReflection() {
        if (!geometry || !fireReflection || !fireWindow) return;
        const { fire, water, frame, window } = geometry;
        if (!frame.width || !window.width) return;
        const nearby =
            Math.hypot(fire.x - water.x, fire.y - water.y) / frame.width <=
            0.16;
        // The source glint's axis is x=447 in its 1988px canvas.
        const offset = fire.x - (window.left + (window.width * 447) / 1988);
        fireWindow.style.setProperty('--fire-glare-x', `${offset}px`);
        const shift = (offset / window.width) * 1987,
            ratio = 1987 / 1988;
        const overlap =
            clippedWaterArea(waterOutline, {
                left: 364 * ratio + shift,
                right: 518 * ratio + shift,
                top: 482 * ratio,
                bottom: 644 * ratio,
            }) > 1;
        fireReflection.hidden = !(nearby && overlap);
        fireReflection.dataset.proximity = nearby ? 'near' : 'far';
        fireReflection.dataset.waterOverlap = String(overlap);
    }

    function placeScene() {
        if (!bubble || !heroButtons.length) return;
        const bounds = bubble.getBoundingClientRect();
        // Remove the current drop and scroll motion when comparing resting positions.
        const motion =
            Number.parseFloat(
                campLayer?.style.getPropertyValue('--parallax-y') || '',
            ) || 0;
        const bubbleTop = bounds.top - sceneDrop - motion;
        let nextDrop = 0;
        for (const button of heroButtons) {
            const box = button.getBoundingClientRect();
            if (bounds.left < box.right && bounds.right > box.left) {
                nextDrop = Math.max(
                    nextDrop,
                    Math.ceil(box.bottom + 24 - bubbleTop),
                );
            }
        }
        if (nextDrop !== sceneDrop) {
            sceneDrop = nextDrop;
            hero.style.setProperty('--scene-drop', `${sceneDrop}px`);
        }
    }

    function measure() {
        placeScene();
        const heroBounds = hero.getBoundingClientRect();
        heroTop = heroBounds.top + view.scrollY;
        // Extra foreground space must not change the original layer registration.
        const registrationHeight = Math.max(
            0,
            heroBounds.height - (desktop.matches ? grassTailRoom : 0),
        );
        let largestLift = 24;
        for (const layer of layers) {
            const endSpeed = Number(layer.dataset.endSpeed);
            if (!Number.isFinite(endSpeed)) continue;
            const lift = desktop.matches
                ? 24 +
                  (endSpeed - Number(layer.dataset.speed)) * registrationHeight
                : 24;
            layer.style.setProperty('--grass-lift', `${lift}px`);
            largestLift = Math.max(largestLift, lift);
        }
        if (desktop.matches && world && pond) {
            const pondBounds = pond.getBoundingClientRect(),
                worldBounds = world.getBoundingClientRect();
            const motion =
                Number.parseFloat(
                    campLayer?.style.getPropertyValue('--parallax-y') || '',
                ) || 0;
            const waterBottom =
                pondBounds.top +
                (pondBounds.height * 684) / 791 -
                worldBounds.top -
                motion;
            world.style.setProperty(
                '--camp-grass-anchor',
                `${waterBottom + 40 + largestLift}px`,
            );
        }
        const nextTailRoom =
            desktop.matches &&
            frontGrass &&
            heroBounds.width &&
            registrationHeight
                ? Math.max(
                      0,
                      Math.ceil(
                          frontGrass.getBoundingClientRect().bottom -
                              heroBounds.top -
                              registrationHeight +
                              2,
                      ),
                  )
                : 0;
        if (nextTailRoom !== grassTailRoom) {
            grassTailRoom = nextTailRoom;
            hero.style.setProperty('--grass-tail-room', `${grassTailRoom}px`);
        }
        if (fireSource && fireWater && scene && fireWindow)
            geometry = {
                fire: fireSource.getBoundingClientRect(),
                water: fireWater.getBoundingClientRect(),
                frame: scene.getBoundingClientRect(),
                window: fireWindow.getBoundingClientRect(),
            };
        updateFireReflection();
        dirty = false;
    }

    function render(force = false) {
        if (disposed || (!visible && !force)) return;
        if (dirty) measure();
        const distance = Math.max(0, view.scrollY - heroTop);
        const enabled = !reduced.matches && !staticMode;
        for (const layer of layers) {
            const speed = Number(layer.dataset.speed);
            if (speed !== 1)
                layer.style.setProperty(
                    '--parallax-y',
                    `${enabled ? distance * (1 - speed) : 0}px`,
                );
        }
    }

    function schedule() {
        if (!disposed && visible && frame === null)
            frame = view.requestAnimationFrame(() => {
                frame = null;
                render();
            });
    }
    function invalidate() {
        if (!disposed) {
            dirty = true;
            schedule();
        }
    }
    function onPageShow() {
        invalidate();
    }
    function onMotionChange() {
        if (reduced.matches)
            for (const layer of layers)
                layer.style.setProperty('--parallax-y', '0px');
        schedule();
    }

    view.addEventListener('scroll', schedule, { passive: true });
    view.addEventListener('resize', invalidate);
    view.addEventListener('load', invalidate);
    view.addEventListener('pageshow', onPageShow);
    hero.addEventListener('load', invalidate, true);
    desktop.addEventListener('change', invalidate);
    reduced.addEventListener('change', onMotionChange);
    const intersection =
        typeof IntersectionObserver === 'undefined'
            ? null
            : new IntersectionObserver((entries) => {
                  if (disposed) return;
                  visible = entries[0].isIntersecting;
                  if (visible) invalidate();
              });
    intersection?.observe(hero);
    const layout =
        typeof ResizeObserver === 'undefined'
            ? null
            : new ResizeObserver(invalidate);
    layout?.observe(hero);
    if (copy) layout?.observe(copy);
    if (bubble) layout?.observe(bubble);

    render();
    const artwork = [
        ...hero.querySelectorAll<HTMLImageElement>('.hero-world img'),
    ];
    // allSettled ensures failed image decoding still reveals the measured scene.
    void Promise.allSettled([
        document.fonts?.ready,
        ...artwork.map((img) => img.decode?.()),
    ]).then(() => {
        if (disposed) return;
        dirty = true;
        render(true);
        revealFrame = view.requestAnimationFrame(() => {
            revealFrame = null;
            if (disposed) return;
            dirty = true;
            render(true);
            hero.classList.remove('scene-initializing');
        });
    });

    return () => {
        disposed = true;
        view.removeEventListener('scroll', schedule);
        view.removeEventListener('resize', invalidate);
        view.removeEventListener('load', invalidate);
        view.removeEventListener('pageshow', onPageShow);
        hero.removeEventListener('load', invalidate, true);
        desktop.removeEventListener('change', invalidate);
        reduced.removeEventListener('change', onMotionChange);
        intersection?.disconnect();
        layout?.disconnect();
        if (frame !== null) view.cancelAnimationFrame(frame);
        if (revealFrame !== null) view.cancelAnimationFrame(revealFrame);
    };
}
