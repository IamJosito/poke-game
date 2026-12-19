import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { Shape } from 'canvas-confetti';
import { gsap } from 'gsap';
import { CALM_MOTION, NO_MOTION } from '../reduced-motion';
import { CONFETTI, VIBRATE } from './effects-tokens';

export type FloatTone = 'normal' | 'gold' | 'red';

/** The middle of an element as fractions of the screen, as confetti wants it */
export function screenOrigin(element: Element): { x: number; y: number } {
  const { left, top, width, height } = element.getBoundingClientRect();
  return {
    x: (left + width / 2) / (window.innerWidth || 1),
    y: (top + height / 2) / (window.innerHeight || 1),
  };
}

/**
 * The small answers of the minigames to what the player does: freezes, shakes, flashes, sparks,
 * buzzes, pops and floating words. With calm motion nothing shakes nor throws particles.
 */
@Injectable({ providedIn: 'root' })
export class FeedbackService {
  private readonly document = inject(DOCUMENT);
  private readonly confetti = inject(CONFETTI);
  private readonly calmMotion = inject(CALM_MOTION);
  private readonly noMotion = inject(NO_MOTION);
  private readonly buzz = inject(VIBRATE);

  vibrate(pattern: readonly number[]): void {
    this.buzz(pattern);
  }

  hitStop(element: Element, seconds = 0.06): void {
    if (this.calmMotion()) {
      return;
    }
    gsap.fromTo(
      element,
      { scale: 1 },
      { scale: 1.035, duration: seconds, yoyo: true, repeat: 1, ease: 'none' },
    );
  }

  shake(element: Element, pixels = 8, times = 5): void {
    if (this.calmMotion()) {
      return;
    }
    gsap.fromTo(
      element,
      { x: -pixels },
      {
        x: pixels,
        duration: 0.05,
        repeat: times,
        yoyo: true,
        ease: 'none',
        onComplete: () => void gsap.set(element, { x: 0 }),
      },
    );
  }

  flash(overlay: Element, color = '#ffffff', opacity = 0.8, seconds = 0.25): void {
    if (this.noMotion()) {
      return;
    }
    gsap
      .timeline()
      .set(overlay, { background: color })
      .to(overlay, { opacity, duration: 0.06 })
      .to(overlay, { opacity: 0, duration: seconds });
  }

  sparks(element: Element, colors: string[], count = 16, shape: Shape = 'circle'): void {
    if (this.calmMotion()) {
      return;
    }
    this.confetti.fire({
      origin: screenOrigin(element),
      particleCount: count,
      spread: 360,
      startVelocity: 18,
      gravity: 0.6,
      ticks: 60,
      colors,
      shapes: [shape],
      zIndex: 2000,
    });
  }

  pop(element: Element, scale = 1.3): void {
    if (this.noMotion()) {
      return;
    }
    if (this.calmMotion()) {
      gsap.fromTo(element, { opacity: 0.4 }, { opacity: 1, duration: 0.25 });
      return;
    }
    gsap.fromTo(
      element,
      { scale: 1 },
      { scale, duration: 0.09, yoyo: true, repeat: 1, ease: 'power2.out' },
    );
  }

  /** Words that rise from the middle of [host] and fade away */
  float(host: Element, text: string, tone: FloatTone = 'normal', rise = 34): void {
    const words = this.document.createElement('span');
    words.className = `dp-float dp-float--${tone}`;
    words.textContent = text;
    words.setAttribute('aria-hidden', 'true');
    host.appendChild(words);
    const remove = () => words.remove();
    if (this.calmMotion()) {
      gsap.fromTo(
        words,
        { opacity: 0 },
        { opacity: 1, duration: 0.15, yoyo: true, repeat: 1, repeatDelay: 0.6, onComplete: remove },
      );
      return;
    }
    gsap
      .timeline({ onComplete: remove })
      .fromTo(
        words,
        { y: 0, opacity: 0, scale: 0.5 },
        { y: -rise, opacity: 1, scale: 1.12, duration: 0.24, ease: 'back.out(3)' },
      )
      .to(words, { y: -rise - 18, opacity: 0, duration: 0.45, delay: 0.35, ease: 'power1.in' });
  }
}
