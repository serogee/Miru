import { Header } from '../components/home/Header';
import { Hero } from '../components/home/Hero';
import { HowItWorks } from '../components/home/HowItWorks';
import { FeaturedMimu } from '../components/home/FeaturedMimu';
import { ClearingPulsePreview } from '../components/home/ClearingPulsePreview';
import { ClosingInvitation } from '../components/home/ClosingInvitation';
import { Footer } from '../components/home/Footer';
import { IconDefinitions } from '../components/home/Icons';

export function HomePage() {
    return (
        <div className={styles.homePage}>
            <a className={styles.skipLink} href="#main">
                Skip to content
            </a>
            <IconDefinitions />
            <Header />
            <main id="main" tabIndex={-1}>
                <Hero />
                <HowItWorks />
                <FeaturedMimu />
                <ClearingPulsePreview />
                <ClosingInvitation />
            </main>
            <Footer />
        </div>
    );
}

// Exact presentation values; scene coordinates remain in parallax.css.
const styles = {
    homePage: [
        'home-page relative bg-forest font-body text-cream [-webkit-font-smoothing:antialiased] [background-image:none]',
        'text-[16px] leading-[1.65] min-h-[100svh] m-[0px]',
    ].join(' '),
    skipLink: [
        'skip-link fixed top-[8px] left-[16px] text-forest [transform:translateY(-150%)] z-[100] bg-mint',
        '[background-image:none] px-[20px] py-[12px] focus:[transform:translateY(0px)]',
        'focus-visible:[transform:translateY(0px)]',
    ].join(' '),
} as const;
