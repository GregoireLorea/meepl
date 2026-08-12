# Meepl

Application iOS et Android pour découvrir, noter et partager des jeux de société, organiser des tables avec ses amis et suivre les résultats.

## Lancer la démo

```powershell
cd "C:\Users\grego\OneDrive\project\app GB\plateau"
npm.cmd start
```

Dans le terminal Expo, presser `a` pour ouvrir l'émulateur Android ou scanner le QR code avec Expo Go sur un téléphone. Sur Windows, le simulateur iOS n'est pas disponible localement : utiliser Expo Go sur un iPhone, ou un Mac avec Xcode pour l'émulateur.

## Stack

- Expo SDK 54 + React Native 0.81 + TypeScript
- Expo Router, à activer pour les écrans et deep links à partir de la phase 2
- Expo Vector Icons et Expo Linear Gradient pour la première interface
- Supabase (phase 2) : authentification, PostgreSQL, stockage des images et temps réel
- TanStack Query + Zustand (phase 2) : cache serveur et état local
- Expo EAS (phase 5) : builds de test et publication

> Le projet utilise volontairement Expo SDK 54 pour être compatible avec la version d'Expo Go actuellement disponible sur iPhone.

## Brancher Supabase et BoardGameGeek

1. Crée un projet sur [Supabase](https://supabase.com/dashboard), puis ouvre **Connect** et récupère l'URL du projet et la **Publishable key**.
2. Copie `.env.example` vers `.env` puis renseigne ces deux valeurs. Le fichier `.env` est ignoré par Git et ne doit jamais être partagé.
3. Dans le SQL Editor Supabase, exécute le contenu de `supabase/migrations/20260806_initial_schema.sql`, puis `supabase/migrations/20260807_bgg_hot_cache.sql`.
4. Installe la CLI Supabase puis connecte-la et lie le projet :

```powershell
npm.cmd install --global supabase
supabase login
supabase link --project-ref TON_PROJECT_REF
supabase functions deploy bgg-search
```

Avant le déploiement, enregistre **Meepl** sur [la page Applications de BGG](https://boardgamegeek.com/applications). Une fois approuvée, crée un token puis définis-le uniquement comme secret de la fonction :

```powershell
supabase secrets set BGG_APPLICATION_TOKEN=TON_TOKEN_BGG --project-ref TON_PROJECT_REF
```

Ne place jamais ce token dans `.env` ni dans l'application mobile. BGG impose une autorisation serveur pour son API XML et peut prendre une semaine ou plus pour approuver une application.

5. Redémarre Expo avec cache vidé : `npm.cmd start -- --clear`.

La recherche « Ajouter depuis BGG » apparaît en bas de l'accueil. Elle passe par l'Edge Function `bgg-search`, qui consulte d'abord le cache Supabase puis l'API XML de BoardGameGeek et enregistre les résultats. Cela évite d'exposer BGG directement depuis l'app et limite les appels répétés.

BGG peut répondre `202`, `500` ou `503` lorsqu'il met une requête en file d'attente ou limite le débit. Dans ce cas, l'app invite à réessayer. Respecter les conditions d'utilisation de BGG et conserver l'attribution de la source dans l'interface avant la sortie publique.

## Roadmap

### 0. Fondations (en cours)

- [x] Projet iOS/Android Expo TypeScript
- [x] Direction visuelle et premier écran d'accueil
- [x] Données de démonstration : jeux, amis, activité et statistiques
- [ ] Ajouter la navigation par onglets et les écrans dédiés

### 1. MVP personnel (2 à 3 semaines)

- Collection de jeux : possédé, envie, prêté, favoris
- Fiches jeu : description, durée, nombre de joueurs, catégories et notes
- Recherche et filtres
- Notation personnelle, avis et historique des parties
- Persistance locale et mode hors ligne

### 2. Social et comptes (2 à 3 semaines)

- Connexion par email et Apple/Google
- Profils, amis et demandes d'ami
- Fil d'activité et réactions
- Partage d'une fiche ou d'une partie
- Backend Supabase avec règles d'accès (RLS)

### 3. Soirées jeu et scores (2 semaines)

- Créer une partie, inviter des joueurs et choisir un jeu
- Saisie rapide du classement et des scores
- Historique par groupe, joueur et jeu
- Statistiques : victoires, taux de victoire, rivaux et durée moyenne

### 4. Catalogue fiable (2 semaines)

- Import initial depuis BoardGameGeek ou une autre source sous licence compatible
- Modération des doublons, éditions et images
- Avis publics, signalement et règles communautaires

### 5. Bêta et publication (2 semaines)

- Tests utilisateurs avec 10 à 20 joueurs
- Notifications de soirée et de commentaire
- Politique de confidentialité, suppression de compte et export des données
- Builds TestFlight / Google Play Internal Testing, puis stores

## Modèle de données cible

- `users`, `profiles`, `friendships`, `groups`, `group_members`
- `games`, `game_editions`, `collections`, `reviews`
- `sessions`, `session_players`, `scores`, `comments`, `reactions`

## Décisions à prendre avant la phase 2

1. Nom final et identité de marque.
2. Source et conditions de licence du catalogue de jeux.
3. Fonctionnement des groupes : amis uniquement ou clubs ouverts.
4. Règles de confidentialité des statistiques et des avis.
