import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, shareReplay, throwError } from 'rxjs';
import { Language, LANGUAGES } from '../i18n/translations';

export const ITEM_URL = 'https://pokeapi.co/api/v2/item';

/** The "champions" version group: newer texts than this one are not used */
export const LATEST_VERSION_GROUP = 32;

/** The description of an item in each language that has one */
export type ItemTexts = Partial<Record<Language, string>>;

type ApiItem = {
  flavor_text_entries: {
    text: string;
    language: { name: string };
    version_group: { url: string };
  }[];
};

/** `32` for `https://pokeapi.co/api/v2/version-group/32/` */
function versionGroupOf(url: string): number {
  return Number(url.split('/').filter(Boolean).pop());
}

/** In each language, the text of the newest version up to the latest one used */
function textsOf({ flavor_text_entries }: ApiItem): ItemTexts {
  const texts: ItemTexts = {};
  for (const { code } of LANGUAGES) {
    let newest = 0;
    for (const entry of flavor_text_entries) {
      const version = versionGroupOf(entry.version_group.url);
      if (entry.language.name === code && version > newest && version <= LATEST_VERSION_GROUP) {
        newest = version;
        // The games break the lines to fit their screens
        texts[code] = entry.text
          .replace(/\u00ad\s*/g, '')
          .replace(/\s+/g, ' ')
          .trim();
      }
    }
  }
  return texts;
}

/** The descriptions of the items of PokeAPI, asked for only once per visit */
@Injectable({ providedIn: 'root' })
export class ItemDescriptionService {
  private readonly http = inject(HttpClient);
  private readonly cache = new Map<string, Observable<ItemTexts>>();

  texts(item: string): Observable<ItemTexts> {
    let texts = this.cache.get(item);
    if (!texts) {
      texts = this.http.get<ApiItem>(`${ITEM_URL}/${item}`).pipe(
        map(textsOf),
        // A failure is not remembered, so it can be retried
        catchError((error: unknown) => {
          this.cache.delete(item);
          return throwError(() => error);
        }),
        shareReplay(1),
      );
      this.cache.set(item, texts);
    }
    return texts;
  }
}
