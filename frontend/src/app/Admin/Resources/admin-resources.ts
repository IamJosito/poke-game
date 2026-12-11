import { ChangeDetectionStrategy, Component } from '@angular/core';
import { CardComponent } from '../../shared/Card/card.component';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';

/** Section of the admin panel still to come */
@Component({
  selector: 'app-admin-resources',
  template: `
    <app-card [heading]="'admin.resources' | translate" headingId="admin-resources-heading">
      <p class="text-white/80">{{ 'admin.soon' | translate }}</p>
    </app-card>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CardComponent, TranslatePipe],
})
export class AdminResourcesComponent {}
