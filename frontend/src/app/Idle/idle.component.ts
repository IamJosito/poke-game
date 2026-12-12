import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MENU_IDLE_IMAGE } from '../Home/menu-artwork';
import { PokeBallComponent } from '../shared/PokeBall/poke-ball';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { AuthStore } from '../store/auth.store';
import { FarmStore } from '../store/farm.store';

/** Where to gather materials: the farm, and the zones to come */
@Component({
  selector: 'app-idle',
  templateUrl: './idle.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RouterLink, NgOptimizedImage, ScreenComponent, PokeBallComponent],
})
export class IdleComponent {
  protected readonly farm = inject(FarmStore);
  protected readonly authStore = inject(AuthStore);
  protected readonly farmImage = MENU_IDLE_IMAGE;

  constructor() {
    this.farm.show();
  }
}
