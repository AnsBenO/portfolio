import { isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit,
  booleanAttribute,
  Directive,
  ElementRef,
  inject,
  input,
  OnDestroy,
  PLATFORM_ID,
  Renderer2,
} from '@angular/core';

export type ScrollRevealEffect = 'fade-up' | 'slide-left' | 'slide-right';

@Directive({
  selector: '[appScrollReveal]',
  standalone: true,
})
export class ScrollRevealDirective implements AfterViewInit, OnDestroy {
  appScrollReveal = input<ScrollRevealEffect>('fade-up');
  scrollRevealDelay = input(0);
  scrollRevealOnce = input(true, { transform: booleanAttribute });

  private readonly element = inject(ElementRef<HTMLElement>);
  private readonly renderer = inject(Renderer2);
  private readonly platformId = inject(PLATFORM_ID);
  private observer?: IntersectionObserver;

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId) || typeof IntersectionObserver === 'undefined') {
      return;
    }

    try {
      this.observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              this.setRevealState('visible');

              if (this.scrollRevealOnce()) {
                this.observer?.disconnect();
                this.observer = undefined;
              }
            } else if (!this.scrollRevealOnce()) {
              this.setRevealState('pending');
            }
          }
        },
        { threshold: 0.12, rootMargin: '0px 0px -32px 0px' },
      );

      const element = this.element.nativeElement;
      const delay = Math.min(500, Math.max(0, this.scrollRevealDelay()));
      this.renderer.setAttribute(element, 'data-scroll-reveal-effect', this.appScrollReveal());
      this.renderer.setStyle(element, '--scroll-reveal-delay', `${delay}ms`);
      this.setRevealState('pending');
      this.observer.observe(element);
    } catch (error) {
      this.observer?.disconnect();
      this.observer = undefined;
      this.setRevealState('visible');
      console.warn('Scroll reveal is unavailable; showing content without animation.', error);
    }
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }

  private setRevealState(state: 'pending' | 'visible'): void {
    this.renderer.setAttribute(this.element.nativeElement, 'data-scroll-reveal', state);
  }
}
