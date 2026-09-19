import { preferReducedMotion } from './motion';

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => { finished: Promise<void> };
};

/** Run a DOM update inside the View Transitions API when the browser and motion prefs allow it. */
export function withViewTransition(update: () => void): void {
  const doc = document as ViewTransitionDocument;
  if (preferReducedMotion() || typeof doc.startViewTransition !== 'function') {
    update();
    return;
  }
  doc.startViewTransition(update);
}
