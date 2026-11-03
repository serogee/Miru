import { Header } from '../components/home/Header'
import { Hero } from '../components/home/Hero'
import { HowItWorks } from '../components/home/HowItWorks'
import { FeaturedMimu } from '../components/home/FeaturedMimu'
import { ClosingInvitation } from '../components/home/ClosingInvitation'
import { Footer } from '../components/home/Footer'
import { IconDefinitions } from '../components/home/Icons'

export function HomePage() {
  return (
    <div className="home-page relative bg-forest font-body text-cream">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <IconDefinitions />
      <Header />
      <main id="main" tabIndex={-1}>
        <Hero />
        <HowItWorks />
        <FeaturedMimu />
        <ClosingInvitation />
      </main>
      <Footer />
    </div>
  )
}
