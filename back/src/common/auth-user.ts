/** The user the guard attaches to every authenticated request (loaded from the database each time). */
export interface AuthUser {
  id: string;
  username: string;
  emailVerified: boolean;
}

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthUser;
    refreshTokens: false;
  }
}
