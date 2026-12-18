import { useEffect, useLayoutEffect, useRef } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Header from '../components/landing/Header'
import Hero from '../components/landing/Hero'
import PhoneShowcase from '../components/landing/PhoneShowcase'
import Features from '../components/landing/Features'
import ShortVideos from '../components/landing/ShortVideos'
import Community from '../components/landing/Community'
import HowItWorks from '../components/landing/HowItWorks'
import AppPreview from '../components/landing/AppPreview'
import SocialProof from '../components/landing/SocialProof'
import FinalCta from '../components/landing/FinalCta'
import Footer from '../components/landing/Footer'
import { ScrollProgress } from '../components/landing/Overlays'
import { startSmoothScroll } from '../lib/smoothScroll'
import { useTheme } from '../lib/theme'

gsap.registerPlugin(ScrollTrigger)

export default function Landing() {
  const main = useRef(null)
  const { theme } = useTheme()

  useEffect(() => startSmoothScroll(), [])

  // Transition de couleur de fond entre sections (data-tone = bg | bg-2).
  useLayoutEffect(() => {
    const root = getComputedStyle(document.documentElement)
    const ctx = gsap.context(() => {
      gsap.set(main.current, { backgroundColor: root.getPropertyValue('--bg').trim() })
      main.current.querySelectorAll('[data-tone]').forEach((section) => {
        const color = root.getPropertyValue(`--${section.dataset.tone}`).trim()
        ScrollTrigger.create({
          trigger: section,
          start: 'top 55%',
          end: 'bottom 55%',
          onToggle: (self) => {
            if (self.isActive) gsap.to(main.current, { backgroundColor: color, duration: 0.8, ease: 'power2.out', overwrite: 'auto' })
          },
        })
      })
    }, main)
    ScrollTrigger.refresh()
    return () => ctx.revert()
  }, [theme])

  return (
    <div ref={main} className="relative min-h-screen text-fg">
      <a href="#app" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-on-primary">
        Aller au contenu
      </a>
      <ScrollProgress />
      <Header />
      <main>
        <Hero />
        <PhoneShowcase />
        <Features />
        <Community />
        <ShortVideos />
        <HowItWorks />
        <AppPreview />
        <SocialProof />
        <FinalCta />
      </main>
      <Footer />
    </div>
  )
}
