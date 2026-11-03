import { useLayoutEffect, type RefObject } from 'react'
import { createParallaxController } from './parallax'

export function useHomeParallax(heroRef: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    if (heroRef.current) return createParallaxController(heroRef.current)
  }, [heroRef])
}
