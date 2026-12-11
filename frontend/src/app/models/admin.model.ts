import { Role } from './auth.model';

/** Response of `GET` and `POST /api/admin/confirm` */
export type AdminConfirmation = {
  /** ISO 8601 instant until when this session may use the panel; `null` when it may not */
  expiresAt: string | null;
};

/** An account in the list of the admin panel */
export type AdminUser = {
  id: number;
  username: string;
  role: Role;
};

/** Response of `GET /api/admin/users`: a page of accounts, the admin's own first */
export type AdminUsersPage = {
  users: AdminUser[];
  total: number;
};

/** The roles the panel can give; ADMIN is only given from the database */
export type AssignableRole = Exclude<Role, 'ADMIN'>;
