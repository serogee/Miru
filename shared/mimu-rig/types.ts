export type BuildVariant = 'slender' | 'medium' | 'fuller';
export type BodyProportion =
    | 'original'
    | 'chibi'
    | 'lanky'
    | 'stubby'
    | 'sprout';
export type FormKey =
    | 'sunny'
    | 'cozy'
    | 'zippy'
    | 'flicker'
    | 'ripple'
    | 'misty'
    | 'ember'
    | 'rainy'
    | 'firefly'
    | 'sleepy'
    | 'sparky'
    | 'lantern'
    | 'moonbeam'
    | 'cloudy'
    | 'gusty'
    | 'stormy'
    | 'unassigned';

/** Pose keys and values, such as `aL` (upper-arm angle) or `sit` (0 or 1). */
export type Pose = Record<string, number>;

export interface FittedPose {
    gy: number;
    pose: Pose;
}

export type Rgb = number[];

/** Pixel data for one form. The engine reads nested fields dynamically. */
export interface FormAsset {
    palette: Rgb[];
    head: any;
    face: any;
    [key: string]: any;
}

export interface UnassignedAsset extends FormAsset {
    cheek: any;
    slimeFrames: Record<string, any>;
    miniDrop: any;
    sparkle: any;
}

export interface FormInfo {
    name: string;
    code: string;
    color: string;
    blinkable: boolean;
    sparkle: boolean;
    floating?: boolean;
}

export type Wear = Partial<
    Record<'cap' | 'glasses' | 'scarf' | 'lantern', boolean>
>;

export interface RigOptions {
    snap?: boolean;
    prop?: BodyProportion;
    headsize?: 'drawn' | 'rig';
    ground?: number;
    reduced?: boolean;
    staticPose?: boolean;
    /** Adds worn items to the rig before it is moved onto the ground. */
    cosmetics?: (rig: Rig) => void;
}

export interface Point {
    x: number;
    y: number;
}

/** A built rig: layers to rasterise plus joint and cosmetic anchor points. */
export interface Rig {
    layers: any[];
    anchors: Record<string, Point>;
    joints: Record<string, Point>;
    [key: string]: any;
}
