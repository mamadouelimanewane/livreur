# livreur

Application front hybride pour un back-office de mobilite/livraison, avec :

- une interface web d'administration en React + Vite ;
- deux experiences mobiles (`user` et `driver`) rendues via WebView ;
- un packaging Android via Capacitor et Expo/EAS.

Le depot contient surtout un socle UI riche. Plusieurs ecrans utilisent encore des donnees mockees et une authentification locale simulee.

## Stack

- React 19
- Vite 8
- React Router 6
- Capacitor 8
- Expo 55
- React Native WebView

## Architecture

### Web admin

- Point d'entree : `src/main.jsx`
- Routage principal : `src/App.jsx`
- Layout admin : `src/layouts/AdminLayout.jsx`
- Auth locale mockee : `src/context/AuthContext.jsx`

Le back-office est protege par un wrapper `RequireAuth`. Les routes `/mobile/user` et `/mobile/driver` sont exposees hors layout admin.

### Mobile

Le point d'entree natif est `App.native.jsx`.

L'application native ne reconstruit pas une interface mobile complete : elle charge une route web dans un `WebView` selon `APP_TARGET` :

- `user` -> `/mobile/user`
- `driver` -> `/mobile/driver`

### Donnees et services

Les ecrans s'appuient sur une couche `src/services/api/` qui appelle le backend Express + PostgreSQL du dossier `server/` via `apiClient` (`/api`, proxifie par Vite en developpement).

Aujourd'hui :

- l'authentification passe par l'API (`POST /api/auth/login`, jeton JWT) ; aucun identifiant n'est present dans le bundle client ;
- toutes les routes `/api/*` hors sante et connexion exigent un jeton `Authorization: Bearer <jeton>` ;
- une partie des services (`livipass`, `livistars`, `livivoice`, `livigreen`, `livimoto`, `livicommunity`, `livishare`, `liviflex`, `liviprotect`) reste simulee, et plusieurs ecrans de parametrage ne sont pas encore branches ;
- Supabase n'est plus utilise pour l'auth mais reste present dans `realtimeService`/`supabaseClient`.

### Authentification

1. Definir `JWT_SECRET` dans `.env` (obligatoire : le serveur refuse de demarrer sans, 16 caracteres minimum) :

```bash
node -e "console.log('JWT_SECRET='+require('crypto').randomBytes(48).toString('hex'))" >> .env
```

2. Initialiser la base, qui hache aussi les mots de passe de demonstration :

```bash
npm run migrate
```

3. Comptes de demonstration (a remplacer avant toute mise en production) :

| Cible | Email | Mot de passe |
|---|---|---|
| Admin / back-office | `admin@livigo.sn` | `admin123` |
| Admin (manager) | `manager@livigo.sn` | `manager123` |
| Admin (support) | `support@livigo.sn` | `support123` |
| Client | `fatou.diallo@gmail.com` | `demo123` |
| Conducteur | `oumar.sall@gmail.com` | `demo123` |

Les mots de passe stockes en clair par d'anciennes installations sont convertis en hachage bcrypt automatiquement a la premiere connexion reussie.

## Installation

Prerequis :

- Node.js 20+ recommande
- npm
- Android Studio si vous ciblez Android
- EAS CLI si vous utilisez Expo build

Installation :

```bash
npm install
```

## Scripts utiles

### Backend

```bash
npm run migrate   # cree les tables et les donnees de demonstration
npm run server    # API Express sur http://localhost:3001
npm run dev:full  # API + front Vite en parallele
```

Sans serveur API demarre, le front affiche des listes vides : l'authentification et les donnees passent toutes par `/api`.

### Web

```bash
npm run dev
npm run lint
npm run build
npm run preview
```

### Android / mobile

```bash
npm run expo:user
npm run expo:driver
npm run mobile:user
npm run mobile:driver
npm run cap:sync
npm run cap:open
```

### GitHub Actions APK

Le workflow GitHub `Build Android APKs` peut generer :

- les deux variantes en une fois (`all`) ;
- seulement le client (`user`) ;
- seulement le livreur (`driver`) ;
- en `debug` ou en `release`.

Pour un APK `release` signe, ajoutez ces secrets dans GitHub :

- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

`ANDROID_KEYSTORE_BASE64` doit contenir le fichier keystore encode en base64.
Une fois les secrets ajoutes, lancez le workflow depuis l'onglet `Actions`.

#### Preparation du keystore release

Sur Windows, vous pouvez generer un keystore local avec :

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\create-android-keystore.ps1 `
  -OutputPath .\android-release.keystore `
  -Alias livigo `
  -StorePassword "votre-mot-de-passe-store" `
  -KeyPassword "votre-mot-de-passe-cle"
```

Puis encodez-le en base64 pour GitHub :

```bash
npm run keystore:encode -- android-release.keystore keystore.base64.txt
```

Ensuite, creez ces secrets GitHub :

- `ANDROID_KEYSTORE_BASE64` : contenu de `keystore.base64.txt`
- `ANDROID_KEYSTORE_PASSWORD` : mot de passe du keystore
- `ANDROID_KEY_ALIAS` : alias utilise pendant la creation
- `ANDROID_KEY_PASSWORD` : mot de passe de la cle

Une fois les secrets ajoutes, lancez le workflow avec :

- `target = all`
- `build_type = release`

Les artefacts attendus seront :

- `LiviGo-client-release`
- `LiviGo-driver-release`

### EAS

```bash
npm run eas:user
npm run eas:driver
```

### Assets

```bash
npm run icons
```

## Cibles mobiles

Le script `scripts/mobileify.js` prepare les builds Android selon la cible :

- `user` : application client
- `driver` : application conducteur

Il genere la configuration Capacitor adaptee avant le `sync`.
Le script `scripts/configure-android-signing.js` injecte la signature release
dans le projet Android genere a la volee par GitHub Actions.
Le script `scripts/encode-keystore.js` prepare la valeur base64 a coller dans
`ANDROID_KEYSTORE_BASE64`.

Pour le dev Expo/WebView, l'application utilise par defaut `http://10.0.2.2:5173`.
Si vous devez viser une autre machine ou un autre port, vous pouvez definir `APP_WEB_DEV_URL`
avant `expo start`.

Un APK ne peut pas joindre `/api` en relatif : definissez `VITE_API_BASE_URL`
(par exemple `https://api.livigo.sn/api`) avant `npm run mobile:user` / `mobile:driver`,
sinon l'application se connecte mais toutes les donnees sont vides.

## Etat actuel

Ce projet est adapte pour :

- iterer rapidement sur les ecrans ;
- demonstrer des parcours admin et mobile ;
- servir de base de refactor vers une vraie couche metier.

Ce projet n'est pas encore industrialise sur les sujets suivants :

- permissions fines par role (`restrictTo` existe mais n'est pas applique route par route) ;
- ecrans de parametrage non branches (zones, tarifs, roles, e-mails…) ;
- services et fonctionnalites encore simules ;
- tests automatises ;
- strategie mobile native avancee.

## Documentation complementaire

- Audit technique : `docs/rapport-audit-technique-livreur.md`

## Verification locale

Les verifications minimales a lancer avant livraison :

```bash
npm run lint
npm run build
```
