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
                        <em className="[white-space-collapse:collapse] [text-wrap-mode:nowrap] compact:[text-wrap-mode:wrap]">
                            how you are.
                        </em>
                    </h2>
                    <p className="max-w-[480px] text-[length:var(--text-sm)] text-sage mt-[12px] compact:mt-[8px]">
                        You don’t have to have it all figured out. Mimu will be
                        right here.
                    </p>
                </div>
                <Link className={styles.checkinButton} to="/checkin-test">
                    {'Start my check-in '}
                    <Icon
                        className="w-[20px] h-[20px] [stroke-width:1.8]"
                        name="arrow"
                    />
                </Link>
            </div>
        </section>
    );
}

const styles = {
    closingSection: [
        'closing-section [border-bottom-width:1px] [border-bottom-style:solid] [border-bottom-color:var(--line)]',
        'px-0 py-[48px] compact:pt-[36px] compact:pb-[40px]',
    ].join(' '),
    content: [
        containerPresentation,
        'closing-content theme-art flex items-center gap-[38px] compact:gap-y-[16px]',
        'compact:flex-wrap mid-size:gap-[20px]',
        'phone:gap-x-[14px] tablet:gap-x-[16px]',
    ].join(' '),
    closingMimu: [
        'closing-mimu relative shrink-0 w-[160px] h-[145px] phone:w-[88px]',
        'phone:h-[110px] tablet:w-[112px]',
        'tablet:h-[125px] mid-size:w-[130px]',
    ].join(' '),
    orbitSpark: [
        'orbit-spark absolute left-0 top-[3px] [color:rgb(207,_218,_157)] text-[20px]',
        'phone:text-[13px]',
    ].join(' '),
    mimuPortrait: [
        'absolute w-[180%] left-[50%] top-[auto] z-[1] [image-rendering:pixelated] object-cover',
        'object-center h-auto max-w-none bottom-[26px] [transform:translate(-50%,_14.0625%)]',
    ].join(' '),
    miniPond: [
        'mini-pond absolute w-[146px] h-[32px] [background-image:initial] [background-color:rgb(26,_83,_85)]',
        'left-[4px] bottom-[10px] border-[1px] border-solid [border-color:rgb(68,_126,_112)] rounded-[50%]',
        'phone:w-[90px] tablet:w-[107px]',
        'compact:left-0',
    ].join(' '),
    orbitSpark2: [
        'orbit-spark second-spark absolute left-[auto] top-[38px] [color:rgb(207,_218,_157)] text-[25px]',
        'right-0 phone:top-[33px] phone:text-[18px]',
        'phone:right-[-4px]',
    ].join(' '),
    closingCopy: [
        'closing-copy phone:w-[calc(100%_-_104px)]',
        'tablet:w-[calc(100%_-_130px)]',
    ].join(' '),
    heading: [
        'text-[39px] compact:text-[29px] compact:leading-[1.2]',
        'mid-size:text-[31px]',
    ].join(' '),
    checkinButton: [
        buttonPresentation,
        'button-primary checkin-trigger min-h-[52px] text-forest text-[12px] font-[650] bg-mint',
        '[background-image:none] [box-shadow:rgb(95,_132,_90)_0px_4px_0px] shrink-0 ml-auto px-[25px] py-[13px]',
        '[border-color:transparent] rounded-[7px] gap-[27px] compact:min-h-[46px]',
        'compact:text-[length:var(--text-xs)] compact:mt-[6px]',
        'compact:mb-0 compact:mr-0 compact:ml-auto below-wide:px-[17px]',
        'below-wide:gap-[13px] [&:hover]:[background-color:rgb(217,_242,_188)]',
        '[&:hover]:[background-image:initial]',
    ].join(' '),
} as const;
