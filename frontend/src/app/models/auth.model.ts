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

/** Body of `POST /api/auth/register` */
export type RegisterRequest = LoginRequest & {
  email: string;
};

/** Response of login and register. The token goes in `Authorization: Bearer <token>`. */
export type Session = {
  token: string;
  user: User;
};
