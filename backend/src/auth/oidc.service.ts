import { Inject, Injectable } from '@nestjs/common';
import * as oidc from 'openid-client';
import type { AppConfig } from '../config/config';
import { APP_CONFIG } from '../config/config.module';
import type { SessionUser } from './request';
import type { LoginTransaction } from './session.service';

/** OIDC authorization code flow with PKCE against the configured issuer. */
@Injectable()
export class OidcService {
  private configuration?: Promise<oidc.Configuration>;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  async startLogin(origin: string): Promise<{ url: string; transaction: LoginTransaction }> {
    const configuration = await this.discover();
    const transaction = {
      state: oidc.randomState(),
      nonce: oidc.randomNonce(),
      verifier: oidc.randomPKCECodeVerifier(),
    };
    const url = oidc.buildAuthorizationUrl(configuration, {
      redirect_uri: `${origin}/auth/callback`,
      scope: 'openid profile email',
      code_challenge: await oidc.calculatePKCECodeChallenge(transaction.verifier),
      code_challenge_method: 'S256',
      state: transaction.state,
      nonce: transaction.nonce,
    });
    return { url: url.href, transaction };
  }

  /** `callbackUrl` is the full URL the IdP redirected to; without the query it is the redirect_uri. */
  async finishLogin(
    callbackUrl: URL,
    transaction: LoginTransaction,
  ): Promise<{ user: SessionUser; idToken?: string }> {
    const tokens = await oidc.authorizationCodeGrant(await this.discover(), callbackUrl, {
      pkceCodeVerifier: transaction.verifier,
      expectedState: transaction.state,
      expectedNonce: transaction.nonce,
      idTokenExpected: true,
    });
    const claims = tokens.claims();
    const login = claims?.preferred_username;
    if (typeof login !== 'string' || !login) throw new Error('ID token has no preferred_username');
    const name = typeof claims?.name === 'string' && claims.name ? claims.name : login;
    const email = typeof claims?.email === 'string' ? claims.email : '';
    return { user: { login, name, email }, idToken: tokens.id_token };
  }

  /**
   * `null` when the IdP is unreachable, the portal session is gone anyway. Without `idTokenHint`
   * (dev-login) Keycloak asks the user to confirm, and needs client_id to accept the redirect.
   */
  async logoutUrl(origin: string, idTokenHint: string | null): Promise<string | null> {
    try {
      return oidc.buildEndSessionUrl(await this.discover(), {
        client_id: this.config.oidc.clientId,
        post_logout_redirect_uri: `${origin}/`,
        ...(idTokenHint && { id_token_hint: idTokenHint }),
      }).href;
    } catch {
      return null;
    }
  }

  // Lazy, so the portal starts and serves /healthz while the IdP is down; a failure is retried.
  private discover(): Promise<oidc.Configuration> {
    const { issuer, clientId, clientSecret } = this.config.oidc;
    const url = new URL(issuer);
    this.configuration ??= oidc
      .discovery(url, clientId, clientSecret, undefined, {
        // Local Keycloak runs on plain HTTP.
        execute: url.protocol === 'http:' ? [oidc.allowInsecureRequests] : [],
      })
      .catch((error: unknown) => {
        this.configuration = undefined;
        throw error;
      });
    return this.configuration;
  }
}
