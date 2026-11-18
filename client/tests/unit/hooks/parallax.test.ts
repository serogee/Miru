import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    clippedWaterArea,
    createParallaxController,
} from '../../../src/hooks/parallax';

const cleanups: (() => void)[] = [];
afterEach(() => {
    cleanups.splice(0).forEach((cleanup) => cleanup());
    vi.unstubAllGlobals();
});

function setup({
    reduced = false,
    desktop = true,
    search = '',
    pendingFonts = false,
    reflection = false,
    foreground = false,
} = {}) {
    const frames = new Map<number, FrameRequestCallback>();
    let frameId = 0,
        fontReady!: () => void;
    const fonts = pendingFonts
        ? new Promise<void>((resolve) => {
              fontReady = resolve;
          })
        : Promise.resolve();
    const view = Object.assign(new EventTarget(), {
        scrollY: 100,
        location: { search },
        requestAnimationFrame: vi.fn((callback: FrameRequestCallback) => {
            frames.set(++frameId, callback);
            return frameId;
        }),
        cancelAnimationFrame: vi.fn((id: number) => {
            frames.delete(id);
        }),
        matchMedia: (query: string) =>
            query.includes('min-width') ? width : motion,
    });
    const motion = Object.assign(new EventTarget(), { matches: reduced });
    const width = Object.assign(new EventTarget(), { matches: desktop });
    function element(
        dataset: Record<string, string> = {},
        x = 0,
        y = 0,
        w = 100,
        h = 100,
    ) {
        const properties = new Map<string, string>();
        const classes = new Set<string>();
        return Object.assign(new EventTarget(), {
            dataset,
            hidden: true,
            style: {
                clipPath: '',
                setProperty: vi.fn((key: string, value: string) =>
                    properties.set(key, value),
                ),
                getPropertyValue: (key: string) => properties.get(key) || '',
            },
            classList: {
                add: (name: string) => classes.add(name),
                remove: (name: string) => classes.delete(name),
                contains: (name: string) => classes.has(name),
            },
            getBoundingClientRect: vi.fn(() => ({
                x,
                y: y - view.scrollY,
                left: x,
                right: x + w,
                top: y - view.scrollY,
                bottom: y + h - view.scrollY,
                width: w,
                height: h,
            })),
        });
    }
    const far = element({ depth: 'far', speed: '.22' });
    const camp = element({ depth: 'camp', speed: '.5' });
    const grass = element({ depth: 'grass1', speed: '.78', endSpeed: '.86' });
    const front = element({ depth: 'grass6', speed: '1' });
    const hero = Object.assign(element({}, 0, 0, 1440, 1000), {
        ownerDocument: { defaultView: view, fonts: { ready: fonts } },
    });
    const frontGrass = element({}, 0, 1000, 1800, 400);
    if (foreground) {
        hero.getBoundingClientRect.mockImplementation(() => {
            const extra = width.matches
                ? Number.parseFloat(
                      hero.style.getPropertyValue('--grass-tail-room'),
                  ) || 0
                : 0;
            return {
                x: 0,
                y: -view.scrollY,
                left: 0,
                right: 1440,
                top: -view.scrollY,
                bottom: 1000 + extra - view.scrollY,
                width: 1440,
                height: 1000 + extra,
            };
        });
    }
    const world = element(),
        pond = element({}, 0, 500, 500, 200);
    const fire = element({}, 225, 500, 0, 0),
        water = element({}, 225, 550, 0, 0);
    const fireWindow = element(
        { waterOutline: '0,0 1987,0 1987,791 0,791' },
        0,
        0,
        1000,
        400,
    );
    const fireReflection = element();
    const queries: Record<string, unknown> = {
        '.hero-world': world,
        '.pond-insert': pond,
    };
    if (foreground) queries['.grass-band-6'] = frontGrass;
    if (reflection)
        Object.assign(queries, {
            '.fire-source-anchor': fire,
            '.fire-water-anchor': water,
            '.fire-reflection-window': fireWindow,
            '.fire-reflection': fireReflection,
            '.camp-scene': element({}, 0, 0, 1000, 600),
        });
    const root = Object.assign(hero, {
        querySelector: (selector: string) => queries[selector] ?? null,
        querySelectorAll: (selector: string) =>
            selector === '[data-depth]'
                ? [far, camp, grass, front]
                : selector === '.hero-world img'
                  ? [
                        { decode: () => Promise.resolve() },
                        {
                            decode: () =>
                                Promise.reject(new Error('Failed decode')),
                        },
                    ]
                  : [],
    });
    let intersect!: IntersectionObserverCallback;
    const intersectionDisconnect = vi.fn(),
        resizeDisconnect = vi.fn();
    vi.stubGlobal(
        'IntersectionObserver',
        class {
            constructor(callback: IntersectionObserverCallback) {
                intersect = callback;
            }
            observe() {}
            disconnect = intersectionDisconnect;
        },
    );
    vi.stubGlobal(
        'ResizeObserver',
        class {
            observe() {}
            disconnect = resizeDisconnect;
        },
    );
    const start = () => {
        const cleanup = createParallaxController(
            root as unknown as HTMLElement,
        );
        cleanups.push(cleanup);
        return cleanup;
    };
    const cleanup = start();
    const flush = () => {
        const queued = [...frames.values()];
        frames.clear();
        queued.forEach((callback) => callback(0));
    };
    const settle = async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
        flush();
    };
    const visible = (isIntersecting: boolean) =>
        intersect(
            [{ isIntersecting } as IntersectionObserverEntry],
            {} as IntersectionObserver,
        );
    return {
        root,
        view,
        motion,
        width,
        far,
        camp,
        grass,
        front,
        frontGrass,
        world,
        fire,
        fireReflection,
        fireWindow,
        frames,
        start,
        cleanup,
        flush,
        settle,
        visible,
        fontReady,
        intersectionDisconnect,
        resizeDisconnect,
    };
}

describe('reference parallax behavior', () => {
    it('reserves the full foreground without moving its original registration or measuring on scroll', async () => {
        const s = setup({ foreground: true });
        await s.settle();
        expect(s.root.style.getPropertyValue('--grass-tail-room')).toBe(
            '402px',
        );
        expect(
            Number.parseFloat(s.grass.style.getPropertyValue('--grass-lift')),
        ).toBeCloseTo(104, 8);
        const reads = s.frontGrass.getBoundingClientRect.mock.calls.length;
        s.view.scrollY = 500;
        s.view.dispatchEvent(new Event('scroll'));
        s.flush();
        expect(s.frontGrass.getBoundingClientRect.mock.calls.length).toBe(
            reads,
        );
        s.view.dispatchEvent(new Event('resize'));
        s.flush();
        expect(s.root.getBoundingClientRect().height).toBe(1402);
        expect(s.root.style.getPropertyValue('--grass-tail-room')).toBe(
            '402px',
        );
        expect(
            Number.parseFloat(s.grass.style.getPropertyValue('--grass-lift')),
        ).toBeCloseTo(104, 8);
        s.cleanup();
        s.start();
        await s.settle();
        expect(s.root.getBoundingClientRect().height).toBe(1402);
        expect(
            Number.parseFloat(s.grass.style.getPropertyValue('--grass-lift')),
        ).toBeCloseTo(104, 8);
    });

    it('removes foreground room on mobile and when the desktop grass already fits', async () => {
        const s = setup({ foreground: true });
        await s.settle();
        s.width.matches = false;
        s.width.dispatchEvent(new Event('change'));
        s.flush();
        expect(s.root.style.getPropertyValue('--grass-tail-room')).toBe('0px');
        expect(s.root.getBoundingClientRect().height).toBe(1000);
        expect(s.grass.style.getPropertyValue('--grass-lift')).toBe('24px');
        s.frontGrass.getBoundingClientRect.mockReturnValue({
            x: 0,
            y: 100,
            left: 0,
            right: 1800,
            top: 100,
            bottom: 800,
            width: 1800,
            height: 700,
        });
        s.width.matches = true;
        s.width.dispatchEvent(new Event('change'));
        s.flush();
        expect(s.root.style.getPropertyValue('--grass-tail-room')).toBe('0px');
    });

    it('preserves depth speeds, coalesces frames, and does not measure during ordinary scrolling', async () => {
        const s = setup();
        await s.settle();
        expect(s.far.style.getPropertyValue('--parallax-y')).toBe('78px');
        expect(s.camp.style.getPropertyValue('--parallax-y')).toBe('50px');
        const reads = s.root.getBoundingClientRect.mock.calls.length;
        s.view.scrollY = 200;
        for (let i = 0; i < 10; i++) s.view.dispatchEvent(new Event('scroll'));
        expect(s.frames.size).toBe(1);
        s.flush();
        expect(s.far.style.getPropertyValue('--parallax-y')).toBe('156px');
        expect(s.root.getBoundingClientRect).toHaveBeenCalledTimes(reads);
        expect(s.front.style.getPropertyValue('--parallax-y')).toBe('');
    });

    it('keeps desktop grass registered to the pond when resizing mid-scroll', async () => {
        const s = setup();
        await s.settle();
        expect(
            parseFloat(s.grass.style.getPropertyValue('--grass-lift')),
        ).toBeCloseTo(104);
        const anchor = parseFloat(
            s.world.style.getPropertyValue('--camp-grass-anchor'),
        );
        expect(anchor).toBeCloseTo(500 + (200 * 684) / 791 - 50 + 40 + 104);
        // Model pond movement inherited from the campsite's current transform.
        s.view.scrollY = 300;
        s.view.dispatchEvent(new Event('resize'));
        s.flush();
        expect(
            parseFloat(s.world.style.getPropertyValue('--camp-grass-anchor')),
        ).toBeCloseTo(anchor);
        s.view.scrollY = 1000;
        s.view.dispatchEvent(new Event('scroll'));
        s.flush();
        expect(
            parseFloat(s.grass.style.getPropertyValue('--parallax-y')) - 104,
        ).toBeCloseTo(116);
        s.width.matches = false;
        s.width.dispatchEvent(new Event('change'));
        s.flush();
        expect(s.grass.style.getPropertyValue('--grass-lift')).toBe('24px');
    });

    it('retains mobile grass alignment and pauses offscreen', async () => {
        const s = setup({ desktop: false });
        await s.settle();
        expect(s.grass.style.getPropertyValue('--grass-lift')).toBe('24px');
        expect(
            parseFloat(s.grass.style.getPropertyValue('--parallax-y')),
        ).toBeCloseTo(22);
        s.visible(false);
        const writes = s.far.style.setProperty.mock.calls.length;
        s.view.scrollY = 250;
        s.view.dispatchEvent(new Event('scroll'));
        s.flush();
        expect(s.far.style.setProperty).toHaveBeenCalledTimes(writes);
        s.visible(true);
        s.flush();
        expect(s.far.style.getPropertyValue('--parallax-y')).toBe('195px');
    });

    it.each([{ reduced: true }, { search: '?static' }])(
        'disables motion for %j',
        async (options) => {
            const s = setup(options);
            await s.settle();
            s.view.scrollY = 300;
            s.view.dispatchEvent(new Event('scroll'));
            s.flush();
            expect(s.far.style.getPropertyValue('--parallax-y')).toBe('0px');
        },
    );

    it('responds to live reduced-motion changes even while offscreen', async () => {
        const s = setup();
        await s.settle();
        s.visible(false);
        s.motion.matches = true;
        s.motion.dispatchEvent(new Event('change'));
        expect(s.far.style.getPropertyValue('--parallax-y')).toBe('0px');
        s.motion.matches = false;
        s.motion.dispatchEvent(new Event('change'));
        s.visible(true);
        s.flush();
        expect(s.far.style.getPropertyValue('--parallax-y')).toBe('78px');
    });

    it('waits for fonts and a final frame, tolerating failed image decoding', async () => {
        const s = setup({ pendingFonts: true });
        s.flush();
        expect(s.root.classList.contains('scene-initializing')).toBe(true);
        s.fontReady();
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(s.root.classList.contains('scene-initializing')).toBe(true);
        s.flush();
        expect(s.root.classList.contains('scene-initializing')).toBe(false);
    });

    it('cancels frames, listeners, observers, and pending initialization on cleanup', async () => {
        const s = setup({ pendingFonts: true });
        s.view.dispatchEvent(new Event('scroll'));
        s.cleanup();
        expect(s.frames.size).toBe(0);
        expect(s.intersectionDisconnect).toHaveBeenCalled();
        expect(s.resizeDisconnect).toHaveBeenCalled();
        const writes = s.far.style.setProperty.mock.calls.length;
        s.view.dispatchEvent(new Event('scroll'));
        s.view.dispatchEvent(new Event('resize'));
        s.motion.matches = true;
        s.motion.dispatchEvent(new Event('change'));
        s.fontReady();
        await s.settle();
        expect(s.far.style.setProperty).toHaveBeenCalledTimes(writes);
        expect(s.root.classList.contains('scene-initializing')).toBe(true);
        // Strict Mode's setup-cleanup-setup cycle must reveal the second controller.
        s.start();
        await s.settle();
        expect(s.root.classList.contains('scene-initializing')).toBe(false);
    });

    it('clips and aligns fire glints, hiding them when the fire is too far away', async () => {
        const s = setup({ reflection: true });
        await s.settle();
        expect(s.fireWindow.style.clipPath).toContain('100% 100%');
        expect(s.fireReflection.hidden).toBe(false);
        expect(s.fireReflection.dataset.waterOverlap).toBe('true');
        s.fire.getBoundingClientRect.mockReturnValue({
            ...s.fire.getBoundingClientRect(),
            x: 900,
            left: 900,
        });
        s.view.dispatchEvent(new Event('resize'));
        s.flush();
        expect(s.fireReflection.hidden).toBe(true);
        expect(s.fireReflection.dataset.proximity).toBe('far');
    });
});

it('clips reflections to water and excludes non-overlapping land', () => {
    const pond: [number, number][] = [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
    ];
    expect(
        clippedWaterArea(pond, { left: 5, right: 15, top: 5, bottom: 15 }),
    ).toBe(25);
    expect(
        clippedWaterArea(pond, { left: 11, right: 15, top: 5, bottom: 15 }),
    ).toBe(0);
});
