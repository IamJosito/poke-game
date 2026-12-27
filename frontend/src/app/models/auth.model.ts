import { HallOfFame } from './gym.model';

export type User = {
  id: number;
  username: string;
  /** ISO 8601 instant. Missing in sessions stored before trainer cards existed */
  createdAt?: string;
  /** `null` until the trainer chooses one */
  trainerSprite?: string | null;
  cardStyle?: string | null;
  /** `null` until the trainer chooses one; a code of `LANGUAGES` */
  language?: string | null;
  /** `null` until the trainer chooses one, which is Kanto; an id of `THEME_IDS` */
  theme?: string | null;
  /** `null` until the trainer chooses one, which is Aventura; an id of `SOUND_STYLE_IDS` */
  soundStyle?: string | null;
  /** Missing in sessions stored before roles existed, which means USER */
  role?: Role;
  /** Every capture comes out shiny; only an ADMIN can turn it on */
  alwaysShiny?: boolean;
  /** Whether friends see when they were last connected. Missing in older sessions, which means yes */
  showLastSeen?: boolean;
  /** Missing until they beat the Champion */
  hallOfFame?: HallOfFame;
  /** The same in the hard mode */
  hardHallOfFame?: HallOfFame;
};

/** What an account may do. Only an ADMIN sees the admin panel */
export type Role = 'USER' | 'TESTER' | 'ADMIN';

/** The role of `user`: USER when the session was stored before roles existed */
export function roleOf(user: User | null | undefined): Role {
  return user?.role ?? 'USER';
}

/** Body of `POST /api/auth/login` */
export type LoginRequest = {
  username: string;
  password: string;
};

/** Body of `POST /api/auth/register`. The code is emailed in `language`, English by default */
export type RegisterRequest = LoginRequest & {
  email: string;
  language?: string;
};

/**
 * Response of register and of asking for another code. The answer is the same whether the email
 * already has an account or not; in that case it gets a notice and no code will ever match.
 */
export type PendingRegistration = {
  /** Names the registration in `verify` and `resend`; it is not a session */
  registrationToken: string;
  resendAfterSeconds: number;
  expiresInSeconds: number;
};

/** Body of `POST /api/auth/register/verify`, which creates the account */
export type VerifyRequest = {
  registrationToken: string;
  code: string;
};

/** Body of `POST /api/auth/register/resend`. The API only kept the email's hash */
export type ResendRequest = {
  registrationToken: string;
  email: string;
  language?: string;
};

/** Response of login and of a verified registration. The token goes in `Authorization: Bearer <token>`. */
export type Session = {
  token: string;
  user: User;
};

/**
 * Response when a code is emailed to recover the password or to change the email. Recovering
 * answers the same whether the email has an account or not; without one, nothing is sent.
 */
export type PendingOperation = {
  /** Names the operation in its later steps; it is not a session */
  operationToken: string;
  resendAfterSeconds: number;
  expiresInSeconds: number;
};

/** Body of asking for another code. The API only kept the email's hash */
export type ResendCodeRequest = {
  operationToken: string;
  email: string;
  language?: string;
};

/** Body of each step that checks a code */
export type CodeRequest = {
  operationToken: string;
  code: string;
};
