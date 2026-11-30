import type { ApiRequest, ApiResponse } from '../../server/http';
import { first, getBackendUrl, jsonError } from '../../server/http';
import { allowedReturnTo, createSignedState } from '../../server/openid';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'GET') { jsonError(res, 405, 'Méthode non autorisée.'); return; }
  try {
    const returnTo = first(req.query.returnTo);
    if (!returnTo || !allowedReturnTo(returnTo)) {
      jsonError(res, 400, 'URL de retour non autorisée. Configure STEAM_AUTH_REDIRECT_URLS avec les URL exactes.');
      return;
    }

    const backendUrl = getBackendUrl(req);
    const callback = `${backendUrl}/api/auth/steam/callback`;
    const state = await createSignedState(returnTo);
    const returnUrl = new URL(callback);
    returnUrl.searchParams.set('state', state);

    res.setHeader('Set-Cookie', `steam_openid_state=${encodeURIComponent(state)}; HttpOnly; Secure; SameSite=Lax; Path=/api/auth/steam; Max-Age=600`);
    res.setHeader('Cache-Control', 'no-store');
    const openId = new URL('https://steamcommunity.com/openid/login');
    openId.searchParams.set('openid.ns', 'http://specs.openid.net/auth/2.0');
    openId.searchParams.set('openid.mode', 'checkid_setup');
    openId.searchParams.set('openid.return_to', returnUrl.toString());
    openId.searchParams.set('openid.realm', `${backendUrl}/`);
    openId.searchParams.set('openid.identity', 'http://specs.openid.net/auth/2.0/identifier_select');
    openId.searchParams.set('openid.claimed_id', 'http://specs.openid.net/auth/2.0/identifier_select');
    res.redirect(openId.toString());
  } catch (error) {
    jsonError(res, 500, error instanceof Error ? error.message : 'Impossible de démarrer Steam OpenID.');
  }
}
