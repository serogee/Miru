import { containerPresentation } from './presentation';
import { Link } from 'react-router';

export function Footer() {
    return (
        <footer
            className={styles.siteFooter}
            id="about"
            data-figma-layer="Footer and project information"
        >
            <div className={styles.homeContainer}>
                <div className={styles.footerMain}>
                    <div className={styles.footerStory}>
                        <a
                            className={styles.wordmark}
                            href="#"
                            aria-label="Miru home"
                        >
                            <span>
                                miru
                                <span className={styles.wordmarkDot}>.</span>
                            </span>
                        </a>
                        <p className={styles.tagline}>
                            A little reflection of your week.
                        </p>
                    </div>
                    <nav
                        className={styles.footerLinks}
                        aria-label="Footer navigation"
                    >
                        <a className={styles.sectionLink} href="#how-it-works">
                            How it works
                        </a>
                        <a className={styles.formsLink} href="#meet-mimu">
                            Meet Mimu
                        </a>
                        <Link className={styles.aboutLink} to="/about">
                            About the project
                        </Link>
                        <Link className={styles.privacyLink} to="/privacy">
                            Privacy
                        </Link>
                        <Link className={styles.contactLink} to="/contact">
                            Contact
                        </Link>
                        <Link className={styles.loginTrigger} to="/login">
                            Log in
                        </Link>
                    </nav>
                </div>
                <div className={styles.footerDisclaimer}>
                    <svg className={styles.disclaimerIcon} aria-hidden="true">
                        <use href="#heart" />
                    </svg>
                    <p className={styles.disclaimerCopy}>
                        Miru is a reflection tool, not a medical service. It
                        can’t diagnose or treat any condition. If you’re
                        struggling or worried about your health, please talk to
                        a trusted adult, school counselor, or health
                        professional.
                    </p>
                </div>
                <div className={styles.footerBottom}>
                    <span>© 2026 Miru. A little reflection of your week.</span>
                    <span className={styles.copyright}>
                        Made with care{' '}
                        <span className={styles.footerHeart} aria-hidden="true">
                            ♡
                        </span>
                    </span>
                    <a href="#">Back to the clearing</a>
                </div>
            </div>
        </footer>
    );
}

// Exact presentation values; scene coordinates remain in parallax.css.
const styles = {
    siteFooter: [
        'site-footer pt-[55px] pb-[22px] bg-forest-deep [background-image:none] px-[0px]',
        '[@media(width<=760px)]:pt-[42px]',
    ].join(' '),
    homeContainer: containerPresentation,
    footerMain: [
        'footer-main flex justify-between flex-col items-center text-center gap-[24px]',
        '[@media(width<=760px)]:gap-[20px]',
    ].join(' '),
    footerStory: 'footer-story flex flex-col items-center',
    wordmark: [
        'wordmark inline-flex items-center text-[35px] leading-[1] font-[750] tracking-[-2px] justify-center',
        'gap-[9px]',
    ].join(' '),
    wordmarkDot: 'wordmark-dot text-mint',
    tagline:
        'text-[length:var(--text-xs)] [color:rgb(195,_209,_189)] mt-[12px]',
    footerLinks: [
        'footer-links flex [grid-template-columns:repeat(2,_140px)] gap-y-[8px] gap-x-[32px] [align-content:start]',
        'pt-[0px] text-[length:var(--text-xs)] [color:rgb(189,_205,_189)] min-w-[0px] w-[100%] flex-wrap',
        'items-center justify-center [@media(width<=760px)]:grid',
        '[@media(width<=760px)]:[grid-template-columns:repeat(3,_max-content)] [@media(width<=760px)]:gap-y-[4px]',
        '[@media(width<=760px)]:shrink-0',
        '[@media(width>760px)_and_(width<=1100px)]:[grid-template-columns:repeat(2,_115px)]',
        '[@media(width<=480px)]:gap-x-[20px] [@media(width>480px)_and_(width<=760px)]:gap-x-[24px]',
    ].join(' '),
    sectionLink:
        'inline-flex items-center justify-center min-h-[44px] text-[length:var(--text-xs)] [&:hover]:text-mint',
    formsLink:
        'inline-flex items-center justify-center min-h-[44px] text-[length:var(--text-xs)] [&:hover]:text-mint',
    aboutLink:
        'inline-flex items-center justify-center min-h-[44px] text-[length:var(--text-xs)] [&:hover]:text-mint',
    privacyLink:
        'inline-flex items-center justify-center min-h-[44px] text-[length:var(--text-xs)] [&:hover]:text-mint',
    contactLink:
        'inline-flex items-center justify-center min-h-[44px] text-[length:var(--text-xs)] [&:hover]:text-mint',
    loginTrigger: [
        'login-trigger inline-flex items-center justify-center min-h-[44px] text-[length:var(--text-xs)]',
        '[&:hover]:text-mint',
    ].join(' '),
    footerDisclaimer: [
        'footer-disclaimer flex items-start mt-[30px] pt-[23px] [color:rgb(143,_169,_155)] [border-top-width:1px]',
        '[border-top-style:solid] [border-top-color:var(--line)] justify-center text-center max-w-[900px] mb-[0px]',
        'mx-[auto] gap-[13px] [@media(width<=480px)]:gap-[9px]',
    ].join(' '),
    disclaimerIcon:
        'w-[17px] h-[17px] mt-[2px] [@media(width<=480px)]:w-[13px] [@media(width<=480px)]:h-[13px]',
    disclaimerCopy: [
        'text-[13px] max-w-[520px] leading-[1.9] [flex-grow:0] [flex-shrink:1] [flex-basis:520px] min-w-[0px]',
        '[text-wrap-mode:initial] [text-wrap-style:balance] [@media(width<520px)]:[text-wrap-mode:wrap]',
        '[@media(width<520px)]:[text-wrap-style:initial]',
    ].join(' '),
    footerBottom: [
        'footer-bottom flex justify-between mt-[25px] text-[length:var(--text-xs)] [color:rgb(130,_156,_142)]',
        'gap-[20px] [@media(width<=760px)]:justify-center [@media(width<=760px)]:flex-wrap',
        '[@media(width<=760px)]:text-center',
    ].join(' '),
    copyright: '[@media(width<=760px)]:hidden',
    footerHeart: 'footer-heart ml-[4px] [color:rgb(196,_206,_146)]',
} as const;
