import { containerPresentation } from './presentation';
import { homeAssets } from './assets';
import { Icon } from './Icons';

const steps = [
    {
        art: 'answer',
        title: 'A few honest answers.',
        description:
            'Check in about your sleep, mood, stress, movement, and everyday habits. Just you, as you are.',
    },
    {
        art: 'transform',
        title: 'A little shapeshifting.',
        description:
            'Mimu takes a humanlike slime form, with an expression and a posture that reflect your past 7 days.',
    },
    {
        art: 'reflection',
        title: 'A moment for yourself.',
        description:
            'Understand what your slime is reflecting, with gentle words and a few small ideas to take with you.',
    },
] as const;

const blobSprite = 'w-[296.2%] left-[1.3%] top-[-51.7%]';
const figureSprite = 'w-[300%] left-[-100%] top-0';
const illustrationVariants = {
    answer: {
        crop: 'instruction-mimu aspect-square w-[116px] compact:w-[100px]',
        sprite: blobSprite,
    },
    blob: {
        crop: 'instruction-mimu little-blob aspect-square w-[clamp(56px,_6vw,_78px)] narrow:w-[36px] roomy-compact:w-[40px] [image-rendering:pixelated] object-cover object-center',
        sprite: blobSprite,
    },
    transform: {
        crop: 'instruction-figure aspect-[2/3] w-[clamp(72px,_7vw,_92px)] narrow:w-[52px] roomy-compact:w-[56px]',
        sprite: figureSprite,
    },
    reflection: {
        crop: 'instruction-figure aspect-[2/3] w-[92px] compact:w-[76px] z-[1]',
        sprite: figureSprite,
    },
} as const;

function Illustration({
    variant,
}: {
    variant: keyof typeof illustrationVariants;
}) {
    const { crop, sprite } = illustrationVariants[variant];
    return (
        <div className={`relative shrink-0 overflow-hidden ${crop}`}>
            <img
                className={`absolute h-auto max-w-none [image-rendering:pixelated] ${sprite}`}
                src={homeAssets.mimuFamily}
                alt=""
                loading="lazy"
                width="1254"
                height="1254"
            />
        </div>
    );
}

function StepArt({ kind }: { kind: (typeof steps)[number]['art'] }) {
    return (
        <div
            className={`step-art ${kind}-art ${styles.stepArt}`}
            aria-hidden="true"
        >
            {kind === 'answer' && (
                <>
                    <Illustration variant="answer" />
                    <span className={styles.pixelChat}>
                        <span className="block h-[2px] w-[42px] [background-image:initial] [background-color:rgb(159,_193,_156)] mx-0 my-[3px]" />
                        <span className="block h-[2px] w-[32px] [background-image:initial] [background-color:rgb(159,_193,_156)] mx-0 my-[3px]" />
                        <span className="block h-[2px] w-[22px] [background-image:initial] [background-color:rgb(159,_193,_156)] mx-0 my-[3px]" />
                    </span>
                </>
            )}
            {kind === 'transform' && (
                <div className={styles.transformPair}>
                    <Illustration variant="blob" />
                    <Icon name="arrow" className={styles.transformArrow} />
                    <Illustration variant="transform" />
                </div>
            )}
            {kind === 'reflection' && (
                <>
                    <span className={styles.reflectionWater} />
                    <Illustration variant="reflection" />
                </>
            )}
        </div>
    );
}

export function HowItWorks() {
    return (
        <section
            className={styles.howSection}
            id="how-it-works"
            aria-labelledby="how-title"
            data-figma-layer="How it works"
        >
            <div className={containerPresentation}>
                <div className="section-heading centered text-center">
                    <p className={styles.eyebrow} aria-hidden="true">
                        <Icon className="w-[17px] h-[17px]" name="leaf" />
                    </p>
                    <h2 className={styles.heading} id="how-title">
                        Reflect on <em>your past 7 days.</em>
                    </h2>
                    <p className={styles.introduction}>
                        Some days are a lot. Some are a little lighter.{' '}
                        <span className="reflection-subtitle-line block">
                            Mimu is a reflection of your past 7 days, never a
                            definition of you.
                        </span>
                    </p>
                </div>
                <div className={styles.steps}>
                    {steps.map(({ art, title, description }, index) => (
                        <article className={styles.step} key={art}>
                            <StepArt kind={art} />
                            <span
                                className={styles.stepNumber}
                                aria-label={`Step ${index + 1}`}
                            >
                                {index + 1}
                            </span>
                            <h3 className={styles.stepTitle}>{title}</h3>
                            <p className={styles.stepDescription}>
                                {description}
                            </p>
                        </article>
                    ))}
                </div>
            </div>
        </section>
    );
}

const styles = {
    stepArt: [
        'relative flex items-end justify-center h-[180px] mb-[22px] mt-0 w-full [border-bottom-width:1px]',
        '[border-bottom-style:solid] [border-bottom-color:rgba(66,_101,_92,_0.4)] mx-0 px-[8px] py-[16px]',
        'compact:items-center compact:h-[142px] compact:mb-0',
        'compact:[grid-column-start:1] compact:[grid-column-end:auto]',
        'compact:[grid-row-start:1] compact:[grid-row-end:3]',
        'compact:px-0 compact:py-[10px] compact:border-0',
        'before:absolute before:[content:""] before:w-[150px] before:h-[130px] before:[background-image:none]',
        'before:[background-color:initial] before:rounded-[50%] phone:before:w-[120px]',
        '[&.step-art.transform-art]:gap-[8px] [&.step-art.transform-art]:narrow:gap-[2px]',
        '[&.step-art.transform-art]:roomy-compact:gap-[4px]',
    ].join(' '),
    pixelChat: [
        'pixel-chat chat-large absolute block text-mint [background-image:initial]',
        '[background-color:rgb(16,_58,_58)] z-[2] right-[14px] top-[16px] w-[64px] h-[34px] px-[9px] py-[7px]',
        'border-[1px] border-solid [border-color:rgb(132,_169,_149)] rounded-[5px]',
        'compact:right-0 compact:top-0 compact:w-[54px]',
        'compact:h-[29px] compact:px-[6px] compact:py-[5px]',
        'after:absolute after:[content:""] after:w-[7px] after:h-[7px] after:[border-left-width:1px]',
        'after:[border-left-style:solid] after:[border-left-color:rgb(132,_169,_149)]',
        'after:[border-bottom-width:1px] after:[border-bottom-style:solid]',
        'after:[border-bottom-color:rgb(132,_169,_149)] after:bottom-[-5px] after:left-[8px]',
        'after:[transform:skewY(-30deg)] after:[background-image:initial] after:[background-color:rgb(16,_58,_58)]',
    ].join(' '),
    transformPair: [
        'transform-pair flex items-end justify-center gap-[8px] narrow:gap-[2px]',
        'roomy-compact:gap-[4px]',
    ].join(' '),
    transformArrow: [
        'transform-arrow static left-[auto] top-[auto] text-mint text-[20px] tracking-[2px] shrink-0',
        'self-end w-[18px] h-[18px] mt-0 mb-[34px] mx-0 phone:text-[13px]',
        'tablet:text-[14px] compact:tracking-[0px]',
        'compact:w-[12px] compact:h-[12px] compact:mb-[22px]',
    ].join(' '),
    reflectionWater: [
        'reflection-water absolute bottom-[11px] w-[130px] h-[24px] [background-image:initial]',
        '[background-color:rgb(32,_83,_81)] [box-shadow:none] border-[1px] border-solid',
        '[border-color:rgb(82,_124,_105)] rounded-[50%] compact:bottom-[10px]',
        'compact:w-[106px] compact:h-[22px]',
    ].join(' '),
    howSection: [
        'how-section theme-art section-pad pt-[48px] pb-[56px] compact:pt-[36px]',
        'compact:pb-[40px]',
    ].join(' '),
    eyebrow: [
        'eyebrow flex items-center text-[10px] font-semibold tracking-[0.18em] leading-[1.7] text-mint justify-center',
        'mb-[18px] gap-[10px] compact:text-[length:var(--text-xs)]',
    ].join(' '),
    heading: [
        'phone:text-[36px] phone:max-w-[310px]',
        'phone:leading-[1.15] phone:m-auto',
    ].join(' '),
    introduction: [
        'text-[length:var(--text-sm)] text-sage leading-[1.8] mt-[22px] max-w-[680px] [text-wrap-mode:initial]',
        '[text-wrap-style:balance] mx-auto compact:mt-[18px]',
    ].join(' '),
    steps: [
        'steps grid relative grid-cols-3 mt-[40px] mb-0 max-w-[1100px] items-stretch',
        'mx-auto gap-[20px] compact:grid-cols-1',
        'compact:max-w-[480px] compact:gap-[16px]',
        'laptop:gap-[16px]',
    ].join(' '),
    step: [
        'step block relative pt-[52px] min-w-0 pb-[26px] [background-image:initial]',
        '[background-color:rgb(16,_56,_59)] px-[24px] border-[1px] border-solid [border-color:rgb(66,_101,_92)]',
        'rounded-[12px] compact:grid compact:pt-[48px]',
        'compact:pb-[22px] compact:[grid-template-rows:auto_auto]',
        'compact:gap-y-[8px] narrow:[grid-template-columns:104px_minmax(0px,_1fr)]',
        'narrow:gap-x-[12px] narrow:px-[12px]',
        'roomy-compact:[grid-template-columns:116px_minmax(0px,_1fr)]',
        'roomy-compact:gap-x-[16px] roomy-compact:px-[16px]',
        'laptop:px-[16px]',
    ].join(' '),
    stepNumber: [
        'step-number grid items-center text-[length:var(--text-xs)] tracking-[0px] font-semibold text-mint',
        '[grid-column-start:auto] [grid-column-end:auto] [align-self:auto] absolute top-[16px] right-[16px]',
        'justify-items-center w-[28px] h-[28px] leading-[1] [background-color:rgb(18,_60,_63)]',
        '[background-image:initial] m-0 border-[1px] border-solid [border-color:rgba(180,_211,_165,_0.4)]',
        'rounded-[50%] gap-[12px]',
    ].join(' '),
    stepTitle: [
        'text-[18px] font-medium tracking-[-0.025em] mb-[10px] leading-[1.4] mt-0 mx-0',
        'compact:text-[16px] compact:mb-0',
        'compact:[grid-column-start:2] compact:[grid-column-end:auto]',
        'compact:[grid-row-start:1] compact:[grid-row-end:auto]',
        'compact:[align-self:end] laptop:text-[16px]',
    ].join(' '),
    stepDescription: [
        'text-[13px] leading-[1.8] text-sage compact:text-[length:var(--text-xs)]',
        'compact:[grid-column-start:2] compact:[grid-column-end:auto]',
        'compact:[grid-row-start:2] compact:[grid-row-end:auto]',
        'laptop:text-[12px]',
    ].join(' '),
} as const;
