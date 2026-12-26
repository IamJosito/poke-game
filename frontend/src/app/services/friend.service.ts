import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AddedFriend,
  Friend,
  FriendActivity,
  FriendCard,
  FriendGroup,
  FriendInbox,
  FriendList,
  OfferKind,
  ReceivedPokemon,
  SentOffer,
} from '../models/friend.model';
import { BattleHistory, FriendBattleMode } from '../models/friend-battle.model';
import { LiveSituation } from '../models/live-trade.model';
import { TAB_HEADER, tabName } from './tab-name';

export const FRIENDS_URL = '/api/friends';
export const FRIEND_INBOX_URL = `${FRIENDS_URL}/inbox`;
export const FRIEND_ACTIVITY_URL = `${FRIENDS_URL}/activity`;
export const FRIEND_REQUESTS_URL = `${FRIENDS_URL}/requests`;
export const FRIEND_GROUPS_URL = `${FRIENDS_URL}/groups`;
export const CHALLENGES_URL = `${FRIENDS_URL}/challenges`;
export const LIVE_TRADES_URL = `${FRIENDS_URL}/live-trades`;

/** The friends of the account; the notice stream says when to ask for them again */
@Injectable({ providedIn: 'root' })
export class FriendService {
  private readonly http = inject(HttpClient);

  list(): Observable<FriendList> {
    return this.http.get<FriendList>(FRIENDS_URL);
  }

  /** What this tab shows, for the friends to see; null for a screen that is not told */
  tellActivity(activity: FriendActivity | null): Observable<void> {
    const headers = { [TAB_HEADER]: tabName() };
    return this.http.put<void>(FRIEND_ACTIVITY_URL, { activity }, { headers });
  }

  inbox(): Observable<FriendInbox> {
    return this.http.get<FriendInbox>(FRIEND_INBOX_URL);
  }

  /** 404: nobody by that name; 409: already friends, or no room for another one */
  add(username: string): Observable<AddedFriend> {
    return this.http.post<AddedFriend>(FRIEND_REQUESTS_URL, { username });
  }

  /** 404: answered already; 409: one of the two has no room */
  accept(requestId: number): Observable<Friend> {
    return this.http.post<Friend>(`${FRIEND_REQUESTS_URL}/${requestId}/accept`, null);
  }

  reject(requestId: number): Observable<void> {
    return this.http.post<void>(`${FRIEND_REQUESTS_URL}/${requestId}/reject`, null);
  }

  remove(friendId: number): Observable<void> {
    return this.http.delete<void>(`${FRIENDS_URL}/${friendId}`);
  }

  /** 409: the name is taken, or there is no room for another group */
  createGroup(name: string): Observable<FriendGroup> {
    return this.http.post<FriendGroup>(FRIEND_GROUPS_URL, { name });
  }

  /** 404: there is no such group; 409: the name is taken */
  renameGroup(groupId: number, name: string): Observable<FriendGroup> {
    return this.http.patch<FriendGroup>(`${FRIEND_GROUPS_URL}/${groupId}`, { name });
  }

  /** Its friends go to «General» */
  deleteGroup(groupId: number): Observable<void> {
    return this.http.delete<void>(`${FRIEND_GROUPS_URL}/${groupId}`);
  }

  /** Null for «General». 404: they are not a friend, or there is no such group */
  move(friendId: number, groupId: number | null): Observable<void> {
    return this.http.put<void>(`${FRIENDS_URL}/${friendId}/group`, { groupId });
  }

  /** 404: they are not a friend; 409: the copy cannot be sent */
  sendTrade(friendId: number, copyId: number, pokemonId: number): Observable<SentOffer> {
    return this.http.post<SentOffer>(`${FRIENDS_URL}/${friendId}/trades`, { copyId, pokemonId });
  }

  sendGift(friendId: number, copyId: number): Observable<SentOffer> {
    return this.http.post<SentOffer>(`${FRIENDS_URL}/${friendId}/gifts`, { copyId });
  }

  /** 404: cancelled or answered already; 409: that copy cannot be sent */
  acceptTrade(offerId: number, copyId: number): Observable<ReceivedPokemon> {
    return this.http.post<ReceivedPokemon>(`${FRIENDS_URL}/trades/${offerId}/accept`, { copyId });
  }

  /** 404: cancelled or answered already; 409: the Boxes are full */
  acceptGift(offerId: number): Observable<ReceivedPokemon> {
    return this.http.post<ReceivedPokemon>(`${FRIENDS_URL}/gifts/${offerId}/accept`, null);
  }

  rejectOffer(kind: OfferKind, offerId: number): Observable<void> {
    return this.http.post<void>(`${FRIENDS_URL}/${kind}/${offerId}/reject`, null);
  }

  cancelOffer(kind: OfferKind, offerId: number): Observable<void> {
    return this.http.delete<void>(`${FRIENDS_URL}/${kind}/${offerId}`);
  }

  /** The invitation to a trade in person, the trade or battle to be in and what friends answered */
  liveSituation(): Observable<LiveSituation> {
    return this.http.get<LiveSituation>(LIVE_TRADES_URL);
  }

  /** 404: they are not a friend; 409: they are offline, or one of the two has another trade */
  inviteToTrade(friendId: number): Observable<unknown> {
    return this.http.post(`${FRIENDS_URL}/${friendId}/live-trades`, null);
  }

  /** 404: it ran out or was called off */
  acceptLiveTrade(invitationId: string): Observable<{ room: string }> {
    return this.http.post<{ room: string }>(`${LIVE_TRADES_URL}/${invitationId}/accept`, null);
  }

  rejectLiveTrade(invitationId: string): Observable<void> {
    return this.http.post<void>(`${LIVE_TRADES_URL}/${invitationId}/reject`, null);
  }

  /** 404: they are not a friend; 409: they are offline, one of the two is busy or there is no team */
  challenge(friendId: number, mode: FriendBattleMode, teamId: number | null): Observable<unknown> {
    return this.http.post(`${FRIENDS_URL}/${friendId}/challenges`, { mode, teamId });
  }

  /** 404: answered or called off already; 409: one of the two is busy or has no team */
  acceptChallenge(challengeId: string, teamId: number | null): Observable<{ room: string }> {
    return this.http.post<{ room: string }>(`${CHALLENGES_URL}/${challengeId}/accept`, { teamId });
  }

  rejectChallenge(challengeId: string): Observable<void> {
    return this.http.post<void>(`${CHALLENGES_URL}/${challengeId}/reject`, null);
  }

  /** 404: they are not a friend */
  battles(friendId: number): Observable<BattleHistory> {
    return this.http.get<BattleHistory>(`${FRIENDS_URL}/${friendId}/battles`);
  }

  /** 404: they are not a friend */
  card(friendId: number): Observable<FriendCard> {
    return this.http.get<FriendCard>(`${FRIENDS_URL}/${friendId}/card`);
  }
}
