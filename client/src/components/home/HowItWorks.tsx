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
            'Mimu takes a humanlike slime form, with an expression and a posture that reflect your week.',
    },
    {
        art: 'reflection',
        title: 'A moment for yourself.',
        description:
            'Understand what your slime is reflecting, with gentle words and a few small ideas to take with you.',
    },
] as const;

function Illustration({
    figure = false,
    little = false,
}: {
    figure?: boolean;
    little?: boolean;
}) {
    return (
        <div
            className={`${
                figure
                    ? 'instruction-figure'
                    : `instruction-mimu${little ? ' little-blob' : ''}`
            } ${styles.instructionCrop}`}
        >
            <img
                className={styles.instructionSprite}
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
                    <Illustration />
                    <span className={styles.pixelChat}>
                        <span className={styles.chatLine} />
                        <span className={styles.chatLineSecond} />
                        <span className={styles.chatLineLast} />
                    </span>
                </>
            )}
            {kind === 'transform' && (
                <div className={styles.transformPair}>
                    <Illustration little />
                    <Icon name="arrow" className={styles.transformArrow} />
                    <Illustration figure />
                </div>
            )}
            {kind === 'reflection' && (
                <>
                    <span className={styles.reflectionWater} />
                    <Illustration figure />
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
            <div className={styles.homeContainer}>
                <div className={styles.sectionHeading}>
                    <p className={styles.eyebrow} aria-hidden="true">
                        <Icon className={styles.sectionIcon} name="leaf" />
                    </p>
                    <h2 className={styles.heading} id="how-title">
                        Reflect on <em>your week.</em>
                    </h2>
                    <p className={styles.introduction}>
                        Some weeks are a lot. Some are a little lighter.{' '}
                        <span className={styles.reflectionSubtitleLine}>
                            Mimu is a reflection of your week, never a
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

// Exact presentation values; scene coordinates remain in parallax.css.
const styles = {
    instructionCrop: [
        'relative shrink-0 top-[auto] left-[auto] right-[auto] bottom-[auto] overflow-hidden',
        '[.answer-art_&.instruction-mimu]:[aspect-ratio:1_/_1] [.answer-art_&.instruction-mimu]:w-[116px]',
        '[.answer-art_&.instruction-mimu]:h-[auto]',
        '[.answer-art_&.instruction-mimu]:[@media(width<=760px)]:w-[100px]',
        '[.transform-art_&.instruction-mimu.little-blob]:[aspect-ratio:1_/_1]',
        '[.transform-art_&.instruction-mimu.little-blob]:w-[clamp(56px,_6vw,_78px)]',
        '[.transform-art_&.instruction-mimu.little-blob]:[image-rendering:pixelated]',
        '[.transform-art_&.instruction-mimu.little-blob]:[object-fit:cover]',
        '[.transform-art_&.instruction-mimu.little-blob]:[object-position:center_center]',
        '[.transform-art_&.instruction-mimu.little-blob]:h-[auto]',
        '[.transform-art_&.instruction-mimu.little-blob]:[@media(width<=350px)]:w-[36px]',
        '[.transform-art_&.instruction-mimu.little-blob]:[@media(width>350px)_and_(width<=760px)]:w-[40px]',
        '[.transform-art_&.instruction-figure]:[aspect-ratio:2_/_3]',
        '[.transform-art_&.instruction-figure]:w-[clamp(72px,_7vw,_92px)]',
        '[.transform-art_&.instruction-figure]:[transform:none]',
        '[.transform-art_&.instruction-figure]:[@media(width<=350px)]:w-[52px]',
        '[.transform-art_&.instruction-figure]:[@media(width>350px)_and_(width<=760px)]:w-[56px]',
        '[.reflection-art_&.instruction-figure]:[aspect-ratio:2_/_3]',
        '[.reflection-art_&.instruction-figure]:w-[92px] [.reflection-art_&.instruction-figure]:[transform:none]',
        '[.reflection-art_&.instruction-figure]:z-[1]',
        '[.reflection-art_&.instruction-figure]:[@media(width<=760px)]:w-[76px]',
    ].join(' '),
    instructionSprite: [
        'absolute h-[auto] max-w-[none] [image-rendering:pixelated] [.answer-art_.instruction-mimu_&]:w-[296.2%]',
        '[.answer-art_.instruction-mimu_&]:left-[1.3%] [.answer-art_.instruction-mimu_&]:top-[-51.7%]',
        '[.transform-art_.instruction-mimu_&]:w-[296.2%] [.transform-art_.instruction-mimu_&]:left-[1.3%]',
        '[.transform-art_.instruction-mimu_&]:top-[-51.7%] [.transform-art_.instruction-figure_&]:w-[300%]',
        '[.transform-art_.instruction-figure_&]:left-[-100%] [.transform-art_.instruction-figure_&]:top-[0px]',
        '[.reflection-art_.instruction-figure_&]:w-[300%] [.reflection-art_.instruction-figure_&]:left-[-100%]',
        '[.reflection-art_.instruction-figure_&]:top-[0px]',
    ].join(' '),
    stepArt: [
        'relative flex items-end justify-center h-[180px] mb-[22px] mt-[0px] w-[100%] [border-bottom-width:1px]',
        '[border-bottom-style:solid] [border-bottom-color:rgba(66,_101,_92,_0.4)] mx-[0px] px-[8px] py-[16px]',
        '[@media(width<=760px)]:items-center [@media(width<=760px)]:h-[142px] [@media(width<=760px)]:mb-[0px]',
        '[@media(width<=760px)]:[grid-column-start:1] [@media(width<=760px)]:[grid-column-end:auto]',
        '[@media(width<=760px)]:[grid-row-start:1] [@media(width<=760px)]:[grid-row-end:3]',
        '[@media(width<=760px)]:px-[0px] [@media(width<=760px)]:py-[10px] [@media(width<=760px)]:border-[0px]',
        'before:absolute before:[content:""] before:w-[150px] before:h-[130px] before:[background-image:none]',
        'before:[background-color:initial] before:rounded-[50%] [@media(width<=480px)]:before:w-[120px]',
        '[&.step-art.transform-art]:gap-[8px] [&.step-art.transform-art]:[@media(width<=350px)]:gap-[2px]',
        '[&.step-art.transform-art]:[@media(width>350px)_and_(width<=760px)]:gap-[4px]',
    ].join(' '),
    pixelChat: [
        'pixel-chat chat-large absolute block text-mint [background-image:initial]',
        '[background-color:rgb(16,_58,_58)] z-[2] right-[14px] top-[16px] w-[64px] h-[34px] px-[9px] py-[7px]',
        'border-[1px] border-solid [border-color:rgb(132,_169,_149)] rounded-[5px]',
        '[@media(width<=760px)]:right-[0px] [@media(width<=760px)]:top-[0px] [@media(width<=760px)]:w-[54px]',
        '[@media(width<=760px)]:h-[29px] [@media(width<=760px)]:px-[6px] [@media(width<=760px)]:py-[5px]',
        'after:absolute after:[content:""] after:w-[7px] after:h-[7px] after:[border-left-width:1px]',
        'after:[border-left-style:solid] after:[border-left-color:rgb(132,_169,_149)]',
        'after:[border-bottom-width:1px] after:[border-bottom-style:solid]',
        'after:[border-bottom-color:rgb(132,_169,_149)] after:bottom-[-5px] after:left-[8px]',
        'after:[transform:skewY(-30deg)] after:[background-image:initial] after:[background-color:rgb(16,_58,_58)]',
    ].join(' '),
    chatLine:
        'block h-[2px] w-[42px] [background-image:initial] [background-color:rgb(159,_193,_156)] mx-[0px] my-[3px]',
    chatLineSecond:
        'block h-[2px] w-[32px] [background-image:initial] [background-color:rgb(159,_193,_156)] mx-[0px] my-[3px]',
    chatLineLast:
        'block h-[2px] w-[22px] [background-image:initial] [background-color:rgb(159,_193,_156)] mx-[0px] my-[3px]',
    transformPair: [
        'transform-pair flex items-end justify-center gap-[8px] [@media(width<=350px)]:gap-[2px]',
        '[@media(width>350px)_and_(width<=760px)]:gap-[4px]',
    ].join(' '),
    transformArrow: [
        'transform-arrow [position:static] left-[auto] top-[auto] text-mint text-[20px] tracking-[2px] shrink-0',
        '[align-self:flex-end] w-[18px] h-[18px] mt-[0px] mb-[34px] mx-[0px] [@media(width<=480px)]:text-[13px]',
        '[@media(width>480px)_and_(width<=760px)]:text-[14px] [@media(width<=760px)]:tracking-[0px]',
        '[@media(width<=760px)]:w-[12px] [@media(width<=760px)]:h-[12px] [@media(width<=760px)]:mb-[22px]',
    ].join(' '),
    reflectionWater: [
        'reflection-water absolute bottom-[11px] w-[130px] h-[24px] [background-image:initial]',
        '[background-color:rgb(32,_83,_81)] [box-shadow:none] border-[1px] border-solid',
        '[border-color:rgb(82,_124,_105)] rounded-[50%] [@media(width<=760px)]:bottom-[10px]',
        '[@media(width<=760px)]:w-[106px] [@media(width<=760px)]:h-[22px]',
    ].join(' '),
    howSection: [
        'how-section section-pad pt-[48px] pb-[56px] [@media(width<=760px)]:pt-[36px]',
        '[@media(width<=760px)]:pb-[40px]',
    ].join(' '),
    homeContainer: containerPresentation,
    sectionHeading: 'section-heading centered text-center',
    eyebrow: [
        'eyebrow flex items-center text-[10px] font-[600] tracking-[0.18em] leading-[1.7] text-mint justify-center',
        'mb-[18px] gap-[10px] [@media(width<=760px)]:text-[length:var(--text-xs)]',
    ].join(' '),
    sectionIcon: 'w-[17px] h-[17px]',
    heading: [
        '[@media(width<=480px)]:text-[36px] [@media(width<=480px)]:max-w-[310px]',
        '[@media(width<=480px)]:leading-[1.15] [@media(width<=480px)]:m-[auto]',
    ].join(' '),
    introduction: [
        'text-[length:var(--text-sm)] text-sage leading-[1.8] mt-[22px] max-w-[680px] [text-wrap-mode:initial]',
        '[text-wrap-style:balance] mx-[auto] [@media(width<=760px)]:mt-[18px]',
    ].join(' '),
    reflectionSubtitleLine: 'reflection-subtitle-line block',
    steps: [
        'steps grid relative [grid-template-columns:repeat(3,_1fr)] mt-[40px] mb-[0px] max-w-[1100px] items-stretch',
        'mx-[auto] gap-[20px] [@media(width<=760px)]:[grid-template-columns:1fr]',
        '[@media(width<=760px)]:max-w-[480px] [@media(width<=760px)]:gap-[16px]',
        '[@media(width>=761px)_and_(width<=1100px)]:gap-[16px]',
    ].join(' '),
    step: [
        'step block relative pt-[52px] min-w-[0px] pb-[26px] [background-image:initial]',
        '[background-color:rgb(16,_56,_59)] px-[24px] border-[1px] border-solid [border-color:rgb(66,_101,_92)]',
        'rounded-[12px] [@media(width<=760px)]:grid [@media(width<=760px)]:pt-[48px]',
        '[@media(width<=760px)]:pb-[22px] [@media(width<=760px)]:[grid-template-rows:auto_auto]',
        '[@media(width<=760px)]:gap-y-[8px] [@media(width<=350px)]:[grid-template-columns:104px_minmax(0px,_1fr)]',
        '[@media(width<=350px)]:gap-x-[12px] [@media(width<=350px)]:px-[12px]',
        '[@media(width>350px)_and_(width<=760px)]:[grid-template-columns:116px_minmax(0px,_1fr)]',
        '[@media(width>350px)_and_(width<=760px)]:gap-x-[16px] [@media(width>350px)_and_(width<=760px)]:px-[16px]',
        '[@media(width>=761px)_and_(width<=1100px)]:px-[16px]',
    ].join(' '),
    stepNumber: [
        'step-number grid items-center text-[length:var(--text-xs)] tracking-[0px] font-[600] text-mint',
        '[grid-column-start:auto] [grid-column-end:auto] [align-self:auto] absolute top-[16px] right-[16px]',
        '[justify-items:center] w-[28px] h-[28px] leading-[1] [background-color:rgb(18,_60,_63)]',
        '[background-image:initial] m-[0px] border-[1px] border-solid [border-color:rgba(180,_211,_165,_0.4)]',
        'rounded-[50%] gap-[12px]',
    ].join(' '),
    stepTitle: [
        'text-[18px] font-[500] tracking-[-0.025em] mb-[10px] leading-[1.4] mt-[0px] mx-[0px]',
        '[@media(width<=760px)]:text-[16px] [@media(width<=760px)]:mb-[0px]',
        '[@media(width<=760px)]:[grid-column-start:2] [@media(width<=760px)]:[grid-column-end:auto]',
        '[@media(width<=760px)]:[grid-row-start:1] [@media(width<=760px)]:[grid-row-end:auto]',
        '[@media(width<=760px)]:[align-self:end] [@media(width>=761px)_and_(width<=1100px)]:text-[16px]',
    ].join(' '),
    stepDescription: [
        'text-[13px] leading-[1.8] text-sage [@media(width<=760px)]:text-[length:var(--text-xs)]',
        '[@media(width<=760px)]:[grid-column-start:2] [@media(width<=760px)]:[grid-column-end:auto]',
        '[@media(width<=760px)]:[grid-row-start:2] [@media(width<=760px)]:[grid-row-end:auto]',
        '[@media(width>=761px)_and_(width<=1100px)]:text-[12px]',
    ].join(' '),
} as const;
