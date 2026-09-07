/** Shared reduced-motion helper for router config and motion directives. */
export function preferReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function isHighContrast(): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  return document.documentElement.dataset['contrast'] === 'high';
}
