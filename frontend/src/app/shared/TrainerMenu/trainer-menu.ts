import { NgOptimizedImage } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthStore } from '../../store/auth.store';
import { TrainerStore } from '../../store/trainer.store';
import { TrainerCardComponent } from '../../Trainer/TrainerCard/trainer-card';
import { trainerSpriteUrl } from '../../transformer/trainer.transformer';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** Face of the trainer in the bottom left corner, which opens their options */
@Component({
  selector: 'app-trainer-menu',
  templateUrl: './trainer-menu.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, NgOptimizedImage, RouterLink, TrainerCardComponent],
  host: {
    class: 'relative block',
    '(document:click)': 'onDocumentClick($event)',
    '(keydown.escape)': 'closeAndFocus()',
  },
})
export class TrainerMenuComponent {
  protected readonly authStore = inject(AuthStore);
  private readonly trainerStore = inject(TrainerStore);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly toggle = viewChild.required<ElementRef<HTMLButtonElement>>('toggle');

  protected readonly open = signal(false);
  protected readonly cardOpen = signal(false);
  protected readonly spriteUrl = computed(() => trainerSpriteUrl(this.trainerStore.spriteId()));

  protected onDocumentClick(event: Event): void {
    if (!this.element.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }

  protected openCard(): void {
    this.open.set(false);
    this.cardOpen.set(true);
  }

  protected closeCard(): void {
    this.cardOpen.set(false);
    this.toggle().nativeElement.focus();
  }

  protected closeAndFocus(): void {
    if (this.open()) {
      this.open.set(false);
      this.toggle().nativeElement.focus();
    }
  }
}
