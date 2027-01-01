import { TranslationKey } from '../i18n/translations';
import { HttpErrorResponse } from '@angular/common/http';
import { computed, effect, inject, signal, untracked } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';
import { firstValueFrom, Observable } from 'rxjs';
import { LEGENDARIES } from '../catalog/species';
import {
  CaptureResult,
  CaughtItem,
  CopyList,
  Encounter,
  isLocked,
  PokemonCopy,
  Recycled,
} from '../models/capture.model';
import { CaptureService, EMPTY_COPIES } from '../services/capture.service';
import {
  addCopy,
  boxesOf,
  inBoxOrder,
  moveCopies,
  moveCopy,
  protectCopy,
  removeCopies,
  removeCopy,
  sortCopies,
} from '../services/guest-box';
import { GuestProgressService } from '../services/guest-progress.service';
import { LanguageService } from '../services/language.service';
import { RequestQueue } from '../services/request-queue';
import { SessionStorageService } from '../services/session-storage.service';
import { ToastService } from '../shared/Toast/toast.service';
import { Earnings } from '../models/wallet.model';
import { ReputationStore } from './reputation.store';
import { WalletStore } from './wallet.store';

/**
 * What catching an encounter came to: `kept`; `notKept`, paid but with no room for it; `gone`, the
 * encounter cannot be caught any more; or `failed`, which can be tried again.
 */
export type CaptureOutcome = 'kept' | 'notKept' | 'gone' | 'failed';

/** The API answers these when an encounter is someone else's, replaced, used or expired */
const GONE = [404, 409, 410];

/** A capture that was paid but not kept, because every Box is full */
export type FullBoxes = { pokemonId: number; pokedollars: number; shinyTokens: number };

type CaptureState = {
  /** Copies left after each capture or release the API confirmed during this session */
  confirmedCounts: Record<number, number>;
  savingIds: number[];
  saveError: TranslationKey | null;
  releaseError: TranslationKey | null;
  /** The copies are only requested once a screen asks for them */
  copiesRequested: boolean;
  releasingCopyIds: number[];
  /** Changes of the places (a move or a sort) sent to the API whose answer has not arrived yet */
  pendingMoves: number;
  moveError: TranslationKey | null;
  /** The last Pokémon caught that did not fit in the full Boxes, with what the capture paid */
  fullBoxes: FullBoxes | null;
  /** What the server paid for the last capture it answered */
  lastEarned: Earnings | null;
  /** The item the last Pokémon caught held */
  lastHeldItem: CaughtItem | null;
};

const initialState: CaptureState = {
  confirmedCounts: {},
  savingIds: [],
  saveError: null,
  releaseError: null,
  copiesRequested: false,
  releasingCopyIds: [],
  pendingMoves: 0,
  moveError: null,
  fullBoxes: null,
  lastEarned: null,
  lastHeldItem: null,
};

/** The API answers 409 when what was going to be released is protected, working or the last one */
function releaseError(error: unknown): TranslationKey {
  if (!(error instanceof HttpErrorResponse) || error.status !== 409) {
    return 'errors.release';
  }
  return error.error?.code === 'LAST_POKEMON' ? 'errors.releaseLast' : 'errors.releaseBlocked';
}

/** What the API says of a change of the copies that cannot be done */
const CONFLICT_CODES: Record<string, TranslationKey> = {
  ITEM_REPEATED: 'errors.teamItemRepeated',
  COPY_RESERVED: 'errors.reserved',
};

/** Asks again for the copies, but only when a screen has asked for them before */
function refreshCopies(store: {
  copiesRequested(): boolean;
  _copiesResource: { reload(): boolean };
}) {
  if (store.copiesRequested()) {
    store._copiesResource.reload();
  }
}

export const CaptureStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withProps(() => {
    const _service = inject(CaptureService);
    const _session = inject(SessionStorageService);
    const _guest = inject(GuestProgressService);
    const _wallet = inject(WalletStore);
    const _reputation = inject(ReputationStore);
    const _queue = inject(RequestQueue);
    const _toasts = inject(ToastService);
    const _language = inject(LanguageService);
    const _copiesRequested = signal(false);
    // Moves reach the API one after another, in the order they were made
    const _moves = { last: Promise.resolve() };
    return {
      _moves,
      _service,
      _session,
      _guest,
      _wallet,
      _reputation,
      _queue,
      _toasts,
      _language,
      _copiesRequested,
      _resource: _service.capturedResource(_session.token),
      _copiesResource: _service.copiesResource(_session.token, _copiesRequested),
    };
  }),
  withComputed(({ _resource, _copiesResource, _guest, _session, confirmedCounts }) => ({
    /**
     * Every copy with its slot, in the order of the Boxes; empty until the copies are loaded. Without
     * a session they are the ones kept in this browser.
     */
    // Reading value() of a failed resource throws, so check hasValue() first
    copies: computed((): PokemonCopy[] => {
      if (!_session.token()) {
        return _guest.copies();
      }
      return _copiesResource.hasValue() ? _copiesResource.value().copies : [];
    }),
    boxSize: computed(() =>
      _copiesResource.hasValue() ? _copiesResource.value().boxSize : EMPTY_COPIES.boxSize,
    ),
    boxes: computed(() =>
      !_session.token()
        ? boxesOf(_guest.copies())
        : _copiesResource.hasValue()
          ? _copiesResource.value().boxes
          : EMPTY_COPIES.boxes,
    ),
    /** The copies are the ones the API gave, not the empty list there is until it answers */
    copiesLoaded: computed(() => ['resolved', 'local'].includes(_copiesResource.status())),
    copiesLoading: computed(() => _copiesResource.isLoading()),
    copiesError: computed((): TranslationKey | null =>
      _copiesResource.error() ? 'errors.loadCaptures' : null,
    ),
    /** How many copies of each Pokémon the trainer has; the ones they have none of are left out */
    capturedCounts: computed(() => {
      const counts = new Map<number, number>();
      if (!_session.token()) {
        for (const { pokemonId } of _guest.copies()) {
          counts.set(pokemonId, (counts.get(pokemonId) ?? 0) + 1);
        }
        return counts;
      }
      for (const { pokemonId, quantity } of _resource.hasValue() ? _resource.value() : []) {
        counts.set(pokemonId, quantity);
      }
      for (const [id, quantity] of Object.entries(confirmedCounts())) {
        counts.set(Number(id), quantity);
      }
      for (const [id, quantity] of counts) {
        if (quantity <= 0) {
          counts.delete(id);
        }
      }
      return counts;
    }),
    loading: computed(() => _resource.isLoading()),
    loadError: computed((): TranslationKey | null =>
      _resource.error() ? 'errors.loadCaptures' : null,
    ),
  })),
  withMethods(({ copies, copiesLoaded, _session }) => ({
    /**
     * Whether an account would be left with no Pokémon without those ones, which the API does not
     * allow. A visitor can always catch another one
     */
    leavesNone(leaving: readonly PokemonCopy[]): boolean {
      const ids = new Set(leaving.map(({ id }) => id));
      return (
        _session.token() !== null &&
        copiesLoaded() &&
        ids.size > 0 &&
        copies().every(({ id }) => ids.has(id))
      );
    },
  })),
  withComputed(({ capturedCounts }) => ({
    capturedIds: computed((): ReadonlySet<number> => new Set(capturedCounts().keys())),
  })),
  withMethods((store) => {
    /**
     * Sends a change of the places to the API once the ones before it are done, and keeps what it
     * answers only when no later change is on its way: an earlier answer would undo it.
     */
    async function change(
      token: string,
      send: () => Observable<CopyList>,
      error: TranslationKey,
      // The API answers 409 for a copy that works in the farm
      conflict: TranslationKey = error === 'errors.move' ? 'errors.moveWorking' : error,
    ): Promise<boolean> {
      patchState(store, ({ pendingMoves }) => ({
        pendingMoves: pendingMoves + 1,
        moveError: null,
      }));

      const request = store._moves.last.then(async () => {
        let answer: CopyList | null = null;
        try {
          answer = await firstValueFrom(send());
        } catch (failure) {
          const blocked = failure instanceof HttpErrorResponse && failure.status === 409;
          const code = blocked ? (failure.error as { code?: string } | null)?.code : null;
          patchState(store, {
            moveError: CONFLICT_CODES[code ?? ''] ?? (blocked ? conflict : error),
          });
        }
        patchState(store, ({ pendingMoves }) => ({ pendingMoves: pendingMoves - 1 }));
        if (store._session.token() === token && store.pendingMoves() === 0) {
          if (answer) {
            store._copiesResource.set(answer);
          } else {
            store._copiesResource.reload();
          }
        }
        return answer !== null;
      });
      store._moves.last = request.then(() => undefined);
      return request;
    }

    function fullBoxes(pokemonId: number, { earned }: CaptureResult): FullBoxes {
      return {
        pokemonId,
        pokedollars: earned?.pokedollars ?? 0,
        shinyTokens: earned?.shinyTokens ?? 0,
      };
    }

    function warn(key: TranslationKey): void {
      store._toasts.error(store._language.translate(key));
    }

    /** A visitor keeps what they catch in this browser, and is paid nothing */
    async function guestCapture(encounterId: string, pokemonId: number): Promise<CaptureOutcome> {
      const answer = await firstValueFrom(
        store._service.capture(encounterId, store._guest.guestId()),
      );
      if (store._session.token()) {
        // They logged in meanwhile, and nothing of a visitor goes to an account
        return 'gone';
      }
      // As with an account, a legendary Pokémon the visitor already has is not kept
      const id = answer.copy?.pokemonId;
      if (id && LEGENDARIES.includes(id) && store._guest.copies().some((c) => c.pokemonId === id)) {
        warn('capture.legendaryOwned');
        return 'notKept';
      }
      const copies = answer.copy && addCopy(store._guest.copies(), answer.copy);
      if (!copies) {
        patchState(store, { fullBoxes: fullBoxes(pokemonId, answer) });
        return 'notKept';
      }
      store._guest.setCopies(copies);
      return 'kept';
    }

    async function accountCapture(
      token: string,
      encounterId: string,
      pokemonId: number,
      ball?: string,
    ): Promise<CaptureOutcome> {
      const answer = await firstValueFrom(store._service.capture(encounterId, null, ball));
      // A legendary Pokémon the trainer already has is not kept either, and pays nothing
      const owned = LEGENDARIES.includes(pokemonId) && store.capturedIds().has(pokemonId);
      if (store._session.token() === token) {
        const { quantity } = answer;
        if (quantity !== null) {
          patchState(store, ({ confirmedCounts }) => ({
            confirmedCounts: { ...confirmedCounts, [pokemonId]: quantity },
          }));
        }
        if (answer.saved) {
          refreshCopies(store);
        }
        patchState(store, {
          lastEarned: answer.earned ?? null,
          lastHeldItem: answer.heldItem ?? null,
        });
        store._wallet.receive(answer);
        store._reputation.receive(answer.reputation);
      }
      if (answer.saved) {
        return 'kept';
      }
      if (owned) {
        warn('capture.legendaryOwned');
      } else {
        patchState(store, { fullBoxes: fullBoxes(pokemonId, answer) });
      }
      return 'notKept';
    }

    return {
      /**
       * Asks the server for a wild Pokémon, which replaces the one before. A visitor gets the id
       * they go by with their first one.
       */
      async encounter(): Promise<Encounter> {
        if (store._session.token()) {
          return firstValueFrom(store._service.encounter(null));
        }
        return store._queue.run(async () => {
          const guestId = store._guest.guestId();
          const made = await firstValueFrom(store._service.encounter(guestId));
          if (!guestId && made.guestId && !store._session.token()) {
            store._guest.setGuestId(made.guestId);
          }
          return made;
        });
      },
      /**
       * A Pokémon only counts as captured once the API has saved it. Copies pile up, except for the
       * legendary Pokémon, which are kept once. The server pays an account for it.
       */
      async capture(
        encounterId: string,
        pokemonId: number,
        ball?: string,
      ): Promise<CaptureOutcome> {
        const token = store._session.token();
        if (store.savingIds().includes(pokemonId)) {
          return 'failed';
        }

        patchState(store, ({ savingIds }) => ({
          savingIds: [...savingIds, pokemonId],
          saveError: null,
          lastEarned: null,
          lastHeldItem: null,
        }));

        try {
          return token
            ? await accountCapture(token, encounterId, pokemonId, ball)
            : await guestCapture(encounterId, pokemonId);
        } catch (error) {
          const gone = error instanceof HttpErrorResponse && GONE.includes(error.status);
          patchState(store, {
            saveError: gone ? 'errors.encounterGone' : 'errors.saveCapture',
          });
          return gone ? 'gone' : 'failed';
        } finally {
          patchState(store, ({ savingIds }) => ({
            savingIds: savingIds.filter((id) => id !== pokemonId),
          }));
        }
      },
      /** The warning of the full Boxes was read */
      closeFullBoxes(): void {
        patchState(store, { fullBoxes: null });
      },
      /** A new wild Pokémon leaves behind what went wrong with the one before */
      clearSaveError(): void {
        patchState(store, { saveError: null });
      },
      /** Starts requesting the copies with their slots, which the Box screen shows */
      loadCopies(): void {
        store._copiesRequested.set(true);
        patchState(store, { copiesRequested: true });
      },
      /** Releases that copy only, which stays until the API has released it. A protected one stays */
      async releaseCopy(copy: PokemonCopy): Promise<Recycled | undefined> {
        const token = store._session.token();
        if (isLocked(copy) || copy.working) {
          patchState(store, {
            releaseError: isLocked(copy) ? 'errors.releaseProtected' : 'errors.releaseBlocked',
          });
          return;
        }
        if (!token) {
          store._guest.setCopies(removeCopy(store._guest.copies(), copy.id));
          return;
        }
        if (store.releasingCopyIds().includes(copy.id)) {
          return;
        }

        patchState(store, ({ releasingCopyIds }) => ({
          releasingCopyIds: [...releasingCopyIds, copy.id],
          releaseError: null,
        }));

        try {
          const { quantity, recycled } = await firstValueFrom(store._service.releaseCopy(copy.id));
          if (store._session.token() === token) {
            patchState(store, ({ confirmedCounts }) => ({
              confirmedCounts: { ...confirmedCounts, [copy.pokemonId]: quantity },
            }));
            refreshCopies(store);
          }
          return recycled;
        } catch (error) {
          patchState(store, { releaseError: releaseError(error) });
          refreshCopies(store);
          return;
        } finally {
          patchState(store, ({ releasingCopyIds }) => ({
            releasingCopyIds: releasingCopyIds.filter((id) => id !== copy.id),
          }));
        }
      },
      /**
       * Releases several copies at once, which stay until the API has released them. The protected
       * ones are left out and stay in the Box.
       */
      async releaseCopies(copies: PokemonCopy[]): Promise<Recycled | undefined> {
        const token = store._session.token();
        const ids = copies
          .filter(
            (copy) =>
              !isLocked(copy) && !copy.working && !store.releasingCopyIds().includes(copy.id),
          )
          .map((copy) => copy.id);
        if (!ids.length) {
          return;
        }
        if (!token) {
          store._guest.setCopies(removeCopies(store._guest.copies(), ids));
          return;
        }

        patchState(store, ({ releasingCopyIds }) => ({
          releasingCopyIds: [...releasingCopyIds, ...ids],
          releaseError: null,
        }));

        try {
          const answer = await firstValueFrom(store._service.releaseCopies(ids));
          if (store._session.token() === token) {
            const species = new Set(copies.map((copy) => copy.pokemonId));
            const left = Object.fromEntries(
              [...species].map((pokemonId) => [
                pokemonId,
                answer.copies.filter((copy) => copy.pokemonId === pokemonId).length,
              ]),
            );
            patchState(store, ({ confirmedCounts }) => ({
              confirmedCounts: { ...confirmedCounts, ...left },
            }));
            store._copiesResource.set(answer);
          }
          return answer.recycled;
        } catch (error) {
          patchState(store, { releaseError: releaseError(error) });
          refreshCopies(store);
          return;
        } finally {
          patchState(store, ({ releasingCopyIds }) => ({
            releasingCopyIds: releasingCopyIds.filter((id) => !ids.includes(id)),
          }));
        }
      },
      /** Protects a copy from being released, or takes the protection off. The Box shows it right away */
      async protectCopy(copy: PokemonCopy, isProtected: boolean): Promise<void> {
        const token = store._session.token();
        if (!token) {
          store._guest.setCopies(protectCopy(store._guest.copies(), copy.id, isProtected));
          return;
        }
        if (!store._copiesResource.hasValue()) {
          return;
        }
        const before = store._copiesResource.value();
        if (!before.copies.some(({ id }) => id === copy.id)) {
          return;
        }
        store._copiesResource.set({
          ...before,
          copies: protectCopy(before.copies, copy.id, isProtected),
        });
        await change(
          token,
          () => store._service.protectCopy(copy.id, isProtected),
          'errors.protect',
        );
      },
      /**
       * Moves several copies together to the free slots of a box from a slot on. The Box shows the
       * move right away; when they do not fit nothing moves.
       */
      async moveCopies(copies: PokemonCopy[], box: number, slot: number): Promise<void> {
        const token = store._session.token();
        const ids = copies.map((copy) => copy.id);
        // Reading value() of a failed resource throws
        const loaded = store._copiesResource.hasValue() ? store._copiesResource.value().copies : [];
        const before = token ? loaded : store._guest.copies();
        if (before.some((copy) => ids.includes(copy.id) && copy.working)) {
          patchState(store, { moveError: 'errors.moveWorking' });
          return;
        }
        const moved = moveCopies(before, ids, box, slot);
        if (!moved) {
          patchState(store, { moveError: 'errors.noRoom' });
          return;
        }
        if (moved === before) {
          return;
        }
        patchState(store, { moveError: null });
        if (!token) {
          store._guest.setCopies(moved);
          return;
        }
        store._copiesResource.set({
          boxSize: store.boxSize(),
          boxes: store.boxes(),
          copies: moved,
        });
        await change(token, () => store._service.moveCopies(ids, box, slot), 'errors.move');
      },
      /**
       * Moves that copy to a slot, swapping with the one there. The Box shows the move right away and
       * goes back to what the API says if the move fails.
       */
      async moveCopy(copy: PokemonCopy, box: number, slot: number): Promise<void> {
        const token = store._session.token();
        if (!token) {
          store._guest.setCopies(moveCopy(store._guest.copies(), copy.id, box, slot));
          return;
        }
        if (!store._copiesResource.hasValue()) {
          return;
        }
        const before = store._copiesResource.value();
        const current = before.copies.find(({ id }) => id === copy.id);
        // A copy of the team leaves it through the team, not through the slots
        if (!current || current.box === null || (current.box === box && current.slot === slot)) {
          return;
        }

        const occupant = before.copies.find((other) => other.box === box && other.slot === slot);
        // Swapping would move the one there too
        if (current.working || occupant?.working) {
          patchState(store, { moveError: 'errors.moveWorking' });
          return;
        }
        const moved = inBoxOrder(
          before.copies.map((other) => {
            if (other.id === copy.id) {
              return { ...other, box, slot };
            }
            return other.id === occupant?.id
              ? { ...other, box: current.box, slot: current.slot }
              : other;
          }),
        );
        store._copiesResource.set({ ...before, copies: moved });
        await change(token, () => store._service.moveCopy(copy.id, box, slot), 'errors.move');
      },
      /**
       * Sorts the copies by Pokédex number, those of one box or of every box when none is given. The
       * answer of the API puts them in place.
       */
      async sortCopies(box: number | null): Promise<void> {
        const token = store._session.token();
        if (!store.copies().length) {
          return;
        }
        if (!token) {
          store._guest.setCopies(sortCopies(store._guest.copies(), box));
          return;
        }
        await change(token, () => store._service.sortCopies(box), 'errors.sort');
      },
      /**
       * A change of the copies decided elsewhere, like the team or a nickname: the Box shows
       * [changed] right away and goes back to what the API says if it fails. True once it is saved.
       * Only an account can do it.
       */
      async changeCopies(
        changed: PokemonCopy[],
        send: () => Observable<CopyList>,
        error: TranslationKey,
        conflict?: TranslationKey,
      ): Promise<boolean> {
        const token = store._session.token();
        patchState(store, { moveError: null });
        if (!token || !store._copiesResource.hasValue()) {
          return false;
        }
        store._copiesResource.set({ ...store._copiesResource.value(), copies: changed });
        return change(token, send, error, conflict);
      },
      /** A copy as the training zone left it, in the list without asking for every copy again */
      receiveTrained(trained: PokemonCopy): void {
        if (!store._session.token() || !store._copiesResource.hasValue()) {
          return;
        }
        const list = store._copiesResource.value();
        store._copiesResource.set({
          ...list,
          copies: list.copies.map((copy) => (copy.id === trained.id ? trained : copy)),
        });
      },
      /** Which item each copy holds, by the id of the copy; the ones that are not there hold none */
      receiveHeldItems(holders: ReadonlyMap<number, string>): void {
        if (!store._session.token() || !store._copiesResource.hasValue()) {
          return;
        }
        const list = store._copiesResource.value();
        const itemOf = ({ id }: PokemonCopy) => holders.get(id) ?? null;
        if (list.copies.some((copy) => (copy.heldItem ?? null) !== itemOf(copy))) {
          store._copiesResource.set({
            ...list,
            copies: list.copies.map((copy) => ({ ...copy, heldItem: itemOf(copy) })),
          });
        }
      },
      /** Shows why a change of the copies was not even sent */
      refuseChange(error: TranslationKey): void {
        patchState(store, { moveError: error });
      },
      /** Everything again: the counts too, over those known by the last captures and releases */
      reload(): void {
        patchState(store, { confirmedCounts: {} });
        store._resource.reload();
        refreshCopies(store);
      },
      reloadCopies(): void {
        refreshCopies(store);
      },
    };
  }),
  withHooks({
    onInit(store) {
      // Captures belong to one user: forget the ones of the previous session
      // The first run is not a change: a screen may have asked for the copies already
      let previous = store._session.token();
      effect(() => {
        const token = store._session.token();
        untracked(() => {
          if (token !== previous) {
            previous = token;
            patchState(store, initialState);
            store._copiesRequested.set(false);
          }
        });
      });
    },
  }),
);
