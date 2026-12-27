import { inject, Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { GymDifficulty } from '../models/gym.model';

/** Which of the two leagues an address is about: the normal one unless it says `difficulty=hard` */
export function difficultyOf(params: { get(name: string): string | null }): GymDifficulty {
  return params.get('difficulty') === 'hard' ? 'hard' : 'normal';
}

/** What an address, or a request, says of a league: nothing of the normal one */
export function difficultyQuery(difficulty: GymDifficulty): { difficulty?: GymDifficulty } {
  return difficulty === 'normal' ? {} : { difficulty };
}

/** The address of a page about that league, whole */
export function withDifficulty(path: string, difficulty: GymDifficulty): string {
  return difficulty === 'normal' ? path : `${path}?difficulty=${difficulty}`;
}

/** The league the page on screen is about. Must be called from an injection context */
export function pageDifficulty(): Signal<GymDifficulty> {
  const route = inject(ActivatedRoute);
  return toSignal(route.queryParamMap.pipe(map(difficultyOf)), { requireSync: true });
}
