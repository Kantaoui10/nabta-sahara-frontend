export interface AuthUser {
  id?: number;
  fullName: string;
  email: string;
  farmName?: string;
  role?: string;
  token?: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  fullName: string;
  email: string;
  password: string;
  farmName?: string;
}
