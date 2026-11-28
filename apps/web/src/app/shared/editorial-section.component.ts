import { booleanAttribute, Component, input, ViewEncapsulation } from '@angular/core';

import { RevealDirective } from './reveal.directive';

/**
 * Shared editorial section chrome: kicker, large heading, lede, optional action.
 * Project those parts with `editorialKicker`, `editorialHeading`, `editorialLede`,
 * and `editorialAction`. Everything else lands in the body.
 * The head reveals on scroll. Hover lift for `.editorial-card` is static under
 * reduced motion, high contrast, and simple style.
 */
@Component({
  selector: '[appEditorialSection]',
  standalone: true,
  imports: [RevealDirective],
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'editorial',
    '[class.editorial--page]': 'appEditorialPage()',
    '[class.editorial--bare]': 'appEditorialBare()',
  },
  template: `
    <header class="editorial__head" appReveal>
      <div class="editorial__kicker"><ng-content select="[editorialKicker]" /></div>
      <div class="editorial__copy">
        <ng-content select="[editorialHeading]" />
        <ng-content select="[editorialLede]" />
      </div>
      <div class="editorial__aside"><ng-content select="[editorialAction]" /></div>
    </header>
    <div class="editorial__body"><ng-content /></div>
  `,
  styles: `
    .editorial {
      scroll-margin-top: 5.5rem;
    }

    .editorial__head {
      display: grid;
      gap: 0.65rem 2rem;
      margin-bottom: clamp(1.25rem, 3vw, 2.25rem);
    }

    .editorial__kicker:not(:has(*)),
    .editorial__aside:not(:has(*)),
    .editorial__body:not(:has(*)) {
      display: none;
    }

    .editorial .editorial__copy h2,
    .editorial.section .editorial__copy h2 {
      margin: 0;
      font-family: inherit;
      font-weight: var(--heading-weight, 500);
      letter-spacing: -0.045em;
      line-height: 0.98;
      text-wrap: balance;
      font-size: clamp(2rem, 4.4vw, 3.2rem);
    }

    .editorial--page .editorial__copy h1 {
      margin: 0;
      font-size: clamp(2.6rem, 6.2vw, 4.5rem);
      letter-spacing: -0.045em;
      line-height: 0.96;
    }

    .editorial--bare.editorial--page .editorial__copy h1 {
      font-size: clamp(2.35rem, 5vw, 3.6rem);
    }

    .editorial__copy .section-lede,
    .editorial__copy .lede,
    .editorial__copy .profile__headline,
    .editorial__copy .case-hero__impact {
      margin-top: 0.85rem;
      margin-bottom: 0;
      max-width: 38rem;
      font-size: 1.05rem;
      line-height: 1.55;
    }

    @media (min-width: 960px) {
      .editorial__head {
        grid-template-columns: minmax(0, 1fr) auto;
        align-items: end;
      }

      .editorial__kicker {
        grid-column: 1 / -1;
      }

      .editorial__aside {
        justify-self: end;
        padding-bottom: 0.15rem;
      }
    }

    .editorial-card {
      transition:
        transform 0.5s cubic-bezier(0.22, 1, 0.36, 1),
        box-shadow 0.5s cubic-bezier(0.22, 1, 0.36, 1),
        border-color 0.5s ease;
    }

    .editorial-card .feature__cover,
    .editorial-card .project-card__cover {
      transition: transform 0.7s cubic-bezier(0.22, 1, 0.36, 1);
    }

    @media (prefers-reduced-motion: no-preference) {
      .editorial-card:not(.vx-tilt--enabled):hover,
      .editorial-card:not(.vx-tilt--enabled):focus-within {
        transform: translateY(-6px);
      }

      .editorial-card:hover .feature__cover,
      .editorial-card:hover .project-card__cover,
      .editorial-card:focus-within .feature__cover,
      .editorial-card:focus-within .project-card__cover {
        transform: scale(1.035);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .editorial-card,
      .editorial-card:hover,
      .editorial-card:focus-within {
        transform: none;
        transition: none;
      }

      .editorial-card .feature__cover,
      .editorial-card .project-card__cover {
        transform: none;
        transition: none;
      }
    }

    html[data-style='simple'] .editorial-card:hover,
    html[data-style='simple'] .editorial-card:focus-within,
    html[data-contrast='high'] .editorial-card:hover,
    html[data-contrast='high'] .editorial-card:focus-within {
      transform: none;
      box-shadow: none;
    }

    html[data-style='simple'] .editorial-card .feature__cover,
    html[data-style='simple'] .editorial-card .project-card__cover,
    html[data-contrast='high'] .editorial-card .feature__cover,
    html[data-contrast='high'] .editorial-card .project-card__cover {
      transform: none;
    }

    html[data-style='simple'] .editorial__copy h1,
    html[data-style='simple'] .editorial__copy h2 {
      letter-spacing: -0.02em;
    }
  `,
})
export class EditorialSectionComponent {
  /** Page-level title (h1) rather than a section heading. */
  readonly appEditorialPage = input(false, { transform: booleanAttribute });
  /** Drop the extra section air when the block sits inside an existing hero. */
  readonly appEditorialBare = input(false, { transform: booleanAttribute });
}
