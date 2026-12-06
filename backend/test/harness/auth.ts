import { testEnv } from './env';

export const portalHost = testEnv.PORTAL_HOST;
/** Cookie name on plain HTTP (local). */
export const SESSION_COOKIE = 'portal_session';
/** Cookie name on HTTPS. */
export const SECURE_SESSION_COOKIE = '__Host-portal_session';
export const SESSION_SECONDS = 8 * 60 * 60;

export interface TestUser {
  login: string;
  name: string;
  email: string;
}

/** Same accounts as the local Keycloak (docker/keycloak/init.mjs). */
export const testUsers = {
  jnovak: { login: 'jnovak', name: 'Jan Novák', email: 'jnovak@example.com' },
  pdvorak: { login: 'pdvorak', name: 'Petra Dvořáková', email: 'pdvorak@example.com' },
} satisfies Record<string, TestUser>;

export type TestUserLogin = keyof typeof testUsers;

export function resolveUser(user: TestUser | TestUserLogin): TestUser {
  return typeof user === 'string' ? testUsers[user] : user;
}
