import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { FriendService } from '../services/friend.service';
import { pageDifficulty } from '../services/gym-difficulty';
import { EmptyStateComponent } from '../shared/EmptyState/empty-state';
import { GymDifficultyComponent } from '../shared/GymDifficulty/gym-difficulty';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { findCardStyle } from './catalog/catalog';
import { CardFaceComponent } from './TrainerCard/card-face';
import { TrainerCardDataService } from './TrainerCard/trainer-card-data';

/** The trainer card of a friend, in the design they wear, at /friends/:id/card: only to be seen */
@Component({
  selector: 'app-friend-card-page',
  templateUrl: './friend-card-page.component.html',
  styleUrl: './trainer-card-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CardFaceComponent,
    EmptyStateComponent,
    GymDifficultyComponent,
    NgTemplateOutlet,
    PgIconComponent,
    ScreenComponent,
    TranslatePipe,
  ],
})
export class FriendCardPageComponent {
  private readonly friends = inject(FriendService);
  private readonly cardData = inject(TrainerCardDataService);

  private readonly friendId = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => Number(params.get('id')))),
    { initialValue: 0 },
  );
  protected readonly card = rxResource({
    params: () => this.friendId(),
    stream: ({ params }) => this.friends.card(params),
  });

  private readonly difficulty = pageDifficulty();
  protected readonly data = computed(() =>
    this.card.hasValue() ? this.cardData.ofFriend(this.card.value(), this.difficulty()) : null,
  );
  protected readonly layout = computed(
    () => findCardStyle(this.card.hasValue() ? this.card.value().cardStyle : null).layout,
  );
  /** They are not a friend, or not any more: trying again would not help */
  protected readonly missing = computed(() => {
    const error = this.card.error();
    return error instanceof HttpErrorResponse && error.status === 404;
  });
}
