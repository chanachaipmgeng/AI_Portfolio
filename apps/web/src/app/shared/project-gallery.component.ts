import { NgOptimizedImage } from '@angular/common';
import { Component, computed, input, output, signal } from '@angular/core';

import { GalleryImage } from '../data/project.models';
import { LucideChevronLeft, LucideChevronRight } from '@lucide/angular';
import { mediaUrl } from './media-url';

/** Manual slideshow over a project's images; falls back to the cover when no gallery exists. */
@Component({
  selector: 'app-project-gallery',
  standalone: true,
  imports: [NgOptimizedImage, LucideChevronLeft, LucideChevronRight],
  template: `
    @if (slides().length && !broken()) {
      <figure class="gallery">
        <img
          class="gallery__image"
          [class.diagram-frame]="isDiagram()"
          [class.gallery__image--zoom]="clickable()"
          [ngSrc]="displayUrl()"
          sizes="(min-width: 960px) 33vw, 100vw"
          [alt]="current().altText || ''"
          width="960"
          height="640"
          decoding="async"
          (click)="onImageClick()"
          (error)="broken.set(true)"
        />

        @if (slides().length > 1) {
          <button
            type="button"
            class="gallery__nav gallery__nav--prev"
            [attr.aria-label]="previousLabel()"
            (click)="go(-1)"
          >
            <svg lucideChevronLeft [size]="18" aria-hidden="true"></svg>
          </button>
          <button
            type="button"
            class="gallery__nav gallery__nav--next"
            [attr.aria-label]="nextLabel()"
            (click)="go(1)"
          >
            <svg lucideChevronRight [size]="18" aria-hidden="true"></svg>
          </button>

          <div class="gallery__dots" role="tablist" [attr.aria-label]="dotsLabel()">
            @for (slide of slides(); track slide.url; let i = $index) {
              <button
                type="button"
                role="tab"
                class="gallery__dot"
                [class.is-active]="i === index()"
                [attr.aria-selected]="i === index()"
                [attr.aria-label]="slide.caption || slide.altText || slide.url"
                (click)="select(i)"
              ></button>
            }
          </div>
        }

        @if (current().caption) {
          <figcaption class="gallery__caption">{{ current().caption }}</figcaption>
        }
      </figure>
    } @else if (slides().length) {
      <div class="gallery gallery--fallback" aria-hidden="true"></div>
    }
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .gallery {
        position: relative;
        margin: 0;
        border-radius: 14px;
        overflow: hidden;
        background: color-mix(in srgb, var(--brand) 6%, var(--panel, var(--surface)));
      }

      .gallery--fallback {
        aspect-ratio: 3 / 2;
        background: linear-gradient(
          135deg,
          color-mix(in srgb, var(--accent) 18%, transparent),
          color-mix(in srgb, var(--brand) 8%, transparent)
        );
      }

      .gallery__image {
        display: block;
        width: 100%;
        height: auto;
        aspect-ratio: 3 / 2;
        object-fit: cover;
      }

      .gallery__image.diagram-frame {
        object-fit: contain;
        background: var(--panel, #fff);
      }

      .gallery__image--zoom {
        cursor: zoom-in;
      }

      .gallery__nav {
        position: absolute;
        top: 50%;
        translate: 0 -50%;
        display: grid;
        place-items: center;
        width: 34px;
        height: 34px;
        border: 1px solid var(--line, rgba(127, 127, 127, 0.35));
        border-radius: 999px;
        background: color-mix(in srgb, var(--panel, var(--surface)) 82%, transparent);
        color: inherit;
        cursor: pointer;
        opacity: 0;
        transition: opacity 160ms ease;
      }

      .gallery:hover .gallery__nav,
      .gallery__nav:focus-visible {
        opacity: 1;
      }

      .gallery__nav--prev {
        left: 8px;
      }

      .gallery__nav--next {
        right: 8px;
      }

      .gallery__dots {
        position: absolute;
        inset-inline: 0;
        bottom: 8px;
        display: flex;
        justify-content: center;
        gap: 6px;
      }

      .gallery__dot {
        width: 8px;
        height: 8px;
        padding: 0;
        border: 0;
        border-radius: 999px;
        background: color-mix(in srgb, currentColor 35%, transparent);
        cursor: pointer;
      }

      .gallery__dot.is-active {
        background: currentColor;
        width: 18px;
      }

      .gallery__caption {
        padding: 8px 12px;
        font-size: 0.78rem;
        opacity: 0.75;
      }
    `,
  ],
})
export class ProjectGalleryComponent {
  readonly images = input<GalleryImage[] | null | undefined>([]);
  readonly fallbackUrl = input<string | null | undefined>(null);
  readonly previousLabel = input('Previous image');
  readonly nextLabel = input('Next image');
  readonly dotsLabel = input('Project images');
  /** When true, clicking the current image emits `openImage`. */
  readonly clickable = input(false);
  readonly openImage = output<GalleryImage>();

  readonly index = signal(0);
  readonly broken = signal(false);

  readonly slides = computed<GalleryImage[]>(() => {
    const images = (this.images() ?? []).filter((item) => !!item?.url);
    if (images.length) {
      return images;
    }
    const fallback = this.fallbackUrl();
    return fallback ? [{ url: fallback, altText: '', caption: null }] : [];
  });

  readonly current = computed<GalleryImage>(() => {
    const slides = this.slides();
    return slides[this.index() % slides.length] ?? { url: '', altText: '', caption: null };
  });

  readonly displayUrl = computed(() => mediaUrl(this.current().url));

  readonly isDiagram = computed(() => /\.svg(?:$|\?)/i.test(this.displayUrl()));

  select(i: number): void {
    this.broken.set(false);
    this.index.set(i);
  }

  go(step: number): void {
    const count = this.slides().length;
    if (count < 2) {
      return;
    }
    this.broken.set(false);
    this.index.set((this.index() + step + count) % count);
  }

  onImageClick(): void {
    if (this.clickable()) {
      this.openImage.emit(this.current());
    }
  }
}
