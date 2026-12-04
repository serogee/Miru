import { containerPresentation } from './presentation';
import { Link } from 'react-router';

export function Footer() {
    return (
        <footer
            className={styles.siteFooter}
            id="about"
            data-figma-layer="Footer and project information"
        >
            <div className={containerPresentation}>
                <div className={styles.footerMain}>
                    <div className="footer-story flex flex-col items-center">
                        <a
                            className={styles.wordmark}
                            href="#"
                            aria-label="Miru home"
                        >
                            <span>
                                miru
                                <span className="wordmark-dot text-mint">
                                    .
                                </span>
                            </span>
                        </a>
                        <p className="text-[length:var(--text-xs)] [color:rgb(195,_209,_189)] mt-[12px]">
                            A little reflection of your past 7 days.
                        </p>
                    </div>
                    <nav
                        className={styles.footerLinks}
                        aria-label="Footer navigation"
                    >
                        <a className={styles.footerLink} href="#how-it-works">
                            How it works
                        </a>
                        <a className={styles.footerLink} href="#meet-mimu">
                            Meet Mimu
                        </a>
                        <Link className={styles.footerLink} to="/about">
                            About the project
                        </Link>
                        <Link className={styles.footerLink} to="/references">
                            References
                        </Link>
                        <Link className={styles.footerLink} to="/privacy">
                            Privacy
                        </Link>
                        <Link className={styles.footerLink} to="/contact">
                            Contact
                        </Link>
                        <Link
                            className={`login-trigger ${styles.footerLink}`}
                            to="/login"
                        >
                            Log in
                        </Link>
                    </nav>
                </div>
                <div className={styles.footerDisclaimer}>
                    <svg
                        className="w-[17px] h-[17px] mt-[2px] phone:w-[13px] phone:h-[13px]"
                        aria-hidden="true"
                    >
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
                    <span>
                        © 2026 Miru. A little reflection of your past 7 days.
                    </span>
                    <span className="compact:hidden">
                        Made with care{' '}
                        <span
                            className="footer-heart ml-[4px] [color:rgb(196,_206,_146)]"
                            aria-hidden="true"
                        >
                            ♡
                        </span>
                    </span>
                    <a
                        className="inline-flex min-h-[44px] items-center"
                        href="#"
                    >
                        Back to the clearing
                    </a>
                </div>
            </div>
        </footer>
    );
}

const styles = {
    siteFooter: [
        'site-footer pt-[55px] pb-[22px] bg-forest-deep [background-image:none] px-0',
        'compact:pt-[42px]',
    ].join(' '),
    footerMain: [
        'footer-main flex justify-between flex-col items-center text-center gap-[24px]',
        'compact:gap-[20px]',
    ].join(' '),
    wordmark: [
        'wordmark inline-flex min-h-[44px] items-center text-[35px] leading-[1] font-[750] tracking-[-2px] justify-center',
        'gap-[9px]',
    ].join(' '),
    footerLinks: [
        'footer-links flex [grid-template-columns:repeat(2,_140px)] gap-y-[8px] gap-x-[32px] content-start',
        'pt-0 text-[length:var(--text-xs)] [color:rgb(189,_205,_189)] min-w-0 w-full flex-wrap',
        'items-center justify-center compact:grid',
        'compact:[grid-template-columns:repeat(3,_max-content)] compact:gap-y-[4px]',
        'compact:shrink-0',
        'mid-size:[grid-template-columns:repeat(2,_115px)]',
        'phone:gap-x-[20px] tablet:gap-x-[24px]',
    ].join(' '),
    footerLink:
        'inline-flex items-center justify-center min-h-[44px] text-[length:var(--text-xs)] [&:hover]:text-mint',
    footerDisclaimer: [
        'footer-disclaimer flex items-start mt-[30px] pt-[23px] [color:rgb(143,_169,_155)] [border-top-width:1px]',
        '[border-top-style:solid] [border-top-color:var(--line)] justify-center text-center max-w-[900px] mb-0',
        'mx-auto gap-[13px] phone:gap-[9px]',
    ].join(' '),
    disclaimerCopy: [
        'text-[13px] max-w-[520px] leading-[1.9] [flex-grow:0] [flex-shrink:1] [flex-basis:520px] min-w-0',
        '[text-wrap-mode:initial] [text-wrap-style:balance] tight-copy:[text-wrap-mode:wrap]',
        'tight-copy:[text-wrap-style:initial]',
    ].join(' '),
    footerBottom: [
        'footer-bottom flex justify-between mt-[25px] text-[length:var(--text-xs)] [color:rgb(130,_156,_142)]',
        'gap-[20px] compact:justify-center compact:flex-wrap',
        'compact:text-center',
    ].join(' '),
} as const;
