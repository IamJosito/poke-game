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
};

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
