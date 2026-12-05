/**
 * The Camp Pack catalogue: what each item is called, where it sits on Mimu and
 * what it costs in Dew. Dew is free and only earned by showing up, so nothing
 * here is rare, limited or sold for money.
 */
export type CosmeticSlot = 'head' | 'face' | 'neck' | 'hand';

export interface CosmeticEntry {
    id: string;
    slot: CosmeticSlot;
    name: string;
    /** Dew needed to unlock the item: 20 to 40, so each is 1 to 3 check-ins away. */
    price: number;
}

export const COSMETIC_SLOTS: CosmeticSlot[] = ['head', 'face', 'neck', 'hand'];

export const COSMETIC_CATALOGUE: CosmeticEntry[] = [
    { id: 'acorn-cap', slot: 'head', name: 'Acorn Cap', price: 20 },
    { id: 'clover-sprout', slot: 'head', name: 'Clover Sprout', price: 25 },
    { id: 'mushroom-hat', slot: 'head', name: 'Mushroom Hat', price: 30 },
    { id: 'flower-crown', slot: 'head', name: 'Flower Crown', price: 35 },
    { id: 'leaf-hood', slot: 'head', name: 'Leaf Hood', price: 40 },
    { id: 'reading-glasses', slot: 'face', name: 'Reading Glasses', price: 20 },
    { id: 'round-sunnies', slot: 'face', name: 'Round Sunnies', price: 30 },
    { id: 'blush-stickers', slot: 'face', name: 'Blush Stickers', price: 25 },
    { id: 'campfire-scarf', slot: 'neck', name: 'Campfire Scarf', price: 20 },
    { id: 'starlight-scarf', slot: 'neck', name: 'Starlight Scarf', price: 40 },
    { id: 'leaf-bandana', slot: 'neck', name: 'Leaf Bandana', price: 25 },
    { id: 'pond-lantern', slot: 'hand', name: 'Pond Lantern', price: 30 },
    { id: 'dandelion', slot: 'hand', name: 'Dandelion', price: 20 },
    { id: 'tiny-umbrella', slot: 'hand', name: 'Tiny Umbrella', price: 35 },
];

export const COSMETIC_ENTRY_BY_ID: Record<string, CosmeticEntry> =
    Object.fromEntries(COSMETIC_CATALOGUE.map((item) => [item.id, item]));

/** Items everyone receives with the starter gift. */
export const STARTER_ITEMS = ['acorn-cap', 'campfire-scarf'];

/** An outfit by slot. A missing slot is left bare. */
export type OutfitPick = Partial<Record<CosmeticSlot, string>>;

/**
 * I'm feeling lucky: picks one owned item or nothing for each slot. It never
 * picks an item that is not owned, so it can return Classic Mimu.
 */
export function luckyOutfit(
    owned: string[],
    random: () => number = Math.random,
): OutfitPick {
    const outfit: OutfitPick = {};
    for (const slot of COSMETIC_SLOTS) {
        const choices = COSMETIC_CATALOGUE.filter(
            (item) => item.slot === slot && owned.includes(item.id),
        );
        const index = Math.floor(random() * (choices.length + 1));
        if (index < choices.length) outfit[slot] = choices[index]!.id;
    }
    return outfit;
}
