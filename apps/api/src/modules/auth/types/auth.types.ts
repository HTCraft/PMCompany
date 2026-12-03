export interface JwtAccessPayload {
  sub: string;
  email: string;
  type: 'access';
}

export interface JwtRefreshPayload {
  sub: string;
  jti: string; // ID refresh-токена в БД
  type: 'refresh';
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResult extends AuthTokens {
  user: {
    id: string;
    email: string;
    firstName?: string | null;
    lastName?: string | null;
    roles: string[];
    permissions: string[];
  };
}

export interface RegisterResult {
  /** Аккаунт создан неактивным — нужно подтвердить email кодом из письма */
  requiresVerification: true;
  email: string;
}
