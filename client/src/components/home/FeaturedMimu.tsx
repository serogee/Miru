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
        alt: 'Sunny Mimu stands tall with bright open eyes, a cheerful smile and an easy welcoming gesture',
        description:
            'Well-rested and ready to wander. A little sunshine, with room to breathe.',
    },
    {
        name: 'Sleepy Mimu',
        code: 'SPCD',
        kind: 'sleepy',
        icon: 'moon',
        image: homeAssets.sleepyMimu,
        alt: 'Sleepy Mimu dozes with closed eyes and a tiny yawn, its hands resting in its lap',
        description:
            'Heavy eyelids and a light heart. Happily drifting into the slow lane.',
    },
    {
        name: 'Stormy Mimu',
        code: 'SLTD',
        kind: 'stormy',
        icon: 'cloud',
        image: homeAssets.stormyMimu,
        alt: 'Stormy Mimu slumps with heavy eyelids and a tired flat mouth, one hand resting at its temple',
        description:
            'A crowded mind and a battery blinking low. It’s been a heavy week on sleepy shoulders.',
    },
    {
        name: 'Ember Mimu',
        code: 'RLTE',
        kind: 'ember',
        icon: 'bolt',
        image: homeAssets.emberMimu,
        alt: 'Ember Mimu stands awake and firmly planted with open eyes, a small frown and tense raised shoulders',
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
            <div className={containerPresentation}>
                <div className={styles.galleryHeading}>
                    <div>
                        <p className={styles.eyebrow} aria-hidden="true">
                            <span className="text-[18px]">✦</span>
                        </p>
                        <h2 className={styles.heading} id="gallery-title">
                            <span className={styles.titleLine}>Which Mimu</span>{' '}
                            <span className={styles.titleLine}>
                                {'are you '}
                                <em className="[color:rgb(109,_134,_89)]">
                                    today?
                                </em>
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
                        <Link
                            to={`/mimu-forms/${form.code.toLowerCase()}`}
                            className={`slime-card ${form.kind}-card ${styles.card} text-inherit no-underline`}
                            key={form.code}
                            aria-label={`${form.name}, ${form.code}: ${form.description}`}
                        >
                            <div className={styles.slimeCardTop}>
                                <span className={styles.mimuCode}>
                                    {form.code}
                                </span>
                                <Icon
                                    className="w-[19px] h-[19px] [stroke-width:1.2] phone:w-[16px] phone:h-[16px]"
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
                            <div className="slime-card-copy [overflow-wrap:anywhere] mt-[12px]">
                                <h3 className={styles.formName}>{form.name}</h3>
                                <p className="text-[length:var(--text-sm)] leading-[1.7] [color:rgb(83,_103,_91)] max-w-[25ch]">
                                    {form.description}
                                </p>
                            </div>
                        </Link>
                    ))}
                </div>
                <div className="all-forms-link mt-[32px] flex justify-center phone:mt-[28px]">
                    <Link className={styles.formsButton} to="/mimu">
                        Explore all 16 Mimu forms
                    </Link>
                </div>
                <div className="gallery-bottom block mt-[16px] text-center">
                    <p className="text-[length:var(--text-sm)] [color:rgb(102,_119,_95)] leading-[1.8] m-0">
                        16 forms. Plenty of room for a mixed week.
                        <br />
                        <span className="[color:rgb(47,_83,_69)]">
                            There’s no best slime to be.
                        </span>
                    </p>
                </div>
            </div>
        </section>
    );
}

const styles = {
    gallerySection: [
        'gallery-section section-pad pt-[56px] pb-[48px] relative text-ink bg-cream [background-image:none]',
        'compact:pt-[36px] compact:pb-[40px]',
    ].join(' '),
    galleryHeading: [
        'gallery-heading flex items-start justify-between mb-[40px] flex-col gap-[20px]',
        'compact:mb-[30px]',
    ].join(' '),
    eyebrow: [
        'eyebrow flex items-center text-[length:var(--text-xs)] font-semibold tracking-[0.18em] leading-[1.7]',
        '[color:rgb(89,_113,_91)] mb-[15px] gap-[10px] compact:tracking-[0.1em]',
        'phone:max-w-none tablet:max-w-[220px]',
    ].join(' '),
    heading: [
        'text-[60px] phone:text-[49px] tablet:text-[45px]',
        'mid-size:text-[52px]',
    ].join(' '),
    titleLine: [
        'inline-block [white-space-collapse:collapse] [text-wrap-mode:nowrap]',
        'phone:[text-wrap-mode:wrap]',
    ].join(' '),
    galleryIntro: [
        'gallery-intro text-[length:var(--text-sm)] leading-[1.85] [color:rgb(84,_105,_91)] max-w-[860px] w-full',
        'p-0 compact:max-w-[620px]',
    ].join(' '),
    slimeGallery: [
        'slime-gallery grid grid-cols-2 gap-[16px] expanded:grid-cols-4',
        'phone:gap-[10px]',
        'tablet:gap-[15px]',
    ].join(' '),
    card: [
        '[background-image:initial] min-h-[410px] [transition-duration:0.25s,_0.25s]',
        '[transition-timing-function:ease,_ease] [transition-delay:0s,_0s]',
        '[transition-property:transform,_box-shadow] h-auto flex flex-col p-[20px] border-[1px] border-solid',
        'rounded-[8px] overflow-hidden phone:min-h-[356px] phone:px-[12px]',
        'phone:py-[14px] tablet:min-h-[382px]',
        'tablet:p-[18px] laptop:min-h-[398px]',
        'laptop:px-[14px] laptop:py-[16px]',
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
        'phone:gap-[4px]',
    ].join(' '),
    mimuCode: [
        'mimu-code font-semibold text-[length:var(--text-xs)] leading-[1.6]',
        '[font-family:"DM_Sans",_sans-serif] tracking-[0.08em] [color:rgb(56,_89,_77)] max-w-[150px] px-[9px]',
        'py-[4px] border-[1px] border-solid [border-color:rgb(167,_183,_160)] rounded-[30px]',
        'phone:px-[7px] phone:py-[3px]',
    ].join(' '),
    spriteStage: [
        'sprite-stage relative flex items-end justify-center h-[242px] shrink-0 phone:h-[190px]',
        'tablet:h-[220px] laptop:h-[216px]',
    ].join(' '),
    featuredMimu: [
        'featured-mimu pointer-events-none relative w-auto h-[272px] max-w-full object-contain',
        '[image-rendering:pixelated] z-[1] phone:h-[214px]',
        'phone:max-w-[calc(100%_+_12px)] tablet:h-[244px]',
        'laptop:h-[244px]',
    ].join(' '),
    spriteGround: [
        'sprite-ground absolute bottom-[14px] left-[50%] [transform:translateX(-50%)] w-[74px] h-[10px]',
        '[background-image:initial] [background-color:rgba(150,_170,_140,_0.333)] rounded-[50%]',
        'phone:bottom-[24px]',
    ].join(' '),
    formName: [
        'font-display font-[450] tracking-[-0.045em] text-[25px] leading-[1.2] mb-[10px]',
        'phone:text-[22px] laptop:text-[23px]',
    ].join(' '),
    formsButton: [
        buttonPresentation,
        'button-forms min-h-[48px] [color:rgb(56,_89,_77)] text-[14px] font-medium [background-color:transparent]',
        '[background-image:initial] px-[22px] py-[14px] [border-color:rgb(168,_185,_154)] rounded-[7px] gap-[27px]',
        '[&:hover]:[background-color:rgb(230,_233,_211)] [&:hover]:[border-color:rgb(109,_138,_100)]',
    ].join(' '),
} as const;
