import { useEffect, useState } from 'react'

/**
 * Tracks whether an element has more content below the fold and exposes a
 * smooth scroll-down helper. Attach with a useState callback ref
 * (`const [el, setEl] = useState<HTMLDivElement | null>(null)` + `ref={setEl}`),
 * NOT useRef — components with conditional early returns don't have the node
 * at mount, and the state update on attach re-triggers the effect.
 */
export function useScrollIndicator(el: HTMLElement | null) {
  const [showArrow, setShowArrow] = useState(false)

  useEffect(() => {
    if (!el) return

    const update = () => {
      const remaining = el.scrollHeight - el.scrollTop - el.clientHeight
      setShowArrow(remaining > 24)
    }

    update()
    el.addEventListener('scroll', update, { passive: true })
    const resizeObserver = new ResizeObserver(update)
    resizeObserver.observe(el)
    const mutationObserver = new MutationObserver(update)
    mutationObserver.observe(el, { childList: true, subtree: true })

    return () => {
      el.removeEventListener('scroll', update)
      resizeObserver.disconnect()
      mutationObserver.disconnect()
    }
  }, [el])

  const scrollDown = () => {
    el?.scrollBy({ top: 150, behavior: 'smooth' })
  }

  return { showArrow, scrollDown }
}
