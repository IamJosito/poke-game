import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AddedFriend,
  Friend,
  FriendCard,
  FriendInbox,
  FriendList,
  OfferKind,
  ReceivedPokemon,
  SentOffer,
} from '../models/friend.model';

export const FRIENDS_URL = '/api/friends';
export const FRIEND_INBOX_URL = `${FRIENDS_URL}/inbox`;
export const FRIEND_REQUESTS_URL = `${FRIENDS_URL}/requests`;

/** The friends of the account; the notice stream says when to ask for them again */
@Injectable({ providedIn: 'root' })
export class FriendService {
  private readonly http = inject(HttpClient);

  list(): Observable<FriendList> {
    return this.http.get<FriendList>(FRIENDS_URL);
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

  /** 404: they are not a friend */
  card(friendId: number): Observable<FriendCard> {
    return this.http.get<FriendCard>(`${FRIENDS_URL}/${friendId}/card`);
  }
}
