export type User = {
  id: number;
  username: string;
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
