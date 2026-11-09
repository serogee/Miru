import { containerPresentation, buttonPresentation } from './presentation';
import { Link } from 'react-router';
import { homeAssets } from './assets';
import { Icon } from './Icons';

export function ClosingInvitation() {
    return (
        <section
            className={styles.closingSection}
            aria-labelledby="closing-title"
            data-figma-layer="Closing invitation"
        >
            <div className={styles.content}>
                <div className={styles.closingMimu} aria-hidden="true">
                    <span className={styles.orbitSpark}>✦</span>
                    <img
                        className={styles.mimuPortrait}
                        src={homeAssets.mimuHead}
                        alt=""
                        loading="lazy"
                        width="1536"
                        height="1024"
                    />
                    <span className={styles.miniPond} />
                    <span className={styles.orbitSpark2}>✧</span>
                </div>
                <div className={styles.closingCopy}>
                    <h2 className={styles.heading} id="closing-title">
                        {'Just start with '}
                        <em className={styles.headingAccent}>how you are.</em>
                    </h2>
                    <p className={styles.invitationCopy}>
                        You don’t have to have it all figured out. Mimu will be
                        right here.
                    </p>
                </div>
                <Link className={styles.checkinButton} to="/checkin-test">
                    {'Start my check-in '}
                    <Icon className={styles.checkinIcon} name="arrow" />
                </Link>
            </div>
        </section>
    );
}

// Exact presentation values; scene coordinates remain in parallax.css.
const styles = {
    closingSection: [
        'closing-section [border-bottom-width:1px] [border-bottom-style:solid] [border-bottom-color:var(--line)]',
        'px-[0px] py-[48px] [@media(width<=760px)]:pt-[36px] [@media(width<=760px)]:pb-[40px]',
    ].join(' '),
    content: [
        containerPresentation,
        'closing-content flex items-center gap-[38px] [@media(width<=760px)]:gap-y-[16px]',
        '[@media(width<=760px)]:flex-wrap [@media(width>760px)_and_(width<=1100px)]:gap-[20px]',
        '[@media(width<=480px)]:gap-x-[14px] [@media(width>480px)_and_(width<=760px)]:gap-x-[16px]',
    ].join(' '),
    closingMimu: [
        'closing-mimu relative shrink-0 w-[160px] h-[145px] [@media(width<=480px)]:w-[88px]',
        '[@media(width<=480px)]:h-[110px] [@media(width>480px)_and_(width<=760px)]:w-[112px]',
        '[@media(width>480px)_and_(width<=760px)]:h-[125px] [@media(width>760px)_and_(width<=1100px)]:w-[130px]',
    ].join(' '),
    orbitSpark: [
        'orbit-spark absolute left-[0px] top-[3px] [color:rgb(207,_218,_157)] text-[20px]',
        '[@media(width<=480px)]:text-[13px]',
    ].join(' '),
    mimuPortrait: [
        'absolute w-[180%] left-[50%] top-[auto] z-[1] [image-rendering:pixelated] [object-fit:cover]',
        '[object-position:center_center] h-[auto] max-w-[none] bottom-[26px] [transform:translate(-50%,_14.0625%)]',
    ].join(' '),
    miniPond: [
        'mini-pond absolute w-[146px] h-[32px] [background-image:initial] [background-color:rgb(26,_83,_85)]',
        'left-[4px] bottom-[10px] border-[1px] border-solid [border-color:rgb(68,_126,_112)] rounded-[50%]',
        '[@media(width<=480px)]:w-[90px] [@media(width>480px)_and_(width<=760px)]:w-[107px]',
        '[@media(width<=760px)]:left-[0px]',
    ].join(' '),
    orbitSpark2: [
        'orbit-spark second-spark absolute left-[auto] top-[38px] [color:rgb(207,_218,_157)] text-[25px]',
        'right-[0px] [@media(width<=480px)]:top-[33px] [@media(width<=480px)]:text-[18px]',
        '[@media(width<=480px)]:right-[-4px]',
    ].join(' '),
    closingCopy: [
        'closing-copy [@media(width<=480px)]:w-[calc(100%_-_104px)]',
        '[@media(width>480px)_and_(width<=760px)]:w-[calc(100%_-_130px)]',
    ].join(' '),
    heading: [
        'text-[39px] [@media(width<=760px)]:text-[29px] [@media(width<=760px)]:leading-[1.2]',
        '[@media(width>760px)_and_(width<=1100px)]:text-[31px]',
    ].join(' '),
    headingAccent:
        '[white-space-collapse:collapse] [text-wrap-mode:nowrap] [@media(width<=760px)]:[text-wrap-mode:wrap]',
    invitationCopy:
        'max-w-[480px] text-[length:var(--text-sm)] text-sage mt-[12px] [@media(width<=760px)]:mt-[8px]',
    checkinButton: [
        buttonPresentation,
        'button-primary checkin-trigger min-h-[52px] text-forest text-[12px] font-[650] bg-mint',
        '[background-image:none] [box-shadow:rgb(95,_132,_90)_0px_4px_0px] shrink-0 ml-[auto] px-[25px] py-[13px]',
        '[border-color:transparent] rounded-[7px] gap-[27px] [@media(width<=760px)]:min-h-[46px]',
        '[@media(width<=760px)]:text-[length:var(--text-xs)] [@media(width<=760px)]:mt-[6px]',
        '[@media(width<=760px)]:mb-[0px] [@media(width<=760px)]:mx-[0px] [@media(width<=1100px)]:px-[17px]',
        '[@media(width<=1100px)]:gap-[13px] [&:hover]:[background-color:rgb(217,_242,_188)]',
        '[&:hover]:[background-image:initial]',
    ].join(' '),
    checkinIcon: 'w-[20px] h-[20px] [stroke-width:1.8]',
} as const;
