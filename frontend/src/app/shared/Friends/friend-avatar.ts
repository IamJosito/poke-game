import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Friend } from '../../models/friend.model';
import { DEFAULT_SPRITE_ID, trainerSpriteUrl } from '../../transformer/trainer.transformer';

/** The face of a friend with a dot: green when they are online, grey when not */
@Component({
  selector: 'app-friend-avatar',
  template: `
    <span class="pg-ava" [style.width.px]="size()" [style.height.px]="size()">
      <!-- Zoomed in on the upper half of the sprite, as big as in the design -->
      <img
        [ngSrc]="spriteUrl()"
        alt=""
        width="80"
        height="80"
        class="h-[219%] w-[219%] max-w-none shrink-0 -translate-y-[4%] object-contain [image-rendering:pixelated]"
      />
    </span>
    <span
      class="absolute -bottom-px -right-px h-3.5 w-3.5 rounded-full border-2"
      [style.border-color]="ring()"
      [style.background]="friend().online ? 'var(--green)' : '#8b98bd'"
      [attr.data-online]="friend().online"
    ></span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage],
  host: { class: 'relative block shrink-0 leading-[0]' },
})
export class FriendAvatarComponent {
  readonly friend = input.required<Friend>();
  readonly size = input(42);
  /** Colour around the dot: the one of the surface it is on */
  readonly ring = input('var(--panel)');

  protected readonly spriteUrl = computed(() =>
    trainerSpriteUrl(this.friend().trainerSprite ?? DEFAULT_SPRITE_ID),
  );
}
