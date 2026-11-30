# Déployer le backend Steam

Le frontend ne contacte plus directement l'API Steam et ne contient aucune clé API. Toutes les requêtes Steam passent par les fonctions serverless du dossier `api/`.

## Déploiement Vercel

1. Importe ce dépôt dans Vercel.
2. Configure le projet avec le répertoire racine du dépôt.
3. Vercel détecte les fonctions dans `api/`. Le fichier `vercel.json` exporte aussi l'application Expo Web dans `dist/`.
4. Dans **Project Settings → Environment Variables**, configure les variables ci-dessous pour Production (et Preview si nécessaire).
5. Redéploie après avoir ajouté ou modifié les variables.
6. Dans les variables d'environnement du frontend, définis `EXPO_PUBLIC_BACKEND_URL` sur l'URL publique du déploiement.

### Variables serveur obligatoires

| Variable | Utilisation |
|---|---|
| `STEAM_API_KEY` | Clé Steam Web API, utilisée uniquement par les fonctions serveur |
| `STEAM_OPENID_SECRET` | Secret aléatoire d'au moins 32 caractères pour signer l'état OpenID |
| `BACKEND_URL` | URL HTTPS canonique du backend, sans slash final |
| `STEAM_AUTH_REDIRECT_URLS` | Liste séparée par des virgules des URL de retour exactes autorisées |

Génère un secret avec `openssl rand -hex 32`. N'ajoute jamais ces valeurs au code source, au dépôt Git ou à une variable `EXPO_PUBLIC_*`.

### Variables frontend

| Variable | Utilisation |
|---|---|
| `EXPO_PUBLIC_BACKEND_URL` | URL HTTPS publique du backend Vercel |

Exemple pour une application web publiée sur `https://my-tracker.vercel.app` et le scheme mobile déclaré dans `app.json` :

```env
EXPO_PUBLIC_BACKEND_URL=https://my-tracker.vercel.app
BACKEND_URL=https://my-tracker.vercel.app
STEAM_AUTH_REDIRECT_URLS=https://my-tracker.vercel.app/?steamAuth=1,tempapp://steam-auth
```

Les URL de retour doivent correspondre exactement à celles générées par l'application. Si le domaine web, le port local ou le scheme Expo change, adapte la liste. Pour tester en local, ajoute explicitement l'URL locale exacte, par exemple `http://localhost:8081/?steamAuth=1`. N'autorise pas des jokers ni des URL de domaines inconnus.

## Routes

- `GET /api/steam?action=resolve&profile=...` : SteamID64 à partir d'un SteamID64, d'un vanity ID ou d'un lien de profil Steam.
- `GET /api/steam?action=owned&steamId=...` : bibliothèque publique.
- `GET /api/steam?action=schema&appId=...` : schéma des succès.
- `GET /api/steam?action=achievements&steamId=...&appId=...` : succès du joueur.
- `GET /api/auth/steam?returnTo=...` : démarrage de Steam OpenID.
- `GET /api/auth/steam/callback` : validation de l'assertion OpenID et redirection vers l'application avec le SteamID64.

Les routes de données publiques activent CORS avec `Access-Control-Allow-Origin: *`. Les routes OpenID utilisent une redirection navigateur et un cookie d'état HttpOnly/Secure/SameSite=Lax; elles n'ont pas besoin d'un CORS avec cookies.

## Sécurité et limites Steam

- La clé Steam n'est lue que par `server/steamApi.ts` à partir de `process.env.STEAM_API_KEY`. Elle n'est jamais renvoyée au client.
- Steam OpenID authentifie l'identité, mais ne contourne pas les paramètres de confidentialité. Une bibliothèque privée ne devient pas accessible grâce à OpenID.
- Les routes publiques acceptent un SteamID64 et un AppID, mais ne donnent accès qu'aux données rendues publiques par Steam.
- Le CORS ouvert est adapté à ces lectures publiques. Pour une mise en production à grande échelle, ajoute une limitation de débit et de la surveillance d'abus au niveau du fournisseur de déploiement.
- Les clés serveur doivent être configurées dans le tableau de bord Vercel, pas dans `.env` commité.

## Vérification

Après déploiement, teste `/api/steam?action=resolve&profile=TON_PSEUDO`, puis lance une connexion Steam OpenID depuis l'application. Ensuite exécute :

```bash
npm install
npx tsc --noEmit
npx expo-doctor
npx expo start
```
