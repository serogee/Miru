import { containerPresentation, buttonPresentation } from './presentation';
import { Link } from 'react-router';
import { homeAssets } from './assets';
import { Icon, type IconName } from './Icons';

interface FeaturedForm {
    name: string;
    code: string;
    kind: string;
    icon: IconName;
    image: string;
    alt: string;
    description: string;
}

const forms: FeaturedForm[] = [
    {
        name: 'Sunny Mimu',
        code: 'RPCE',
        kind: 'sunny',
        icon: 'sun',
        image: homeAssets.sunnyMimu,
        alt: 'Alert blue Mimu smiling with an upright, open stance',
        description:
            'Well-rested and ready to wander. A little sunshine, with room to breathe.',
    },
    {
        name: 'Sleepy Mimu',
        code: 'SPCD',
        kind: 'sleepy',
        icon: 'moon',
        image: homeAssets.sleepyMimu,
        alt: 'Sleepy blue Mimu nodding off, with a drooping head, closed eyelids and a tiny yawning mouth',
        description:
            'Heavy eyelids and a light heart. Happily drifting into the slow lane.',
    },
    {
        name: 'Stormy Mimu',
        code: 'SLTD',
        kind: 'stormy',
        icon: 'cloud',
        image: homeAssets.stormyMimu,
        alt: 'Exhausted blue Mimu with heavy eyes, slumped shoulders and a hand against its temple',
        description:
            'A crowded mind and a battery blinking low. It’s been a heavy week on sleepy shoulders.',
    },
    {
        name: 'Ember Mimu',
        code: 'RLTE',
        kind: 'ember',
        icon: 'bolt',
        image: homeAssets.emberMimu,
        alt: 'Awake blue Mimu standing upright with steady open eyes, a small frown, gently raised shoulders and both feet planted',
        description:
            'Rested and carrying a few clouds. There’s still a spark in you, even when the week feels heavy.',
    },
];

export function FeaturedMimu() {
    return (
        <section
            className={styles.gallerySection}
            id="meet-mimu"
            aria-labelledby="gallery-title"
            data-figma-layer="Meet the slime forms"
        >
            <div className={styles.homeContainer}>
                <div className={styles.galleryHeading}>
                    <div>
                        <p className={styles.eyebrow} aria-hidden="true">
                            <span className={styles.eyebrowMark}>✦</span>
                        </p>
                        <h2 className={styles.heading} id="gallery-title">
                            <span className={styles.titleLine}>Which Mimu</span>{' '}
                            <span className={styles.titleLineSecond}>
                                {'are you '}
                                <em className={styles.titleAccent}>today?</em>
                            </span>
                        </h2>
                    </div>
                    <p className={styles.galleryIntro}>
                        A little sunny, a little sleepy, or a bit of everything,
                        your Mimu can change with every check-in. There are 16
                        forms to meet. Here are four of them.
                    </p>
                </div>
                <div className={styles.slimeGallery}>
                    {forms.map((form) => (
                        <article
                            className={`slime-card ${form.kind}-card ${styles.card}`}
                            key={form.code}
                            tabIndex={0}
                            aria-label={`${form.name}, ${form.code}: ${form.description}`}
                        >
                            <div className={styles.slimeCardTop}>
                                <span className={styles.mimuCode}>
                                    {form.code}
                                </span>
                                <Icon
                                    className={styles.formIcon}
                                    name={form.icon}
                                />
                            </div>
                            <div className={styles.spriteStage}>
                                <img
                                    className={styles.featuredMimu}
                                    src={form.image}
                                    alt={form.alt}
                                    loading="lazy"
                                    width="1024"
                                    height="1536"
                                />
                                <span
                                    className={styles.spriteGround}
                                    aria-hidden="true"
                                />
                            </div>
                            <div className={styles.slimeCardCopy}>
                                <h3 className={styles.formName}>{form.name}</h3>
                                <p className={styles.formDescription}>
                                    {form.description}
                                </p>
                            </div>
                        </article>
                    ))}
                </div>
                <div className={styles.allFormsLink}>
                    <Link className={styles.formsButton} to="/mimu">
                        Explore all 16 Mimu forms
                    </Link>
                </div>
                <div className={styles.galleryBottom}>
                    <p className={styles.galleryNote}>
                        16 forms. Plenty of room for a mixed week.
                        <br />
                        <span className={styles.galleryNoteLine}>
                            There’s no best slime to be.
                        </span>
                    </p>
                </div>
            </div>
        </section>
    );
}

// Exact presentation values; scene coordinates remain in parallax.css.
const styles = {
    gallerySection: [
        'gallery-section section-pad pt-[56px] pb-[48px] relative text-ink bg-cream [background-image:none]',
        '[@media(width<=760px)]:pt-[36px] [@media(width<=760px)]:pb-[40px]',
    ].join(' '),
    homeContainer: containerPresentation,
    galleryHeading: [
        'gallery-heading flex items-start justify-between mb-[40px] flex-col gap-[20px]',
        '[@media(width<=760px)]:mb-[30px]',
    ].join(' '),
    eyebrow: [
        'eyebrow flex items-center text-[length:var(--text-xs)] font-[600] tracking-[0.18em] leading-[1.7]',
        '[color:rgb(89,_113,_91)] mb-[15px] gap-[10px] [@media(width<=760px)]:tracking-[0.1em]',
        '[@media(width<=480px)]:max-w-[none] [@media(width>480px)_and_(width<=760px)]:max-w-[220px]',
    ].join(' '),
    eyebrowMark: 'text-[18px]',
    heading: [
        'text-[60px] [@media(width<=480px)]:text-[49px] [@media(width>480px)_and_(width<=760px)]:text-[45px]',
        '[@media(width>760px)_and_(width<=1100px)]:text-[52px]',
    ].join(' '),
    titleLine: [
        'inline-block [white-space-collapse:collapse] [text-wrap-mode:nowrap]',
        '[@media(width<=480px)]:[text-wrap-mode:wrap]',
    ].join(' '),
    titleLineSecond: [
        'inline-block [white-space-collapse:collapse] [text-wrap-mode:nowrap]',
        '[@media(width<=480px)]:[text-wrap-mode:wrap]',
    ].join(' '),
    titleAccent: '[color:rgb(109,_134,_89)]',
    galleryIntro: [
        'gallery-intro text-[length:var(--text-sm)] leading-[1.85] [color:rgb(84,_105,_91)] max-w-[860px] w-[100%]',
        'p-[0px] [@media(width<=760px)]:max-w-[620px]',
    ].join(' '),
    slimeGallery: [
        'slime-gallery grid [grid-template-columns:repeat(4,_1fr)] gap-[16px]',
        '[@media(width<=760px)]:[grid-template-columns:repeat(2,_1fr)] [@media(width<=480px)]:gap-[10px]',
        '[@media(width>480px)_and_(width<=760px)]:gap-[15px]',
    ].join(' '),
    card: [
        '[background-image:initial] min-h-[410px] [transition-duration:0.25s,_0.25s]',
        '[transition-timing-function:ease,_ease] [transition-delay:0s,_0s]',
        '[transition-property:transform,_box-shadow] h-[auto] flex flex-col p-[20px] border-[1px] border-solid',
        'rounded-[8px] overflow-hidden [@media(width<=480px)]:min-h-[356px] [@media(width<=480px)]:px-[12px]',
        '[@media(width<=480px)]:py-[14px] [@media(width>480px)_and_(width<=760px)]:min-h-[382px]',
        '[@media(width>480px)_and_(width<=760px)]:p-[18px] [@media(width>=761px)_and_(width<=1100px)]:min-h-[398px]',
        '[@media(width>=761px)_and_(width<=1100px)]:px-[14px] [@media(width>=761px)_and_(width<=1100px)]:py-[16px]',
        '[&:hover]:[transform:translateY(-7px)] [&:hover]:[box-shadow:rgb(208,_213,_189)_0px_9px_0px]',
        'motion-reduce:[&:hover]:[transform:none] focus-visible:[transform:translateY(-7px)]',
        'focus-visible:[box-shadow:rgb(208,_213,_189)_0px_9px_0px] motion-reduce:focus-visible:[transform:none]',
        '[&.slime-card.sunny-card]:[background-color:rgb(230,_233,_211)]',
        '[&.slime-card.sunny-card]:[border-color:rgb(203,_209,_184)]',
        '[&.slime-card.sleepy-card]:[background-color:rgb(227,_231,_223)]',
        '[&.slime-card.sleepy-card]:[border-color:rgb(204,_211,_202)]',
        '[&.slime-card.stormy-card]:[background-color:rgb(222,_231,_225)]',
        '[&.slime-card.stormy-card]:[border-color:rgb(200,_210,_202)]',
        '[&.slime-card.ember-card]:[background-color:rgb(233,_228,_208)]',
        '[&.slime-card.ember-card]:[border-color:rgb(203,_209,_184)]',
    ].join(' '),
    slimeCardTop: [
        'slime-card-top flex items-center justify-between [color:rgb(98,_116,_91)] gap-[12px]',
        '[@media(width<=480px)]:gap-[4px]',
    ].join(' '),
    mimuCode: [
        'mimu-code [font-style:normal] [font-variant-caps:normal] [font-variant-ligatures:normal]',
        '[font-variant-numeric:normal] [font-variant-east-asian:normal] [font-variant-alternates:normal]',
        '[font-size-adjust:none] [font-language-override:normal] [font-kerning:auto] [font-optical-sizing:auto]',
        '[font-feature-settings:normal] [font-variation-settings:normal] [font-variant-position:normal]',
        '[font-variant-emoji:normal] font-[600] [font-stretch:normal] text-[length:var(--text-xs)] leading-[1.6]',
        '[font-family:"DM_Sans",_sans-serif] tracking-[0.08em] [color:rgb(56,_89,_77)] max-w-[150px] px-[9px]',
        'py-[4px] border-[1px] border-solid [border-color:rgb(167,_183,_160)] rounded-[30px]',
        '[@media(width<=480px)]:px-[7px] [@media(width<=480px)]:py-[3px]',
    ].join(' '),
    formIcon:
        'w-[19px] h-[19px] [stroke-width:1.2] [@media(width<=480px)]:w-[16px] [@media(width<=480px)]:h-[16px]',
    spriteStage: [
        'sprite-stage relative flex items-end justify-center h-[242px] shrink-0 [@media(width<=480px)]:h-[190px]',
        '[@media(width>480px)_and_(width<=760px)]:h-[220px] [@media(width>=761px)_and_(width<=1100px)]:h-[216px]',
    ].join(' '),
    featuredMimu: [
        'featured-mimu pointer-events-none relative w-[auto] h-[272px] max-w-[100%] [object-fit:contain]',
        '[image-rendering:pixelated] z-[1] [@media(width<=480px)]:h-[214px]',
        '[@media(width<=480px)]:max-w-[calc(100%_+_12px)] [@media(width>480px)_and_(width<=760px)]:h-[244px]',
        '[@media(width>=761px)_and_(width<=1100px)]:h-[244px]',
    ].join(' '),
    spriteGround: [
        'sprite-ground absolute bottom-[14px] left-[50%] [transform:translateX(-50%)] w-[74px] h-[10px]',
        '[background-image:initial] [background-color:rgba(150,_170,_140,_0.333)] rounded-[50%]',
        '[@media(width<=480px)]:bottom-[24px]',
    ].join(' '),
    slimeCardCopy: 'slime-card-copy [overflow-wrap:anywhere] mt-[12px]',
    formName: [
        'font-display font-[450] tracking-[-0.045em] text-[25px] leading-[1.2] mb-[10px]',
        '[@media(width<=480px)]:text-[22px] [@media(width>=761px)_and_(width<=1100px)]:text-[23px]',
    ].join(' '),
    formDescription:
        'text-[length:var(--text-sm)] leading-[1.7] [color:rgb(83,_103,_91)] max-w-[25ch]',
    allFormsLink:
        'all-forms-link mt-[32px] flex justify-center [@media(width<=480px)]:mt-[28px]',
    formsButton: [
        buttonPresentation,
        'button-forms min-h-[48px] [color:rgb(56,_89,_77)] text-[14px] font-[500] [background-color:transparent]',
        '[background-image:initial] px-[22px] py-[14px] [border-color:rgb(168,_185,_154)] rounded-[7px] gap-[27px]',
        '[&:hover]:[background-color:rgb(230,_233,_211)] [&:hover]:[border-color:rgb(109,_138,_100)]',
    ].join(' '),
    galleryBottom: [
        'gallery-bottom block items-center justify-between mt-[16px] text-center [@media(width<=480px)]:items-start',
        '[@media(width<=480px)]:flex-col [@media(width<=480px)]:gap-[18px]',
        '[@media(width>480px)_and_(width<=760px)]:gap-[20px]',
    ].join(' '),
    galleryNote:
        'text-[length:var(--text-sm)] [color:rgb(102,_119,_95)] leading-[1.8] m-[0px]',
    galleryNoteLine: '[color:rgb(47,_83,_69)]',
} as const;
