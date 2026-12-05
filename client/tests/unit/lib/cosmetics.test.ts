import { describe, expect, it } from 'vitest';
import {
    COSMETIC_CATALOGUE,
    STARTER_ITEMS,
    luckyOutfit,
} from '../../../../shared/cosmetics';
import {
    COSMETIC_BY_ID,
    FORMS,
    H,
    W,
    renderMimu,
} from '../../../../shared/mimu-rig';

const sum = (pixels: Uint8ClampedArray) =>
    pixels.reduce((total, value) => total + value, 0);

describe('Camp Pack', () => {
    it('draws every catalogue item in its own slot', () => {
        expect(Object.keys(COSMETIC_BY_ID).sort()).toEqual(
            COSMETIC_CATALOGUE.map((item) => item.id).sort(),
        );
        for (const item of COSMETIC_CATALOGUE) {
            expect(COSMETIC_BY_ID[item.id]!.slot).toBe(item.slot);
            expect(item.price).toBeGreaterThanOrEqual(20);
            expect(item.price).toBeLessThanOrEqual(40);
        }
    });

    it('feeling lucky only picks owned items and can pick Classic Mimu', () => {
        expect(luckyOutfit([], () => 0)).toEqual({});
        const owned = [...STARTER_ITEMS, 'dandelion'];
        for (let i = 0; i < 50; i++) {
            const outfit = luckyOutfit(owned);
            for (const id of Object.values(outfit)) expect(owned).toContain(id);
        }
        expect(luckyOutfit(owned, () => 0)).toEqual({
            head: 'acorn-cap',
            neck: 'campfire-scarf',
            hand: 'dandelion',
        });
        expect(luckyOutfit(owned, () => 0.99)).toEqual({});
    });

    it('an outfit changes the drawing and Classic Mimu draws as before', () => {
        const code = Object.values(FORMS).find((form) => form.code)!.code;
        const plain = renderMimu({ code });
        expect(sum(renderMimu({ code, outfit: null }))).toBe(sum(plain));
        expect(sum(renderMimu({ code, outfit: {} }))).toBe(sum(plain));
        const worn = renderMimu({
            code,
            outfit: { head: 'acorn-cap', hand: 'pond-lantern' },
        });
        expect(worn).toHaveLength(W * H * 4);
        expect(sum(worn)).not.toBe(sum(plain));
    });

    it('keeps held items above the ground when Mimu sits', () => {
        for (const form of Object.values(FORMS)) {
            const pixels = renderMimu({
                code: form.code,
                pose: 'sit',
                outfit: { hand: 'tiny-umbrella' },
            });
            // The bottom row stays clear, so nothing pokes through the ground.
            const bottom = pixels.subarray((H - 1) * W * 4);
            expect(bottom.every((value, i) => i % 4 !== 3 || value === 0)).toBe(
                true,
            );
        }
    });
});
