import { Session } from '../models/auth.model';
import { SESSION_STORAGE_KEY } from '../services/session-storage.service';

export const ASH_SESSION: Session = { token: 'ash-token', user: { id: 1, username: 'ash' } };

/** Stores a session the way a previous login would have, before the app starts. */
export function storeSession(session: Session | null = ASH_SESSION): void {
  if (session) {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } else {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  }
}

/** An admin, who sees the admin panel */
export const OAK_ADMIN_SESSION: Session = {
  token: 'oak-token',
  user: { id: 7, username: 'oak', role: 'ADMIN', alwaysShiny: false },
};
