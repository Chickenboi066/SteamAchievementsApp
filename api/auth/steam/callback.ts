import type { ApiRequest, ApiResponse } from '../../../server/http';
import { first, getBackendUrl, jsonError } from '../../../server/http';
import { allowedReturnTo, cookieValue, verifySignedState } from '../../../server/openid';
import { isSteamId64 } from '../../../server/steamApi';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'GET') { jsonError(res, 405, 'Méthode non autorisée.'); return; }
  try {
    const state = first(req.query.state);
    const cookieState = cookieValue(req, 'steam_openid_state');
    if (!state || !cookieState || state !== cookieState) {
      jsonError(res, 400, 'État OpenID invalide ou expiré. Recommence la connexion.');
      return;
    }
    const payload = await verifySignedState(state);
    if (!payload || !allowedReturnTo(payload.returnTo)) {
      jsonError(res, 400, 'État de connexion invalide ou URL de retour non autorisée.');
      return;
    }

    const callbackUrl = `${getBackendUrl(req)}/api/auth/steam/callback`;
    const returnedUrl = first(req.query['openid.return_to']);
    const returned = new URL(returnedUrl);
    const expected = new URL(callbackUrl);
    if (returned.origin !== expected.origin || returned.pathname !== expected.pathname ||
        returned.searchParams.get('state') !== state ||
        first(req.query['openid.mode']) !== 'id_res') {
      jsonError(res, 400, 'Réponse Steam OpenID invalide.');
      return;
    }

    const claimedId = first(req.query['openid.claimed_id']);
    const match = claimedId.match(/https?:\/\/steamcommunity\.com\/openid\/id\/(\d{17})\/?$/);
    const steamId = match?.[1] ?? '';
    if (!isSteamId64(steamId)) { jsonError(res, 400, 'SteamID64 absent de la réponse Steam.'); return; }

    const verification = new URLSearchParams();
    Object.entries(req.query).forEach(([key, value]) => {
      if (key.startsWith('openid.') && typeof value === 'string') verification.set(key, value);
    });
    verification.set('openid.mode', 'check_authentication');
    const verified = await fetch('https://steamcommunity.com/openid/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: verification.toString(),
    });
    const verificationText = await verified.text();
    if (!verified.ok || !/is_valid:true/i.test(verificationText)) {
      jsonError(res, 401, 'Steam n’a pas validé cette authentification OpenID.');
      return;
    }

    const redirect = new URL(payload.returnTo);
    redirect.searchParams.set('steamId', steamId);
    res.setHeader('Set-Cookie', 'steam_openid_state=; HttpOnly; Secure; SameSite=Lax; Path=/api/auth/steam; Max-Age=0');
    res.setHeader('Cache-Control', 'no-store');
    res.redirect(redirect.toString());
  } catch (error) {
    jsonError(res, 500, error instanceof Error ? error.message : 'Erreur durant le retour Steam OpenID.');
  }
}
