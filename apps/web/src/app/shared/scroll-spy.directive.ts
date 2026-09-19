import { AfterViewInit, Directive, ElementRef, OnDestroy, inject, input, output } from '@angular/core';

/** Emit the `aria-labelledby` id of the section currently in view. */
@Directive({
  selector: '[appScrollSpy]',
  standalone: true,
})
export class ScrollSpyDirective implements AfterViewInit, OnDestroy {
  readonly selector = input('section[aria-labelledby]');
  readonly activeId = output<string>();
  private readonly host = inject(ElementRef<HTMLElement>);
  private observer: IntersectionObserver | null = null;

  ngAfterViewInit(): void {
    const raw = this.host.nativeElement.querySelectorAll(this.selector()) as NodeListOf<Element>;
    const nodes = Array.from(raw);
    if (!nodes.length || typeof IntersectionObserver === 'undefined') {
      return;
    }
    this.observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        const id = visible?.target.getAttribute('aria-labelledby');
        if (id) {
          this.activeId.emit(id);
        }
      },
      { rootMargin: '-18% 0px -55% 0px', threshold: [0.15, 0.4, 0.7] },
    );
    for (const node of nodes) {
      this.observer.observe(node);
    }
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.observer = null;
  }
}
