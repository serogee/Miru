// Mimu Pixel Paper Doll — Upgraded Organic SDF Rig & Glossy Gel Renderer
// Pure TypeScript with no DOM or Node APIs, so it renders identically in the
// browser and in Node. Ported from the .local/mimu-rig-pixel prototype.
import { ASSETS } from './assets.ts';
import type {
    BodyProportion,
    FormInfo,
    FormKey,
    Point,
    Pose,
    Rgb,
    Rig,
    RigOptions,
    Wear,
} from './types.ts';

export const W = 64;
export const H = 96;
export const GROUND = 90.5;
const D = Math.PI / 180;

export const PROPS: Record<BodyProportion, Record<string, any>> = {
    original: {
        name: 'Original',
        note: 'Matches the original art',
        head: 1,
        torso: 1,
        arm: 1,
        leg: 1,
        limb: 1,
    },
    chibi: {
        name: 'Chibi',
        note: 'Big head, short body',
        head: 1.14,
        torso: 0.78,
        arm: 0.82,
        leg: 0.7,
        limb: 1.06,
    },
    lanky: {
        name: 'Lanky',
        note: 'Smaller head, long limbs',
        head: 0.88,
        torso: 1.15,
        arm: 1.22,
        leg: 1.35,
        limb: 0.86,
    },
    stubby: {
        name: 'Stubby',
        note: 'Short, thick limbs',
        head: 1.0,
        torso: 0.9,
        arm: 0.86,
        leg: 0.74,
        limb: 1.25,
    },
    sprout: {
        name: 'Sprout',
        note: 'Slim body, longish legs',
        head: 1.04,
        torso: 0.94,
        arm: 0.96,
        leg: 1.06,
        limb: 0.84,
        armW: 1.02,
    },
};

export const BUILD = { slender: 0.84, medium: 1.0, fuller: 1.26 };

export const NEUTRAL = {
    // Arms: aL/aR = upper-arm angle (0=down, +=outward), eL/eR = elbow bend (forearm = a - e)
    aL: 35,
    eL: 10,
    aR: 35,
    eR: 10,
    uArmL: 1,
    fArmL: 1,
    uArmR: 1,
    fArmR: 1,
    armLen: 1,
    zL: 0,
    zR: 0,
    fistL: 0,
    fistR: 0,
    openL: 0,
    openR: 0,
    behindL: 0,
    behindR: 0,
    // Legs: legA = base thigh angle, knee = base knee bend, tL/tR & sL/sR = per-side offsets
    legA: 10,
    knee: 2,
    tL: 0,
    tR: 0,
    sL: 0,
    sR: 0,
    thigh: 7.2,
    shin: 6.8,
    thighL: 1,
    thighR: 1,
    shinL: 1,
    shinR: 1,
    lenL: 1,
    lenR: 1,
    legBulk: 1.0,
    armBulk: 1.0,
    sit: 0,
    kneeCap: 0,
    legZ: 0,
    // Feet: foot = overall scale, footL/R = toe angle, footOutL/R = horizontal flare (0=front-facing bulb, 1=outward profile)
    foot: 1.0,
    footL: 0,
    footR: 0,
    footOutL: 1,
    footOutR: 1,
    footScaleL: 1,
    footScaleR: 1,
    // Torso & perspective (articulated 3-joint spine: pelvis -> waist -> chest + shoulder/hip tilt)
    torsoH: 1.0,
    torsoW: 1.0,
    hipW: 1.0,
    hipX: 0,
    shW: 1.0,
    shrug: 0,
    lean: 0,
    waistBend: 0,
    shTilt: 0,
    hipTilt: 0,
    slouch: 0,
    drop: 0,
    bodyTurn: 0,
    // Head
    neck: 0,
    tilt: 0,
    turn: 0,
    curl: 0,
    headX: 0,
    // Layering
    legsFront: 0,
    feetFront: 0,
    legTopL: 0,
    armTopL: 0,
    armsBehindKnees: 0,
    handsOverHead: 0,
    // Animation / fine-tune
    wave: 0,
    waveSide: 1,
    bob: 0,
    stance: 0,
    kneeB: 0,
    toeL: 1,
    toeR: 1,
};

export const SIT_PRESET = {
    aL: 24,
    eL: 62,
    aR: 24,
    eR: 62,
    zL: 8,
    zR: 8,
    legA: 56,
    knee: 72,
    thigh: 4.2,
    shin: 4.5,
    legZ: 8,
    sit: 1,
    kneeCap: 1,
    torsoH: 0.72,
    torsoW: 1.06,
    legsFront: 1,
    feetFront: 1,
    foot: 1.08,
    footOutL: 0.35,
    footOutR: 0.35,
    drop: 0,
    wave: 0,
};

export const FORMS: Record<FormKey, FormInfo> = {
    unassigned: {
        name: 'Unassigned',
        code: 'NONE',
        color: '#34cafd',
        blinkable: true,
        floating: true,
        sparkle: true,
    },
    sunny: {
        name: 'Sunny',
        code: 'RPCE',
        color: '#fdd82d',
        blinkable: true,
        sparkle: true,
    },
    cozy: {
        name: 'Cozy',
        code: 'RPCD',
        color: '#fc96b0',
        blinkable: true,
        sparkle: true,
    },
    zippy: {
        name: 'Zippy',
        code: 'RPTE',
        color: '#ffe91f',
        blinkable: true,
        sparkle: true,
    },
    flicker: {
        name: 'Flicker',
        code: 'RPTD',
        color: '#f0b503',
        blinkable: true,
        sparkle: true,
    },
    ripple: {
        name: 'Ripple',
        code: 'RLCE',
        color: '#004c9c',
        blinkable: true,
        sparkle: true,
    },
    misty: {
        name: 'Misty',
        code: 'RLCD',
        color: '#9dddfd',
        blinkable: true,
        sparkle: true,
    },
    ember: {
        name: 'Ember',
        code: 'RLTE',
        color: '#e1531e',
        blinkable: true,
        sparkle: true,
    },
    rainy: {
        name: 'Rainy',
        code: 'RLTD',
        color: '#5e7c91',
        blinkable: true,
        sparkle: false,
    },
    firefly: {
        name: 'Firefly',
        code: 'SPCE',
        color: '#ff900e',
        blinkable: true,
        sparkle: true,
    },
    sleepy: {
        name: 'Sleepy',
        code: 'SPCD',
        color: '#606597',
        blinkable: false,
        sparkle: false,
    },
    sparky: {
        name: 'Sparky',
        code: 'SPTE',
        color: '#ff4803',
        blinkable: true,
        sparkle: true,
    },
    lantern: {
        name: 'Lantern',
        code: 'SPTD',
        color: '#ffffe4',
        blinkable: true,
        sparkle: false,
    },
    moonbeam: {
        name: 'Moonbeam',
        code: 'SLCE',
        color: '#bba5e8',
        blinkable: true,
        sparkle: true,
    },
    cloudy: {
        name: 'Cloudy',
        code: 'SLCD',
        color: '#a9b6c7',
        blinkable: true,
        sparkle: false,
    },
    gusty: {
        name: 'Gusty',
        code: 'SLTE',
        color: '#e8edf3',
        blinkable: true,
        sparkle: false,
    },
    stormy: {
        name: 'Stormy',
        code: 'SLTD',
        color: '#404855',
        blinkable: true,
        sparkle: true,
    },
};

// Colour utilities (for cosmetics & fallback)
function hexToHsl(hex: any) {
    const n = parseInt(hex.slice(1), 16),
        r = ((n >> 16) & 255) / 255,
        g = ((n >> 8) & 255) / 255,
        b = (n & 255) / 255;
    const mx = Math.max(r, g, b),
        mn = Math.min(r, g, b);
    let h = 0,
        s = 0;
    const l = (mx + mn) / 2;
    if (mx !== mn) {
        const d = mx - mn;
        s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
        h =
            mx === r
                ? (g - b) / d + (g < b ? 6 : 0)
                : mx === g
                  ? (b - r) / d + 2
                  : (r - g) / d + 4;
        h *= 60;
    }
    return [h, s * 100, l * 100];
}
function hslToRgb(h: any, s: any, l: any) {
    h = ((h % 360) + 360) % 360;
    s = Math.max(0, Math.min(100, s)) / 100;
    l = Math.max(0, Math.min(100, l)) / 100;
    const k = (n: any) => (n + h / 30) % 12,
        a = s * Math.min(l, 1 - l);
    const f = (n: any) =>
        l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return [
        Math.round(f(0) * 255),
        Math.round(f(8) * 255),
        Math.round(f(4) * 255),
    ];
}
const cosShadeCache: Record<string, Rgb[]> = {};
export function cosmeticShades(hex: any) {
    if (cosShadeCache[hex]) return cosShadeCache[hex];
    const [h, s, l] = hexToHsl(hex);
    const out = [
        hslToRgb(h - 10, s * 0.55, Math.max(l * 0.24, 6)),
        hslToRgb(h - 12, s + 2, Math.max(l - 26, 6)),
        hslToRgb(h - 6, s + 2, Math.max(l - 12, 10)),
        hslToRgb(h, s, l),
        hslToRgb(h + 5, Math.max(0, s - 4), Math.min(l + 18, 96)),
    ];
    return (cosShadeCache[hex] = out);
}

// ---------- SDF primitives & smooth union ----------
function smin(a: any, b: any, k: any) {
    if (k <= 0.001) return a < b ? a : b;
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
}

function sdCircle(px: any, py: any, cx: any, cy: any, r: any) {
    return Math.hypot(px - cx, py - cy) - r;
}

function sdEllipse(
    px: any,
    py: any,
    cx: any,
    cy: any,
    rx: any,
    ry: any,
    rot: any,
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
    return (k0 * (k0 - 1.0)) / k1;
}

function sdCapsule(
    px: any,
    py: any,
    x1: any,
    y1: any,
    x2: any,
    y2: any,
    r1: any,
    r2: any,
) {
    const vx = x2 - x1,
        vy = y2 - y1;
    const L2 = vx * vx + vy * vy;
    let u = 0;
    if (L2 > 1e-6)
        u = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / L2));
    const qx = x1 + vx * u,
        qy = y1 + vy * u;
    const r = r1 + (r2 - r1) * u;
    return Math.hypot(px - qx, py - qy) - r;
}

function sdBox(px: any, py: any, cx: any, cy: any, w: any, h: any, rad = 0.6) {
    const dx = Math.abs(px - cx) - (w * 0.5 - rad);
    const dy = Math.abs(py - cy) - (h * 0.5 - rad);
    return (
        Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) +
        Math.min(Math.max(dx, dy), 0) -
        rad
    );
}

function sdRing(px: any, py: any, cx: any, cy: any, r: any, th: any) {
    return Math.abs(Math.hypot(px - cx, py - cy) - r) - th * 0.5;
}

function evalPrim(pr: any, px: any, py: any) {
    if (pr.t === 'cap')
        return sdCapsule(
            px,
            py,
            pr.x1,
            pr.y1,
            pr.x2,
            pr.y2,
            pr.r,
            pr.r2 ?? pr.r,
        );
    if (pr.t === 'ell')
        return sdEllipse(px, py, pr.x, pr.y, pr.rx, pr.ry, pr.rot || 0);
    if (pr.t === 'circ') return sdCircle(px, py, pr.x, pr.y, pr.r);
    if (pr.t === 'rect')
        return sdBox(px, py, pr.x, pr.y, pr.w, pr.h, pr.rad ?? 0.6);
    if (pr.t === 'ring') return sdRing(px, py, pr.x, pr.y, pr.r, pr.th);
    return 999;
}

function evalGroupSdf(prims: any, px: any, py: any, defaultK: any) {
    let d = 999;
    for (let i = 0; i < prims.length; i++) {
        const dp = evalPrim(prims[i], px, py);
        d = i === 0 ? dp : smin(d, dp, prims[i].k ?? defaultK);
    }
    return d;
}

function primsBBox(prims: any, pad = 2.5) {
    let x0 = 64,
        y0 = 96,
        x1 = 0,
        y1 = 0;
    for (const pr of prims) {
        if (pr.t === 'cap') {
            const r = Math.max(pr.r, pr.r2 ?? pr.r) + pad;
            x0 = Math.min(x0, pr.x1 - r, pr.x2 - r);
            x1 = Math.max(x1, pr.x1 + r, pr.x2 + r);
            y0 = Math.min(y0, pr.y1 - r, pr.y2 - r);
            y1 = Math.max(y1, pr.y1 + r, pr.y2 + r);
        } else if (pr.t === 'ell') {
            const r = Math.max(pr.rx, pr.ry) + pad;
            x0 = Math.min(x0, pr.x - r);
            x1 = Math.max(x1, pr.x + r);
            y0 = Math.min(y0, pr.y - r);
            y1 = Math.max(y1, pr.y + r);
        } else if (pr.t === 'circ') {
            const r = pr.r + pad;
            x0 = Math.min(x0, pr.x - r);
            x1 = Math.max(x1, pr.x + r);
            y0 = Math.min(y0, pr.y - r);
            y1 = Math.max(y1, pr.y + r);
        }
    }
    return [x0, y0, x1, y1];
}
const inBB = (bb: any, px: any, py: any) =>
    px >= bb[0] && px <= bb[2] && py >= bb[1] && py <= bb[3];

// Structured SDF evaluation with fast per-subgroup bbox culling:
// Prevents unrelated parts (left vs right thigh, forearms/hands vs torso/thighs) from webbing together,
// while smoothly blending connected joints (neck->shoulders->upperArms and hips->thighs)!
function evalLayerSdf(layer: any, px: any, py: any) {
    if (!layer.parts)
        return evalGroupSdf(layer.prims, px, py, layer.blend || 0);
    const { torso, legL, legR, uArmL, uArmR, fArmL, fArmR, bb } = layer.parts;
    let d = inBB(bb.torso, px, py) ? evalGroupSdf(torso, px, py, 1.8) : 99;
    const dUL =
        uArmL.length && inBB(bb.uArmL, px, py)
            ? evalGroupSdf(uArmL, px, py, 1.0)
            : 99;
    const dUR =
        uArmR.length && inBB(bb.uArmR, px, py)
            ? evalGroupSdf(uArmR, px, py, 1.0)
            : 99;
    if (dUL < 99) d = smin(d, dUL, 0.65);
    if (dUR < 99) d = smin(d, dUR, 0.65);

    let dLegs = 99;
    if (legL.length && inBB(bb.legL, px, py))
        dLegs = Math.min(dLegs, evalGroupSdf(legL, px, py, 1.5));
    if (legR.length && inBB(bb.legR, px, py))
        dLegs = Math.min(dLegs, evalGroupSdf(legR, px, py, 1.5));
    if (dLegs < 99) d = smin(d, dLegs, 0.7);

    if (fArmL.length && inBB(bb.fArmL, px, py)) {
        const dFL = evalGroupSdf(fArmL, px, py, 1.1);
        d = Math.min(d, dUL < 99 ? smin(dUL, dFL, 0.9) : dFL);
    }
    if (fArmR.length && inBB(bb.fArmR, px, py)) {
        const dFR = evalGroupSdf(fArmR, px, py, 1.1);
        d = Math.min(d, dUR < 99 ? smin(dUR, dFR, 0.9) : dFR);
    }
    return d;
}

// Compute tight bounding box for an SDF layer (saves 80% of per-pixel work)
function layerBBox(layer: any) {
    let x0 = 64,
        y0 = 96,
        x1 = 0,
        y1 = 0;
    const pad = (layer.blend || 0) + 2;
    for (const pr of layer.prims) {
        if (pr.t === 'cap') {
            const r = Math.max(pr.r, pr.r2 ?? pr.r) + pad;
            x0 = Math.min(x0, pr.x1 - r, pr.x2 - r);
            x1 = Math.max(x1, pr.x1 + r, pr.x2 + r);
            y0 = Math.min(y0, pr.y1 - r, pr.y2 - r);
            y1 = Math.max(y1, pr.y1 + r, pr.y2 + r);
        } else if (pr.t === 'ell') {
            const r = Math.max(pr.rx, pr.ry) + pad;
            x0 = Math.min(x0, pr.x - r);
            x1 = Math.max(x1, pr.x + r);
            y0 = Math.min(y0, pr.y - r);
            y1 = Math.max(y1, pr.y + r);
        } else if (pr.t === 'circ') {
            const r = pr.r + pad;
            x0 = Math.min(x0, pr.x - r);
            x1 = Math.max(x1, pr.x + r);
            y0 = Math.min(y0, pr.y - r);
            y1 = Math.max(y1, pr.y + r);
        } else if (pr.t === 'rect') {
            x0 = Math.min(x0, pr.x - pr.w / 2 - pad);
            x1 = Math.max(x1, pr.x + pr.w / 2 + pad);
            y0 = Math.min(y0, pr.y - pr.h / 2 - pad);
            y1 = Math.max(y1, pr.y + pr.h / 2 + pad);
        } else if (pr.t === 'ring') {
            const r = pr.r + pr.th / 2 + pad;
            x0 = Math.min(x0, pr.x - r);
            x1 = Math.max(x1, pr.x + r);
            y0 = Math.min(y0, pr.y - r);
            y1 = Math.max(y1, pr.y + r);
        }
    }
    return [
        Math.max(0, Math.floor(x0)),
        Math.max(0, Math.floor(y0)),
        Math.min(W - 1, Math.ceil(x1)),
        Math.min(H - 1, Math.ceil(y1)),
    ];
}

// ---------- Build Rig ----------
/** Returns the lowest row a primitive reaches. */
function primBottom(pr: any): number {
    if (pr.t === 'cap') return Math.max(pr.y1 + pr.r, pr.y2 + (pr.r2 ?? pr.r));
    if (pr.t === 'ell') return pr.y + pr.ry;
    if (pr.t === 'circ') return pr.y + pr.r;
    return (pr.y || 0) + (pr.h || pr.r * 2 || 0) / 2;
}

export function buildRig(
    pIn: Pose,
    formKey: FormKey,
    bf = 1,
    wear: Wear = {},
    t = 1,
    opt: RigOptions = {},
): Rig {
    const f = FORMS[formKey];
    const fKey = formKey;
    const asset = ASSETS[fKey];
    const p = { ...NEUTRAL, ...pIn };
    if (f.floating) {
        const floating = buildFloatingRig(p, f, fKey, asset, bf, wear, t, opt);
        opt.cosmetics?.(floating);
        return floating;
    }
    const rig = buildRigRaw(p, f, fKey, asset, bf, wear, t, opt);

    // Drop rig so the lowest body/leg/foot point rests on targetGround
    const targetGround = opt.ground ?? GROUND;
    let low = -1e9;
    for (const lay of rig.layers) {
        if (lay.kind !== 'sdf') continue;
        if (!(lay.g === 'body' || lay.g.startsWith('leg'))) continue;
        for (const pr of lay.prims) {
            if (pr.t === 'ell') {
                const ext = pr.rot
                    ? Math.hypot(
                          pr.rx * Math.sin(pr.rot),
                          pr.ry * Math.cos(pr.rot),
                      )
                    : pr.ry;
                low = Math.max(low, pr.y + ext);
            } else if (pr.t === 'cap') {
                low = Math.max(low, pr.y1 + pr.r, pr.y2 + (pr.r2 ?? pr.r));
            } else if (pr.t === 'circ') {
                low = Math.max(low, pr.y + pr.r);
            }
        }
    }
    let sh = targetGround - low - (p.bob || 0);
    if (opt.snap) sh = Math.round(sh);
    const Y = (v: any) => v + sh;

    for (const lay of rig.layers) {
        if (lay.kind === 'sdf') {
            for (const pr of lay.prims) {
                if ('y' in pr) pr.y = Y(pr.y);
                if ('y1' in pr) {
                    pr.y1 = Y(pr.y1);
                    pr.y2 = Y(pr.y2);
                }
            }
            if (lay.root) lay.root = [lay.root[0], Y(lay.root[1])];
            if (lay.glints)
                lay.glints.forEach((g: any) => {
                    g.y = Y(g.y);
                });
            if (lay.parts) {
                const pt = lay.parts;
                pt.bb = {
                    torso: primsBBox(pt.torso, 2.5),
                    legL: primsBBox(pt.legL, 2.5),
                    legR: primsBBox(pt.legR, 2.5),
                    uArmL: primsBBox(pt.uArmL, 2.0),
                    uArmR: primsBBox(pt.uArmR, 2.0),
                    fArmL: primsBBox(pt.fArmL, 2.0),
                    fArmR: primsBBox(pt.fArmR, 2.0),
                };
            }
        } else if (lay.kind === 'head') {
            lay.neckY = Y(lay.neckY);
            lay.chinY = Y(lay.chinY);
        } else if (lay.kind === 'face') {
            lay.y = Y(lay.y);
            lay.neckY = Y(lay.neckY);
        }
    }
    for (const a of Object.values(rig.anchors)) a.y = Y(a.y);
    for (const j of Object.values(rig.joints)) j.y = Y(j.y);

    // Apply cosmetics after the ground drop so sitting-pose hand checks
    // (anchor.y > 74) and ground-clearance lifts see final ground coordinates.
    opt.cosmetics?.(rig);

    // Keep held items above ground when sitting. Worn hand items move
    // together so their parts stay joined.
    let heldBottom = -1e9;
    for (const lay of rig.layers) {
        if (!lay.groundClamp) continue;
        for (const pr of lay.prims)
            heldBottom = Math.max(heldBottom, primBottom(pr));
    }
    if (heldBottom > targetGround) {
        const lift = heldBottom - targetGround;
        for (const lay of rig.layers) {
            if (!lay.groundClamp) continue;
            for (const pr of lay.prims) {
                if ('y' in pr) pr.y -= lift;
                if ('y1' in pr) {
                    pr.y1 -= lift;
                    pr.y2 -= lift;
                }
            }
            lay.glints?.forEach((g: any) => {
                g.y -= lift;
            });
        }
    }
    for (const lay of rig.layers) {
        if (lay.g === 'lantern') {
            let bot = -1e9;
            for (const pr of lay.prims)
                bot = Math.max(bot, (pr.y || 0) + (pr.h || pr.r * 2 || 0) / 2);
            if (bot > targetGround) {
                const lift = bot - targetGround;
                for (const pr of lay.prims) if ('y' in pr) pr.y -= lift;
            }
        }
    }
    return rig;
}

// Animated grounded slime droplet rig for the Unassigned form (crisp integer pixel-art keyframes + bobbing mini-drop + twinkling star)
function buildFloatingRig(
    p: any,
    f: any,
    fKey: any,
    asset: any,
    bf: any,
    wear: any,
    t: any,
    opt: any,
): Rig {
    const layers: any[] = [];
    const P = PROPS[(opt.prop || 'original') as BodyProportion];
    const pal = asset.palette;
    const reduced = !!(opt && opt.reduced);
    const staticPose = !!(opt && opt.staticPose);
    const animT = reduced || staticPose ? 0 : t;

    const isWave = (p.wave || 0) > 0.5;
    const isSit = (p.sit || 0) > 0.5;

    // Crisp integer pixel-art slime keyframes (ZERO nearest-neighbor stretch distortion; bottom stays pinned at y=73!)
    const frames = asset.slimeFrames || { rest: asset.head };
    let frameKey = 'rest';
    if (!reduced && !staticPose) {
        if (isWave) {
            const seq = [
                'squish',
                'stretch1',
                'stretch3',
                'stretch3',
                'stretch1',
                'rest',
            ];
            frameKey = seq[Math.floor(animT * 6.5) % seq.length];
        } else if (isSit) {
            const seq = ['squish', 'squish', 'squish', 'rest'];
            frameKey = seq[Math.floor(animT * 2.2) % seq.length];
        } else {
            // Gentle grounded slime breath: Rest -> +1px rise -> +2px stretch -> +1px -> Rest
            const seq = [
                'rest',
                'rest',
                'stretch1',
                'stretch2',
                'stretch2',
                'stretch1',
                'rest',
            ];
            frameKey = seq[Math.floor(animT * 4.2) % seq.length];
        }
    } else if (isSit) {
        frameKey = 'squish';
    }
    const hd = frames[frameKey] || asset.head;
    const faceDy = hd.faceDy || 0;
    const topShift = hd.topShift || 0;

    const hdMode = (opt && opt.headsize) || 'drawn';
    const normK = hdMode === 'same' ? 37 / hd.width : 1.0;
    const headScale = normK * P.head * (0.94 + 0.06 * bf);
    const tilt = (p.tilt || 0) * D;
    const turn = p.turn || 0;
    const hx = hd.cx + (p.headX || 0);
    const hy = 73.0 - (p.neck || 0);

    // Main grounded slime droplet (1:1 crisp keyframe at Original scale — zero distortion!)
    layers.push({
        kind: 'head',
        g: 'head',
        fKey,
        pal,
        cheek: asset.cheek,
        hd,
        neckX: hx,
        neckY: hy,
        chinY: hy,
        scale: headScale,
        tilt,
        curl: p.curl || 0,
        rank: 3.0,
    });

    // Dynamic face: blinks naturally, happy ^ ^ eyes on Wave stretch peak, shifts cleanly by integer faceDy
    const happyEyes =
        isWave && !reduced && !staticPose && frameKey === 'stretch3';
    const blink = !happyEyes && f.blinkable && t % 4.2 < 0.14;
    layers.push({
        kind: 'face',
        g: 'face',
        fKey,
        pal,
        hd,
        face: asset.face,
        x: hx,
        y: hy + faceDy * headScale,
        neckY: hy + faceDy * headScale,
        scale: headScale,
        tilt,
        turn,
        blink,
        happyEyes,
        rank: 3.2,
    });

    // Mini-droplet beside the curl (rises gently by integer px with the slime stretch!)
    if (asset.miniDrop) {
        const md = asset.miniDrop;
        const dyM =
            reduced || staticPose
                ? 0
                : Math.round(topShift * 0.7 + Math.sin(animT * 2.6) * 0.9);
        layers.push({
            kind: 'sprite',
            g: 'miniDrop',
            pal,
            cheek: asset.cheek,
            x: Math.round(hx + (md.x - hd.cx + 1.5) * headScale),
            y: Math.round(hy + (md.y - hd.neck) * headScale + dyM),
            rows: md.rows,
            rank: 3.1,
        });
    }

    // Twinkling 4-point cyan sparkle star on the left!
    if (asset.sparkle) {
        const sp = asset.sparkle;
        const seq = [0, 1, 2, 1];
        const fi =
            reduced || staticPose
                ? 0
                : seq[Math.floor(animT * (isWave ? 7.5 : 3.2)) % seq.length];
        const dyS = reduced || staticPose ? 0 : Math.round(topShift * 0.4);
        layers.push({
            kind: 'sprite',
            g: 'sparkle',
            pal,
            cheek: asset.cheek,
            x: Math.round(hx + (sp.x - hd.cx - 1.5) * headScale),
            y: Math.round(hy + (sp.y - hd.neck) * headScale + dyS),
            rows: sp.frames[fi],
            rank: 3.3,
        });
    }

    // Cosmetic anchors (top, face, chest/chin, side lantern) follow the slime keyframe cleanly!
    const rotPt = (dx: any, dy2: any) => [
        hx + (dx * Math.cos(tilt) - dy2 * Math.sin(tilt)) * headScale,
        hy + (dx * Math.sin(tilt) + dy2 * Math.cos(tilt)) * headScale,
    ];
    const [fcx, fcy, fdx] = hd.faceCenter;
    const [faceAx, faceAy] = rotPt(fcx - hd.cx + turn * 4.5, fcy - hd.neck);
    const [topAx, topAy] = rotPt(-1, hd.top + 11 - hd.neck);
    const lanternX = hx + 18 * headScale;
    const lanternY =
        hy -
        12 * headScale +
        (reduced || staticPose ? 0 : Math.round(topShift * 0.5));
    const anchors: Record<string, any> = {
        top: { x: topAx, y: topAy },
        face: { x: faceAx, y: faceAy, dx: fdx * headScale },
        chest: { x: hx, y: hy + 0.5 },
        hand: { x: lanternX, y: lanternY },
    };
    const joints: Record<string, Point> = {
        head: { x: topAx, y: topAy },
        chest: { x: hx, y: hy },
    };

    if (wear.scarf) {
        const cPal = cosmeticShades('#c4553b');
        layers.push({
            kind: 'sdf',
            g: 'scarf',
            skin: false,
            pal: cPal,
            blend: 1.0,
            prims: [
                { t: 'ell', x: hx, y: hy + 1.2, rx: 9.5 * headScale, ry: 2.3 },
                {
                    t: 'cap',
                    x1: hx + 5.5,
                    y1: hy + 2.0,
                    x2: hx + 8.0,
                    y2: hy + 9.0,
                    r: 1.9,
                    r2: 2.0,
                },
            ],
            rank: 3.35,
        });
    }
    if (wear.cap) {
        const a = anchors.top;
        const c1 = cosmeticShades('#8f5c2e'),
            c2 = cosmeticShades('#6a4222');
        layers.push({
            kind: 'sdf',
            g: 'cap',
            skin: false,
            pal: c1,
            blend: 1.0,
            prims: [
                {
                    t: 'ell',
                    x: a.x,
                    y: a.y,
                    rx: 8.6 * headScale,
                    ry: 4.5 * headScale,
                    rot: tilt,
                },
            ],
            rank: 3.4,
        });
        layers.push({
            kind: 'sdf',
            g: 'capband',
            skin: false,
            pal: c2,
            blend: 0.6,
            prims: [
                {
                    t: 'ell',
                    x: a.x,
                    y: a.y + 3.4 * headScale,
                    rx: 9.2 * headScale,
                    ry: 1.7 * headScale,
                    rot: tilt,
                },
                {
                    t: 'cap',
                    x1: a.x + 0.5,
                    y1: a.y - 4.2 * headScale,
                    x2: a.x + 2.1,
                    y2: a.y - 7.4 * headScale,
                    r: 1.1,
                    r2: 1.05,
                },
            ],
            rank: 3.5,
        });
    }
    if (wear.glasses) {
        const cPal = cosmeticShades('#2b2523');
        const a = anchors.face;
        const rx = Math.max(3.6, 4.1 * headScale);
        layers.push({
            kind: 'sdf',
            g: 'glasses',
            skin: false,
            pal: cPal,
            blend: 0.2,
            prims: [
                { t: 'ring', x: a.x - a.dx, y: a.y, r: rx, th: 1.05 },
                { t: 'ring', x: a.x + a.dx, y: a.y, r: rx, th: 1.05 },
                {
                    t: 'cap',
                    x1: a.x - a.dx + rx,
                    y1: a.y - 0.3,
                    x2: a.x + a.dx - rx,
                    y2: a.y - 0.3,
                    r: 0.5,
                    r2: 0.5,
                },
            ],
            rank: 3.6,
        });
    }
    if (wear.lantern) {
        const { x, y } = anchors.hand;
        const iron = cosmeticShades('#3a3330');
        const glow = cosmeticShades('#f7cf55');
        layers.push({
            kind: 'sdf',
            g: 'lantern',
            skin: false,
            pal: glow,
            glow: true,
            blend: 0.2,
            prims: [{ t: 'rect', x, y: y + 11.2, w: 6.5, h: 7.2, rad: 0.8 }],
            rank: 4.5,
        });
        layers.push({
            kind: 'sdf',
            g: 'lantern',
            skin: false,
            pal: iron,
            blend: 0.2,
            prims: [
                { t: 'ring', x, y: y + 4.2, r: 1.9, th: 0.8 },
                { t: 'rect', x, y: y + 6.6, w: 8.0, h: 1.9, rad: 0.4 },
                { t: 'rect', x, y: y + 15.6, w: 8.0, h: 1.9, rad: 0.4 },
            ],
            rank: 4.6,
        });
    }

    layers.sort((a, b) => a.rank - b.rank);
    return { layers, anchors, joints, pal, fKey };
}

function buildRigRaw(
    p: any,
    f: any,
    fKey: any,
    asset: any,
    bf: any,
    wear: any,
    t: any,
    opt: any,
): Rig {
    const layers: any[] = [];
    const joints: Record<string, Point> = {};
    const P = PROPS[(opt.prop || 'original') as BodyProportion];
    const pal = asset.palette;
    const hd = asset.head;
    const sole = p.sit || 0;
    const dy = p.drop || 0;
    const sl = p.slouch || 0;
    const bt = p.bodyTurn || 0; // -1..1 (3/4 turn)
    const torsoH = (p.torsoH ?? 1) * P.torso;
    const torsoW = (p.torsoW ?? 1) * bf;
    const hipW = (p.hipW ?? 1) * bf;
    const shW = (p.shW ?? 1) * bf;

    // Base articulated 3-joint torso spine: pelvis -> waist -> chest -> neck
    // Allows organic S-curves, contrapposto, tired slouches, and asymmetric raised shoulders!
    const CX = 32.5 + (p.hipX || 0);
    const NY0 = 53;
    const TY = (y: any) => NY0 + (y - NY0) * torsoH + dy;

    const hipY = TY(69.5);
    const lowerLen = Math.max(2, hipY - TY(62.8));
    const upperLen = Math.max(2, TY(62.8) - TY(56.8));
    const neckLen = Math.max(1.5, TY(56.8) - TY(53));

    const aLower = (p.lean || 0) * D;
    const aUpper = ((p.lean || 0) + (p.waistBend || 0)) * D;

    const pelvX = CX,
        pelvY = hipY;
    const waistX = pelvX + Math.sin(aLower) * lowerLen;
    const waistY = pelvY - Math.cos(aLower) * lowerLen;
    const chestX = waistX + Math.sin(aUpper) * upperLen;
    const chestY = waistY - Math.cos(aUpper) * upperLen;

    const neckUp = p.neck || 0;
    const shrug = p.shrug || 0;
    const neckX = chestX + Math.sin(aUpper * 0.7) * neckLen;
    const neckY = chestY - Math.cos(aUpper * 0.7) * neckLen - neckUp;
    const shY = chestY + sl * 1.6 - shrug * 1.2;
    const SX0 = chestX;
    const shTiltRad = (p.shTilt || 0) * D;
    const hipTiltRad = (p.hipTilt || 0) * D;

    // Helper returning spine X at arbitrary y for torso/arms alignment
    const LX = (y: any) => {
        if (y >= waistY) {
            const u = Math.max(
                0,
                Math.min(1, (pelvY - y) / (pelvY - waistY || 1)),
            );
            return pelvX + (waistX - pelvX) * u;
        }
        const u = Math.max(
            0,
            Math.min(1, (waistY - y) / (waistY - neckY || 1)),
        );
        return waistX + (neckX - waistX) * u;
    };

    const lk = (0.92 + 0.08 * bf) * P.limb * (p.legBulk ?? 1);
    const ak = (0.92 + 0.08 * bf) * (P.armW ?? P.limb) * (p.armBulk ?? 1);

    joints.pelvis = { x: pelvX, y: pelvY };
    joints.waist = { x: waistX, y: waistY };

    // ---------- 1. TORSO (articulated 3-joint spine: pelvis -> waist -> chest) ----------
    const torsoPrims: any[] = [];
    const bodyParts: Record<string, any[]> = {
        torso: torsoPrims,
        legL: [],
        legR: [],
        uArmL: [],
        uArmR: [],
        fArmL: [],
        fArmR: [],
    };
    const bodyPrims = [];
    const bodyGlints = [];

    // Neck -> chest -> waist -> pelvis (straight/gentle taper, flush with two-leg width!)
    torsoPrims.push({
        t: 'cap',
        x1: neckX,
        y1: neckY - 0.5,
        x2: chestX + bt * 0.35,
        y2: chestY + 1.2,
        r: 2.1 * Math.min(1.1, bf),
        r2: 3.45 * torsoW,
        k: 1.4,
    });
    torsoPrims.push({
        t: 'cap',
        x1: chestX + bt * 0.35,
        y1: chestY + 1.2,
        x2: waistX + bt * 0.45,
        y2: waistY,
        r: 3.45 * torsoW,
        r2: 3.25 * torsoW,
        k: 1.6,
    });
    torsoPrims.push({
        t: 'cap',
        x1: waistX + bt * 0.45,
        y1: waistY,
        x2: pelvX + bt * 0.25,
        y2: pelvY - 1.2,
        r: 3.25 * torsoW,
        r2: (3.45 + 0.5 * sole) * hipW,
        k: 1.6,
    });
    // Smooth sloped shoulders following chest tilt (shTilt!)
    const shPos: Record<string, number[]> = {};
    for (const s of [-1, 1]) {
        const shDist = 3.5 * shW - s * bt * 0.4;
        const sx = SX0 + s * Math.cos(shTiltRad) * shDist;
        const sy = shY + s * Math.sin(shTiltRad) * shDist;
        shPos[s < 0 ? 'L' : 'R'] = [sx, sy];
        torsoPrims.push({
            t: 'cap',
            x1: neckX + s * 0.7,
            y1: neckY + 1.8 * torsoH,
            x2: sx,
            y2: sy,
            r: 1.9,
            r2: 2.35 * ak,
            k: 1.0,
        });
    }
    // Compact pelvis flush with torso & thighs (tilted by hipTilt!)
    const pelvW = (1.6 + 2.5 * sole) * hipW;
    const pxDx = Math.cos(hipTiltRad) * pelvW,
        pxDy = Math.sin(hipTiltRad) * pelvW;
    torsoPrims.push({
        t: 'cap',
        x1: pelvX - pxDx,
        y1: pelvY - 0.9 - pxDy,
        x2: pelvX + pxDx,
        y2: pelvY - 0.9 + pxDy,
        r: (2.65 + 1.2 * sole) * lk,
        r2: (2.65 + 1.2 * sole) * lk,
        k: 1.3,
    });
    bodyPrims.push(...torsoPrims);

    bodyGlints.push({
        shape: 'dash',
        x: (chestX + waistX) * 0.5 - 1.5 * torsoW,
        y: (chestY + waistY) * 0.5 + 0.5,
        ux: 0.12,
        uy: 1,
        len: 2,
    });
    if (f.sparkle && !sole) {
        bodyGlints.push({
            shape: 'plus',
            x: (waistX + pelvX) * 0.5 + 1.2,
            y: (waistY + pelvY) * 0.5,
        });
    }

    // ---------- 2. LEGS & FEET ----------
    const st = 1 - sole;
    const kb = p.kneeB || 0,
        spread = p.stance || 0;
    const fsBase = (p.foot || 1) * (0.88 + 0.12 * P.limb);
    const legBaseRank = p.legsFront ? 2.4 : 0.4;

    for (const s of [-1, 1]) {
        const side = s < 0 ? 'L' : 'R';
        const g = 'leg' + side;
        const len = p['len' + side] ?? 1;
        const thMul = (p['thigh' + side] ?? 1) * len;
        const shMul = (p['shin' + side] ?? 1) * len;

        const hipDist = 2.55 * hipW + sole * 0.95;
        const hipX = pelvX + s * Math.cos(hipTiltRad) * hipDist + bt * 0.3;
        const hipYi = pelvY + s * Math.sin(hipTiltRad) * hipDist;
        const thighA =
            st * (p.legA * 0.6 + 5) +
            sole * p.legA +
            spread +
            kb * 0.6 +
            (p['t' + side] || 0);
        const shinA =
            st * (p.legA * 0.6 - 4 - p.knee) +
            sole * (p.legA - p.knee) +
            spread * 0.5 -
            kb +
            (p['s' + side] || 0);

        const thLen = (p.thigh + 0.8) * P.leg * thMul;
        const shLen = (p.shin + 0.4) * P.leg * shMul;

        const knX = hipX + s * Math.sin(thighA * D) * thLen;
        const knY = hipYi + Math.cos(thighA * D) * thLen;
        const anX = knX + s * Math.sin(shinA * D) * shLen;
        const anY = knY + Math.cos(shinA * D) * shLen;

        joints['hip' + side] = { x: hipX, y: hipYi };
        joints['knee' + side] = { x: knX, y: knY };

        const fs = fsBase * (p['footScale' + side] ?? 1);
        const toe = (s < 0 ? p.toeL : p.toeR) ?? 1;
        const fOut = (p['footOut' + side] ?? 1) * toe;
        const frot = s * (p['foot' + side] || 0) * D;
        const legRank =
            legBaseRank + ((g === 'legL') === !!p.legTopL ? 0.15 : 0);

        if (sole > 0.5) {
            // --- SITTING KNEES-UP PERSPECTIVE ---
            const kneeR = (3.55 + 0.45 * (p.kneeCap || 1)) * lk;
            const upPrims = [
                {
                    t: 'cap',
                    x1: hipX,
                    y1: hipYi,
                    x2: knX,
                    y2: knY,
                    r: 3.6 * lk,
                    r2: kneeR,
                    k: 1.6,
                },
                { t: 'circ', x: knX, y: knY, r: kneeR, k: 1.5 },
                {
                    t: 'cap',
                    x1: knX,
                    y1: knY,
                    x2: anX,
                    y2: anY,
                    r: kneeR * 0.88,
                    r2: 3.0 * lk,
                    k: 1.5,
                },
            ];
            layers.push({
                kind: 'sdf',
                g: g + '_up',
                baseG: g,
                skin: true,
                pal,
                blend: 1.6,
                root: p.legsFront ? null : [hipX, hipYi],
                prims: upPrims,
                glints: [{ shape: 'dot', x: knX - 1.3, y: knY - 1.4 }],
                rank: legRank,
            });

            const fx = anX + s * (1.1 * fOut) * fs;
            const fy = anY + 1.0;
            const frx = (4.6 + 0.7 * Math.abs(fOut)) * fs;
            const fry = 3.8 * fs;
            joints['foot' + side] = { x: fx, y: fy };

            const padSpan = Math.max(0.5, (frx - fry * 0.82) * 0.72);
            const dxF = Math.cos(frot) * padSpan,
                dyF = Math.sin(frot) * padSpan;
            const ftPrims = [
                {
                    t: 'cap',
                    x1: fx - dxF,
                    y1: fy - dyF,
                    x2: fx + dxF,
                    y2: fy + dyF,
                    r: fry * 0.94,
                    r2: fry * 0.98,
                    k: 1.2,
                },
            ];
            layers.push({
                kind: 'sdf',
                g: g + '_ft',
                baseG: g,
                skin: true,
                pal,
                blend: 1.2,
                prims: ftPrims,
                glints: [
                    { shape: 'blob', x: fx - frx * 0.25, y: fy - fry * 0.3 },
                ],
                rank: p.feetFront
                    ? 5.5 + ((g === 'legL') === !!p.legTopL ? 0.1 : 0)
                    : legRank + 0.05,
            });
        } else {
            // --- STANDING / STRIDING / CROUCHING PERSPECTIVE ---
            // Slim thighs & calves flush with the torso width, scaling cleanly with legBulk for foreshortened crouches!
            const thighR0 = 2.72 * lk;
            const kneeR = (2.32 + 0.55 * (p.kneeCap || 0)) * lk;
            const ankleR = (2.15 + 0.45 * (p.kneeCap || 0)) * lk;
            const footRy = 3.05 * fs;
            const footSpan = (2.5 + 2.4 * Math.max(0, fOut)) * fs;

            const heelX = anX - s * 0.4 * fs;
            const heelY = anY + 1.5;
            const toeX = heelX + s * Math.cos(frot) * footSpan;
            const toeY = heelY + Math.sin(frot) * footSpan;
            const fx = (heelX + toeX) * 0.5;
            const fy = (heelY + toeY) * 0.5;
            joints['foot' + side] = { x: fx, y: fy };

            const legPrims = [
                {
                    t: 'cap',
                    x1: hipX,
                    y1: hipYi,
                    x2: knX,
                    y2: knY,
                    r: thighR0,
                    r2: kneeR,
                    k: 1.4,
                },
                {
                    t: 'cap',
                    x1: knX,
                    y1: knY,
                    x2: anX,
                    y2: anY + 0.8,
                    r: kneeR,
                    r2: ankleR,
                    k: 1.5,
                },
                {
                    t: 'cap',
                    x1: heelX,
                    y1: heelY,
                    x2: toeX,
                    y2: toeY,
                    r: footRy * 0.94,
                    r2: footRy * 1.06,
                    k: 2.3,
                },
            ];
            const legGlints = [
                {
                    shape: 'dash',
                    x: (hipX + knX) * 0.5 - 0.9,
                    y: (hipYi + knY) * 0.5 - 0.4,
                    ux: (knX - hipX) / (thLen || 1),
                    uy: (knY - hipYi) / (thLen || 1),
                    len: 2,
                },
                { shape: 'blob', x: fx - 1.0, y: fy - 1.1 },
            ];
            if (f.sparkle) {
                legGlints.push({
                    shape: 'dot',
                    x: (knX + anX) * 0.5 - 0.5,
                    y: (knY + anY) * 0.5 + 0.8,
                });
            }
            const legCrosses = !!(p.legsFront || (p.legTopL && s < 0));
            if (!legCrosses) {
                bodyParts[g].push(...legPrims);
                bodyPrims.push(...legPrims);
                bodyGlints.push(...legGlints);
            } else {
                layers.push({
                    kind: 'sdf',
                    g,
                    baseG: g,
                    skin: true,
                    pal,
                    blend: 1.6,
                    root: [hipX, hipYi],
                    rootR: p.legsFront ? 4.6 : 4.5,
                    prims: legPrims,
                    glints: legGlints,
                    rank: p.legsFront ? legRank : 1.4,
                });
            }
        }
    }

    // ---------- 3. HEAD & DYNAMIC FACE ----------
    // Default headsize = 'drawn' (each form's authentic traced head size!).
    // 'same' rescales every head to Sunny's width (37px).
    const hdMode = (opt && opt.headsize) || 'drawn';
    const normK = hdMode === 'same' ? 37 / hd.width : 1.0;
    const headScale = normK * P.head;
    const tilt = (p.tilt || 0) * D;
    const turn = p.turn || 0;
    const hx = neckX + sl * 0.8 + (p.headX || 0);
    const hy = neckY + sl * 2.5 + shrug * 0.6;
    const chinY = hy + (hd.chin - hd.neck) * headScale;

    layers.push({
        kind: 'head',
        g: 'head',
        fKey,
        pal,
        hd,
        neckX: hx,
        neckY: hy,
        chinY,
        scale: headScale,
        tilt,
        curl: p.curl || 0,
        rank: 3.0,
    });

    const blink = f.blinkable && t % 4.4 < 0.14;
    layers.push({
        kind: 'face',
        g: 'face',
        fKey,
        pal,
        hd,
        face: asset.face,
        x: hx,
        y: hy,
        neckY: hy,
        scale: headScale,
        tilt,
        turn,
        blink,
        rank: 3.2,
    });

    // Anchors for cosmetics
    const rotPt = (dx: any, dy2: any) => [
        hx + (dx * Math.cos(tilt) - dy2 * Math.sin(tilt)) * headScale,
        hy + (dx * Math.sin(tilt) + dy2 * Math.cos(tilt)) * headScale,
    ];
    const [fcx, fcy, fdx] = hd.faceCenter;
    const [faceAx, faceAy] = rotPt(fcx - hd.cx + turn * 4.5, fcy - hd.neck);
    const [topAx, topAy] = rotPt(0, hd.top + 14 - hd.neck);
    const anchors: Record<string, any> = {
        top: { x: topAx, y: topAy },
        face: { x: faceAx, y: faceAy, dx: fdx * headScale },
        chest: { x: neckX, y: TY(54.8) },
    };
    joints.head = { x: topAx, y: topAy };
    joints.chest = { x: neckX, y: neckY };

    // ---------- 4. COSMETICS (scarf, cap, glasses) ----------
    if (wear.scarf) {
        const cPal = cosmeticShades('#c4553b');
        layers.push({
            kind: 'sdf',
            g: 'scarf',
            skin: false,
            pal: cPal,
            blend: 1.0,
            prims: [
                {
                    t: 'ell',
                    x: neckX,
                    y: TY(55.0),
                    rx: 3.4 * bf + 3.2,
                    ry: 2.5,
                },
                {
                    t: 'cap',
                    x1: neckX + 3.8,
                    y1: TY(55.8),
                    x2: neckX + 6.4,
                    y2: TY(55.8) + 8.2 * torsoH,
                    r: 2.0,
                    r2: 2.1,
                },
            ],
            rank: 2.8,
        });
    }
    if (wear.cap) {
        const a = anchors.top;
        const c1 = cosmeticShades('#8f5c2e'),
            c2 = cosmeticShades('#6a4222');
        layers.push({
            kind: 'sdf',
            g: 'cap',
            skin: false,
            pal: c1,
            blend: 1.0,
            prims: [
                {
                    t: 'ell',
                    x: a.x,
                    y: a.y,
                    rx: 9.2 * headScale,
                    ry: 4.8 * headScale,
                    rot: tilt,
                },
            ],
            rank: 3.4,
        });
        layers.push({
            kind: 'sdf',
            g: 'capband',
            skin: false,
            pal: c2,
            blend: 0.6,
            prims: [
                {
                    t: 'ell',
                    x: a.x,
                    y: a.y + 3.6 * headScale,
                    rx: 9.8 * headScale,
                    ry: 1.8 * headScale,
                    rot: tilt,
                },
                {
                    t: 'cap',
                    x1: a.x + 0.6,
                    y1: a.y - 4.4 * headScale,
                    x2: a.x + 2.3,
                    y2: a.y - 7.8 * headScale,
                    r: 1.15,
                    r2: 1.1,
                },
            ],
            rank: 3.5,
        });
    }
    if (wear.glasses) {
        const cPal = cosmeticShades('#2b2523');
        const a = anchors.face;
        const rx = Math.max(4.0, 4.4 * headScale);
        layers.push({
            kind: 'sdf',
            g: 'glasses',
            skin: false,
            pal: cPal,
            blend: 0.2,
            prims: [
                { t: 'ring', x: a.x - a.dx, y: a.y, r: rx, th: 1.1 },
                { t: 'ring', x: a.x + a.dx, y: a.y, r: rx, th: 1.1 },
                {
                    t: 'cap',
                    x1: a.x - a.dx + rx,
                    y1: a.y - 0.3,
                    x2: a.x + a.dx - rx,
                    y2: a.y - 0.3,
                    r: 0.55,
                    r2: 0.55,
                },
            ],
            rank: 3.6,
        });
    }

    // ---------- 5. ARMS & HANDS ----------
    let rightHandAnchor: Point | null = null;
    for (const s of [-1, 1]) {
        const side = s < 0 ? 'L' : 'R';
        const g = 'arm' + side;
        const behind = (p['behind' + side] || 0) > 0.5;
        const a = s < 0 ? p.aL : p.aR;
        const e = s < 0 ? p.eL : p.eR;
        const z = behind ? -4 : s < 0 ? p.zL : p.zR;
        let fore = a - e;
        if (p.wave && s === Math.sign(p.waveSide || 1))
            fore += p.wave * 22 * Math.sin(t * 7);

        const [shX, shYi] = shPos[side];
        const armScale = P.arm * (p.armLen || 1);
        const l1 = 7.4 * armScale * (p['uArm' + side] ?? 1);
        const l2 = 6.4 * armScale * (p['fArm' + side] ?? 1);

        const elX = shX + s * Math.sin(a * D) * l1;
        const elY = shYi + Math.cos(a * D) * l1;
        const wrX = elX + s * Math.sin(fore * D) * l2;
        const wrY = elY + Math.cos(fore * D) * l2;

        // Perspective foreshortening boost when hand comes toward viewer (z > 0)
        const persp = 1 + Math.max(-0.1, Math.min(0.22, (z || 0) * 0.014));
        const hs = (0.9 + 0.1 * (P.armW ?? P.limb)) * persp;
        const fist = p['fist' + side] || 0;
        const open = p['open' + side] || 0;

        const handOff = (2.1 - 0.5 * fist + 0.3 * open) * hs;
        const haX = wrX + s * Math.sin(fore * D) * handOff;
        const haY = wrY + Math.cos(fore * D) * handOff;

        joints['shoulder' + side] = { x: shX, y: shYi };
        joints['elbow' + side] = { x: elX, y: elY };
        joints['hand' + side] = { x: haX, y: haY };
        if (s > 0) rightHandAnchor = { x: haX, y: haY };

        const reachesHead =
            !!(p.handsOverHead && haY < hy + 4) ||
            (haY < hy - 1 && Math.abs(haX - hx) < hd.width * 0.56);
        const rSh = (reachesHead ? 2.65 : 2.55) * ak;
        const rEl = (reachesHead ? 2.45 : 2.22) * ak;
        const rWr = (reachesHead ? 2.38 : 2.15) * ak * (0.92 + 0.08 * persp);

        const upperArmPrim = {
            t: 'cap',
            x1: shX,
            y1: shYi,
            x2: elX,
            y2: elY,
            r: rSh,
            r2: rEl,
            k: 0.7,
        };
        const forePrims: any[] = [
            {
                t: 'cap',
                x1: elX,
                y1: elY,
                x2: wrX,
                y2: wrY,
                r: rEl,
                r2: rWr,
                k: reachesHead ? 1.5 : 1.1,
            },
        ];

        // Hand shape
        const handRot = s * (fore - 90) * D * (open ? 0.65 : 0.35);
        const hrx = (3.4 + 0.3 * fist + 0.55 * open) * hs;
        const hry = (3.0 + 0.35 * fist - 0.05 * open) * hs;
        forePrims.push({
            t: 'ell',
            x: haX,
            y: haY,
            rx: hrx,
            ry: hry,
            rot: handRot,
            k: 1.0,
        });

        // Cute thumb nub on open waving/reaching hands (like Sunny & Firefly!)
        if (open > 0.5) {
            const thAng = (fore + 55) * D;
            const tx1 = wrX + s * Math.sin(fore * D) * 1.1;
            const ty1 = wrY + Math.cos(fore * D) * 1.1;
            const tx2 = tx1 + s * Math.sin(thAng) * 2.4 * hs;
            const ty2 = ty1 + Math.cos(thAng) * 2.4 * hs;
            forePrims.push({
                t: 'cap',
                x1: tx1,
                y1: ty1,
                x2: tx2,
                y2: ty2,
                r: 1.45 * hs,
                r2: 1.3 * hs,
                k: 0.8,
            });
        }

        const upperGlint = {
            shape: 'dot',
            x: (shX + elX) * 0.5 - 0.8,
            y: (shYi + elY) * 0.5 - 0.7,
        };
        const handGlint = { shape: 'blob', x: haX - 1.1, y: haY - 0.9 };

        // Whenever a hand comes close to the torso/hip or crosses in front, render forearm+hand as a front layer
        // with a crisp outline so hands NEVER melt into the body.
        // When an arm reaches up onto the head (Stormy!), render the ENTIRE arm in one unbroken front layer
        // so the chin never slices the elbow/upper arm in half!
        const nearTorso =
            Math.abs(haX - LX(haY)) < 8.5 * torsoW + hrx * 0.4 &&
            haY > shYi - 2 &&
            haY < hipY + 10;
        const crossesInFront =
            sole > 0.5 ||
            nearTorso ||
            reachesHead ||
            z > 3 ||
            !!p.armTopL ||
            s * (haX - shX) < 4.5;

        if (behind) {
            layers.push({
                kind: 'sdf',
                g,
                baseG: g,
                skin: true,
                pal,
                blend: 1.2,
                behind: true,
                root: [shX, shYi],
                rootR: 3.2,
                prims: [upperArmPrim, ...forePrims],
                glints: [upperGlint, handGlint],
                rank: -0.5,
            });
        } else if (!crossesInFront) {
            bodyParts['uArm' + side].push(upperArmPrim);
            bodyParts['fArm' + side].push(...forePrims);
            bodyPrims.push(upperArmPrim, ...forePrims);
            bodyGlints.push(upperGlint, handGlint);
        } else {
            const upperCrosses = reachesHead || s * (elX - shX) < 0.2;
            let armRank;
            if (p.armsBehindKnees && sole > 0.5)
                armRank = 2.0 + ((g === 'armL') === !!p.armTopL ? 0.15 : 0);
            else if (reachesHead)
                armRank = 4.2 + ((g === 'armL') === !!p.armTopL ? 0.15 : 0);
            else armRank = 4.0 + ((g === 'armL') === !!p.armTopL ? 0.15 : 0);

            if (upperCrosses) {
                layers.push({
                    kind: 'sdf',
                    g,
                    baseG: g,
                    skin: true,
                    pal,
                    blend: reachesHead ? 1.5 : 1.2,
                    root: [shX, shYi],
                    rootR: 3.0,
                    prims: [upperArmPrim, ...forePrims],
                    glints: [upperGlint, handGlint],
                    rank: armRank,
                });
            } else {
                bodyParts['uArm' + side].push(upperArmPrim);
                bodyPrims.push(upperArmPrim);
                bodyGlints.push(upperGlint);
                // Keep rootR small when elbow & hand are close (e.g. Misty hands resting on knees)
                // so the hand & wrist ALWAYS keep a crisp dark outline over the knees/thighs!
                const foreDist = Math.hypot(haX - elX, haY - elY);
                const elRootR = Math.min(2.4, Math.max(1.2, foreDist * 0.38));
                layers.push({
                    kind: 'sdf',
                    g,
                    baseG: g,
                    skin: true,
                    pal,
                    blend: 1.2,
                    root: [elX, elY],
                    rootR: elRootR,
                    prims: forePrims,
                    glints: [handGlint],
                    rank: armRank,
                });
            }
        }
    }
    anchors.hand = { ...rightHandAnchor };

    // Push the unified seamless body + merged limbs layer (with structured non-webbing SDF parts!)
    layers.push({
        kind: 'sdf',
        g: 'body',
        skin: true,
        pal,
        blend: 1.4,
        prims: bodyPrims,
        parts: bodyParts,
        glints: bodyGlints,
        rank: 1,
    });

    if (wear.lantern && rightHandAnchor) {
        const { x, y } = rightHandAnchor;
        const iron = cosmeticShades('#3a3330');
        const glow = cosmeticShades('#f7cf55');
        layers.push({
            kind: 'sdf',
            g: 'lantern',
            skin: false,
            pal: glow,
            glow: true,
            blend: 0.2,
            prims: [{ t: 'rect', x, y: y + 11.8, w: 7, h: 7.6, rad: 0.8 }],
            rank: 4.5,
        });
        layers.push({
            kind: 'sdf',
            g: 'lantern',
            skin: false,
            pal: iron,
            blend: 0.2,
            prims: [
                { t: 'ring', x, y: y + 4.4, r: 2.0, th: 0.8 },
                { t: 'rect', x, y: y + 7.0, w: 8.5, h: 2.0, rad: 0.4 },
                { t: 'rect', x, y: y + 16.4, w: 8.5, h: 2.0, rad: 0.4 },
            ],
            rank: 4.6,
        });
    }

    layers.sort((a, b) => a.rank - b.rank);
    return { layers, anchors, joints, pal, fKey };
}

// ---------- Pixel Rasterizer & Glossy Gel Shader ----------
const LIGHT = (() => {
    const v = [-0.5, -0.6, 0.62];
    const m = Math.hypot(...v);
    return v.map((x) => x / m);
})();

export function renderPixelRGBA(
    rig: Rig,
    outBuf?: Uint8ClampedArray,
): Uint8ClampedArray {
    const N = W * H;
    const rgba = outBuf || new Uint8ClampedArray(N * 4);
    rgba.fill(0);

    const layIdx = new Int16Array(N).fill(-1);
    const sdfD = new Float32Array(N).fill(99);
    const sdfGx = new Float32Array(N);
    const sdfGy = new Float32Array(N);
    const col = new Array(N).fill(null);
    const noOut = new Uint8Array(N);
    const isHead = new Uint8Array(N);
    const headBotY = new Int16Array(W).fill(-1);

    const layers = rig.layers;

    // Pass 1: Rasterize all layers back-to-front
    const shadowMask = new Uint8Array(N);
    for (let li = 0; li < layers.length; li++) {
        const lay = layers[li];

        if (lay.kind === 'shadow') {
            const x0 = Math.max(0, Math.floor(lay.cx - lay.rx - 1));
            const x1 = Math.min(W - 1, Math.ceil(lay.cx + lay.rx + 1));
            const y0 = Math.max(0, Math.floor(lay.cy - lay.ry - 1));
            const y1 = Math.min(H - 1, Math.ceil(lay.cy + lay.ry + 1));
            for (let y = y0; y <= y1; y++) {
                for (let x = x0; x <= x1; x++) {
                    const ex = (x + 0.5 - lay.cx) / lay.rx,
                        ey = (y + 0.5 - lay.cy) / lay.ry;
                    if (ex * ex + ey * ey <= 1) shadowMask[y * W + x] = 1;
                }
            }
            continue;
        }
        if (lay.kind === 'sprite') {
            const sh = lay.pal;
            const smap: Record<string, any> = {
                '0': sh[0],
                '1': sh[1],
                '2': sh[2],
                '3': sh[3],
                '4': sh[4],
                '5': [255, 255, 255],
                '6': lay.cheek || [54, 248, 255],
            };
            for (let r = 0; r < lay.rows.length; r++) {
                const sy = lay.y + r;
                if (sy < 0 || sy >= H) continue;
                for (let c = 0; c < lay.rows[r].length; c++) {
                    const ch = lay.rows[r][c];
                    if (ch === '.') continue;
                    const sx = lay.x + c;
                    if (sx < 0 || sx >= W) continue;
                    const k = sy * W + sx;
                    col[k] = smap[ch];
                    layIdx[k] = li;
                    noOut[k] = 1;
                }
            }
            continue;
        }
        if (lay.kind === 'head') {
            stampHead(lay, li, layIdx, col, noOut, isHead, headBotY);
            continue;
        }
        if (lay.kind === 'face') {
            stampFace(lay, li, layIdx, col, noOut);
            continue;
        }

        // SDF layer
        const [x0, y0, x1, y1] = layerBBox(lay);
        const sh = lay.pal;
        for (let y = y0; y <= y1; y++) {
            const py = y + 0.5;
            for (let x = x0; x <= x1; x++) {
                const px = x + 0.5;
                const d = evalLayerSdf(lay, px, py);
                if (d > 0) continue;
                const k = y * W + x;
                layIdx[k] = li;
                sdfD[k] = d;
                noOut[k] = 0;
                isHead[k] = 0;
                if (lay.glow) {
                    col[k] = y % 3 === 0 ? [255, 240, 172] : sh[3];
                } else {
                    // Store SDF gradient for curved 3D gel shading
                    const gx =
                        evalLayerSdf(lay, px + 0.5, py) -
                        evalLayerSdf(lay, px - 0.5, py);
                    const gy =
                        evalLayerSdf(lay, px, py + 0.5) -
                        evalLayerSdf(lay, px, py - 0.5);
                    sdfGx[k] = gx;
                    sdfGy[k] = gy;
                    col[k] = sh[3];
                }
            }
        }
    }

    // Pass 2: Curved 3D Glossy Gel Shading on skin SDF layers + Chin Cast Shadow
    const WHITE = [255, 255, 255];

    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const k = y * W + x;
            const li = layIdx[k];
            if (li < 0) continue;
            const lay = layers[li];
            if (lay.kind !== 'sdf' || lay.glow) continue;

            const sh = lay.pal;
            const h = -sdfD[k]; // interior depth in pixels
            const gx = sdfGx[k],
                gy = sdfGy[k];
            const gm = Math.hypot(gx, gy) || 1;
            const ex = gx / gm,
                ey = gy / gm;

            const nearRoot =
                lay.root &&
                Math.hypot(x + 0.5 - lay.root[0], y + 0.5 - lay.root[1]) <
                    (lay.rootR || 4.8);
            const R = lay.g === 'body' ? 4.4 : 3.4;
            const edgeT = Math.min(1, Math.max(0, 1 - h / R));
            const nx = ex * edgeT;
            const ny = ey * edgeT;
            const nz = Math.sqrt(Math.max(0, 1 - edgeT * edgeT));
            const I = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2];

            if (!lay.skin) {
                col[k] =
                    I < 0.05
                        ? sh[1]
                        : I < 0.3
                          ? sh[2]
                          : I > 0.85
                            ? sh[4]
                            : sh[3];
                continue;
            }

            // Check neighbor emptiness / overlap for authentic pixel-art rim shading
            const empty = (dx: any, dy: any) => {
                const a = x + dx,
                    b = y + dy;
                return (
                    a < 0 || a >= W || b < 0 || b >= H || layIdx[b * W + a] < 0
                );
            };
            const over = (dx: any, dy: any) => {
                const a = x + dx,
                    b = y + dy;
                if (empty(dx, dy)) return false;
                const q = b * W + a;
                const qli = layIdx[q];
                if (qli === li || qli >= li) return false;
                if (nearRoot) return false;
                const qlay = layers[qli];
                if (lay.g === 'body' && qlay.g.startsWith('leg')) return false;
                return true;
            };

            // Chin-cast shadow right underneath the head on the neck / upper torso!
            const hb = headBotY[x];
            const underChin =
                hb >= 0 &&
                y > hb &&
                y - hb <= 3 &&
                (lay.g === 'body' || (lay.g.startsWith('arm') && y - hb <= 2));

            // Boost highlight band slightly toward white for juicy glossy gel pop!
            const hiBoost = [
                Math.min(255, Math.round(sh[4][0] + (255 - sh[4][0]) * 0.28)),
                Math.min(255, Math.round(sh[4][1] + (255 - sh[4][1]) * 0.28)),
                Math.min(255, Math.round(sh[4][2] + (255 - sh[4][2]) * 0.28)),
            ];

            if (underChin && y - hb <= 1) {
                col[k] = sh[1];
            } else if (underChin) {
                col[k] = sh[2];
            } else if (
                I < 0.08 ||
                empty(0, 1) ||
                (empty(1, 1) && empty(0, 2))
            ) {
                col[k] = sh[1];
            } else if (
                I < 0.36 ||
                empty(1, 0) ||
                empty(1, 1) ||
                over(0, 1) ||
                over(1, 0)
            ) {
                col[k] = sh[2];
            } else if (I > 0.64 && h > 0.45 && !nearRoot) {
                col[k] = hiBoost;
            } else {
                col[k] = sh[3];
            }
        }
    }

    // Pass 3: Specular Gloss Glints (dots, dashes, and subtle sparkles)
    for (let li = 0; li < layers.length; li++) {
        const lay = layers[li];
        if (!lay.glints) continue;
        const own = (x: any, y: any) => {
            if (x < 0 || x >= W || y < 0 || y >= H) return false;
            const k = y * W + x;
            return layIdx[k] === li && !noOut[k] && sdfD[k] < -0.15;
        };
        const paint = (pts: any) => {
            if (pts.every(([x, y]: number[]) => own(x, y))) {
                for (const [x, y] of pts) col[y * W + x] = WHITE;
            }
        };
        for (const gl of lay.glints) {
            const x = Math.round(gl.x - 0.5),
                y = Math.round(gl.y - 0.5);
            if (gl.shape === 'dot') {
                paint([[x, y]]);
            } else if (gl.shape === 'blob') {
                paint([
                    [x, y],
                    [x + 1, y],
                ]);
            } else if (gl.shape === 'dash') {
                const pts: number[][] = [];
                for (let i = 0; i < gl.len; i++) {
                    const u = i - (gl.len - 1) / 2;
                    pts.push([
                        Math.round(gl.x - 0.5 + gl.ux * u),
                        Math.round(gl.y - 0.5 + gl.uy * u),
                    ]);
                }
                paint(pts);
            } else if (gl.shape === 'plus') {
                paint([
                    [x, y],
                    [x - 1, y],
                    [x + 1, y],
                    [x, y - 1],
                    [x, y + 1],
                ]);
            }
        }
    }

    // Pass 4: Crisp 1px Exterior Outline + Depth-Ordered Internal Crease Outlines
    const outCol = col.slice();
    const skipOut = (lay: any) => lay.kind === 'face';

    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const k = y * W + x;
            const li = layIdx[k];

            if (li < 0) {
                // Exterior 1px outline around any opaque pixel that doesn't already have its own traced outline
                let fLi = -1;
                if (x > 0 && layIdx[k - 1] >= 0 && !noOut[k - 1])
                    fLi = layIdx[k - 1];
                else if (x < W - 1 && layIdx[k + 1] >= 0 && !noOut[k + 1])
                    fLi = layIdx[k + 1];
                else if (y > 0 && layIdx[k - W] >= 0 && !noOut[k - W])
                    fLi = layIdx[k - W];
                else if (y < H - 1 && layIdx[k + W] >= 0 && !noOut[k + W])
                    fLi = layIdx[k + W];
                if (fLi >= 0) outCol[k] = layers[fLi].pal[0];
                continue;
            }

            const lay = layers[li];
            if (skipOut(lay) || noOut[k] || lay.kind === 'head') continue;

            const nearRoot =
                lay.root &&
                Math.hypot(x + 0.5 - lay.root[0], y + 0.5 - lay.root[1]) <
                    (lay.rootR || 4.8);
            const isFrontPart = !lay.skin || !nearRoot;

            const nbs = [];
            if (x > 0) nbs.push(k - 1);
            if (x < W - 1) nbs.push(k + 1);
            if (y > 0) nbs.push(k - W);
            if (y < H - 1) nbs.push(k + W);

            for (let ni = 0; ni < nbs.length; ni++) {
                const q = nbs[ni];
                const qli = layIdx[q];
                if (qli < 0 || qli >= li) continue;
                const qlay = layers[qli];
                if (skipOut(qlay)) continue;
                // Seamless hip-to-torso merge when legs aren't in front
                if (
                    lay.g === 'body' &&
                    qlay.g.startsWith('leg') &&
                    !qlay.behind
                )
                    continue;
                if (isFrontPart || (qlay.behind && !lay.behind)) {
                    outCol[k] = lay.pal[0];
                    break;
                }
            }
        }
    }

    for (let k = 0; k < N; k++) {
        const c = outCol[k];
        if (c) {
            rgba[k * 4] = c[0];
            rgba[k * 4 + 1] = c[1];
            rgba[k * 4 + 2] = c[2];
            rgba[k * 4 + 3] = 255;
        } else if (shadowMask[k]) {
            rgba[k * 4] = 18;
            rgba[k * 4 + 1] = 44;
            rgba[k * 4 + 2] = 56;
            rgba[k * 4 + 3] = 58;
        }
    }
    return rgba;
}

// Stamp per-form traced head sprite!
// Preserves 100% of original droplet silhouette, curl, highlights, and outline at default scale/tilt/curl,
// and cleanly rotates/warps the curl when curl != 0 or tilts/scales cleanly when adjusted.
function stampHead(
    lay: any,
    li: any,
    layIdx: any,
    col: any,
    noOut: any,
    isHead: any,
    headBotY: any,
) {
    const { hd, pal, scale, tilt, curl } = lay;
    const scaleX = lay.scaleX ?? scale;
    const scaleY = lay.scaleY ?? scale;
    const rows = hd.rows;
    const top = hd.top;
    const map: Record<string, any> = {
        '0': pal[0],
        '1': pal[1],
        '2': pal[2],
        '3': pal[3],
        '4': pal[4],
        '5': [255, 255, 255],
        '6': lay.cheek || [54, 248, 255],
    };
    const exact =
        Math.abs(scaleX - 1) < 0.015 &&
        Math.abs(scaleY - 1) < 0.015 &&
        Math.abs(tilt) < 0.008 &&
        Math.abs(curl) < 0.02;

    const at = (c: any, r: any) =>
        r >= 0 && r < rows.length && c >= 0 && c < rows[r].length
            ? rows[r][c]
            : '.';
    const ct = Math.cos(-tilt),
        st = Math.sin(-tilt);
    const curlAng = -curl * 20 * D;
    const [pivX, pivY] = hd.piv;

    const dxExact = Math.round(lay.neckX - hd.cx);
    const dyExact = Math.round(lay.neckY - hd.neck);

    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            let ac, ar;
            if (exact) {
                ac = x - dxExact;
                ar = y - dyExact - top;
            } else {
                // Inverse-map screen -> head-local around (hd.cx, hd.neck)
                const u0 = x + 0.5 - lay.neckX;
                const v0 = y + 0.5 - lay.neckY;
                let ax = hd.cx + (u0 * ct - v0 * st) / scaleX;
                let ay = hd.neck + (u0 * st + v0 * ct) / scaleY;

                // Smooth curl droop warp around curl pivot if curl != 0
                if (Math.abs(curl) >= 0.02 && ay < pivY + 12 && ax > pivX - 4) {
                    const w =
                        Math.max(0, Math.min(1, (pivY + 11 - ay) / 8)) *
                        Math.max(0, Math.min(1, (ax - (pivX - 4)) / 6));
                    if (w > 0) {
                        const ang = curlAng * w;
                        const c2 = Math.cos(ang),
                            s2 = Math.sin(ang);
                        const ux = ax - pivX,
                            uy = ay - pivY;
                        ax = pivX + ux * c2 - uy * s2;
                        ay = pivY + ux * s2 + uy * c2;
                    }
                }
                ac = Math.floor(ax);
                ar = Math.floor(ay) - top;
            }

            const ch = at(ac, ar);
            if (ch === '.') continue;
            // When rescaled/tilted, drop exterior traced '0' pixels so pass 4 draws a crisp 1px outline
            if (!exact && ch === '0') {
                if (
                    at(ac - 1, ar) === '.' ||
                    at(ac + 1, ar) === '.' ||
                    at(ac, ar - 1) === '.' ||
                    at(ac, ar + 1) === '.'
                )
                    continue;
            }
            const k = y * W + x;
            col[k] = map[ch];
            layIdx[k] = li;
            noOut[k] = ch === '0' ? 1 : 0;
            isHead[k] = 1;
            if (y > headBotY[x]) headBotY[x] = y;
        }
    }
}

const BLINK_EYE = ['#....#', '.####.'];
const HAPPY_EYE = ['.###.', '#...#'];

function stampFace(lay: any, li: any, layIdx: any, col: any, noOut: any) {
    const { hd, face, pal, scale, tilt, turn, blink, happyEyes } = lay;
    const scaleX = lay.scaleX ?? scale;
    const scaleY = lay.scaleY ?? scale;
    const ink = [18, 16, 22];
    const midDark = [
        Math.round((pal[0][0] + pal[1][0]) * 0.5),
        Math.round((pal[0][1] + pal[1][1]) * 0.5),
        Math.round((pal[0][2] + pal[1][2]) * 0.5),
    ];
    const fmap: Record<string, any> = {
        '#': ink,
        w: [255, 255, 255],
        i: face.iris,
        r: [224, 128, 148],
        b: pal[0],
        m: midDark,
    };

    const exact =
        Math.abs(scaleX - 1) < 0.015 &&
        Math.abs(scaleY - 1) < 0.015 &&
        Math.abs(tilt) < 0.008 &&
        Math.abs(turn) < 0.02;
    const dxExact = Math.round(lay.x - hd.cx);
    const dyExact = Math.round(lay.y - hd.neck);
    const cr = Math.cos(tilt),
        sr = Math.sin(tilt);

    const stampPart = (st: any, isEye: any) => {
        if (!st) return;
        const rows =
            isEye && happyEyes
                ? HAPPY_EYE
                : isEye && blink
                  ? BLINK_EYE
                  : st.rows;
        const h = rows.length,
            w = rows[0].length;
        const swapped = isEye && (blink || happyEyes);
        const artX0 = st.x + (swapped ? Math.round((st.w - w) / 2) : 0);
        const artY0 = st.y + (swapped ? Math.round((st.h - h) / 2) + 1 : 0);

        if (exact) {
            for (let r = 0; r < h; r++) {
                for (let c = 0; c < w; c++) {
                    const ch = rows[r][c];
                    if (ch === '.') continue;
                    const sx = artX0 + c + dxExact;
                    const sy = artY0 + r + dyExact;
                    if (sx < 0 || sx >= W || sy < 0 || sy >= H) continue;
                    const k = sy * W + sx;
                    col[k] = fmap[ch] || ink;
                    layIdx[k] = li;
                    noOut[k] = 1;
                }
            }
            return;
        }

        // Scaled / turned / tilted stamp — pixel-art safe (NEVER drops 1px-thin brows, lashes, or mouths!)
        const cxArt = artX0 + w / 2;
        const cyArt = artY0 + h / 2;
        const relX = (cxArt - hd.cx) * (1 - 0.14 * Math.abs(turn)) + turn * 4.5;
        const relY = cyArt - hd.neck;
        const scx = lay.x + (relX * cr * scaleX - relY * sr * scaleY);
        const scy = lay.y + (relX * sr * scaleX + relY * cr * scaleY);

        // Keep each tiny pixel-art feature crisp 1:1 at its rotated/scaled anchor position across normal tilts (<= 25°)
        // so eyeL/browL and eyeR/browR follow the tilt arc cleanly with ZERO pinholes or torn 1px brows/lashes!
        const smallTilt = Math.abs(tilt) < 25 * D;
        if (smallTilt) {
            const x0 = Math.round(scx - w / 2);
            const y0 = Math.round(scy - h / 2);
            for (let r = 0; r < h; r++) {
                for (let c = 0; c < w; c++) {
                    const ch = rows[r][c];
                    if (ch === '.') continue;
                    const sx = x0 + c,
                        sy = y0 + r;
                    if (sx < 0 || sx >= W || sy < 0 || sy >= H) continue;
                    const k = sy * W + sx;
                    col[k] = fmap[ch] || ink;
                    layIdx[k] = li;
                    noOut[k] = 1;
                }
            }
            return;
        }

        // Large tilt: gap-free forward splat (every non-transparent feature pixel lands cleanly!)
        const pxScale = Math.max(1.0, Math.min(1.15, scale));
        for (let r = 0; r < h; r++) {
            for (let c = 0; c < w; c++) {
                const ch = rows[r][c];
                if (ch === '.') continue;
                const u = (c + 0.5 - w / 2) * pxScale;
                const v = (r + 0.5 - h / 2) * pxScale;
                const sx = Math.round(scx + u * cr - v * sr - 0.5);
                const sy = Math.round(scy + u * sr + v * cr - 0.5);
                if (sx < 0 || sx >= W || sy < 0 || sy >= H) continue;
                const k = sy * W + sx;
                col[k] = fmap[ch] || ink;
                layIdx[k] = li;
                noOut[k] = 1;
            }
        }
    };

    stampPart(face.eyeL, true);
    stampPart(face.eyeR, true);
    stampPart(face.browL, false);
    stampPart(face.browR, false);
    stampPart(face.mouth, false);
}

export { ASSETS };
