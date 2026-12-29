/** Lazy pages. Called by the router, and earlier by links the visitor is about to follow. */
export const chunks = {
  demo: () => import('./pages/Demo'),
  clinic: () => import('./pages/clinic'),
  how: () => import('./pages/HowItWorks'),
  evaluation: () => import('./pages/Evaluation'),
}
/** Spread on a link to load its page as soon as it is pointed at, touched or focused. */
export const prefetch = (chunk: keyof typeof chunks) => {
  const load = () => void chunks[chunk]().catch(() => {}) // the navigation itself reports a failure
  return { onPointerEnter: load, onTouchStart: load, onFocus: load }
}
