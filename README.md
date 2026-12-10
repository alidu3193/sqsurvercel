# Synthèse Qualité — copie locale du projet déployé

Projet récupéré depuis Cloudflare le 08/12/2026. Cette copie sert à développer
et tester **sans toucher à la version en ligne**.

## Ce qui a été récupéré (et comment)

| Élément | Source | État |
|---|---|---|
| Code du Worker (`src/index.js`) | API Cloudflare, script `synthese-qualite-api`, version 12 | bundle esbuild non minifié → lisible, helpers normalisés |
| Interface (`public/index.html`) | assets du Worker en production (`https://synthese-qualite-api.alidu-codflow.workers.dev/`) | fichier unique de 470 Ko (CSS + JS inline) |
| Schéma D1 (`db/schema.sql`) | dump de `sqlite_master` de la base `synthese_qualite` | 22 objets (tables + index) |
| Configuration | bindings du Worker (ASSETS, DB, secret) | reportée dans `wrangler.jsonc` |

Ce qui **n'existe pas sur Cloudflare** et n'a donc pas pu être récupéré :

- les sources d'origine avant build (le Worker part sur Cloudflare déjà bundlé,
  sans sourcemap exploitable) ;
- les commentaires du code d'origine ;
- le secret `MASTER_RECOVERY_PIN` (les secrets ne sont jamais relisibles) ;
- les données de production (la base locale est repartie de zéro).

Un ancien projet **Pages** `synthese-qualite` existe aussi (déploiement du
07/12, version plus ancienne). Il n'est plus la version servie : le Worker
actuel sert lui-même l'interface via son binding `ASSETS`.

## Structure

```
src/index.js      Worker : routes /api/*, auth, D1, assets
public/           Assets statiques (index.html)
db/schema.sql     Schéma complet de la base D1
db/seed.dev.sql   État initial vide (local uniquement)
wrangler.jsonc    Config Worker (nom de prod, assets, D1)
.dev.vars         Secret local (PIN de test)
```

## Démarrer en local

```bash
npm install
npm run db:local   # crée la base D1 locale + l'état initial
npm run dev        # http://localhost:8787
```

Tout tourne en local (D1 local dans `.wrangler/state`, assets locaux) :
la production n'est jamais contactée.

Au premier lancement, l'application affiche l'écran de création du compte
Manager initial (la base locale est vide). Le PIN de récupération de test est
`000000` (`.dev.vars`) — il est indépendant de celui de production.

Commandes utiles :

- `npm run db:reset` : repart d'une base locale vierge.
- `npm run check` : build à blanc (`wrangler deploy --dry-run`), aucune mise en ligne.

## Rôles et migrations D1

Les nouveaux comptes sont des Managers ou des Opérateurs. Le compte Master
historique reste distinct et n'est pas créé de nouveau. Les Managers peuvent
gérer les Opérateurs, leurs droits et le journal, mais ne peuvent pas modifier
le compte Master ni gérer d'autres Managers.

La copie locale ne contient pas l'historique complet des migrations de
production. Les migrations destinées à D1 distant sont donc isolées dans
`db/migrations`; `db/schema.sql` et `db/seed.dev.sql` sont réservés au
développement local. La migration `0009_manager_accounts.sql` ajoute uniquement
la table des rôles Manager, sans supprimer ni réécrire les comptes existants.
Avant toute migration distante, vérifier que `wrangler d1 migrations list
synthese_qualite --remote` ne montre que les migrations prévues.

## Mettre en ligne (uniquement après validation)

```bash
npx wrangler deploy --keep-vars
```

⚠️ Cette commande met à jour **le Worker de production** `synthese-qualite-api`
(https://synthese-qualite-api.alidu-codflow.workers.dev). C'est le but, mais
à ne lancer qu'une fois les changements validés. `--keep-vars` conserve les
variables configurées sur Cloudflare mais absentes de `wrangler.jsonc`.

Pour partager une version de test sans toucher au trafic de production :

```bash
npx wrangler versions upload
```

Cette commande crée une nouvelle version et affiche une URL de préversion.
Attention : une préversion utilise les bindings de production, donc la **base
D1 de production**. Pour tester des écritures de données, reste sur `npm run dev`.

## Notes techniques

- Le front est un fichier HTML autonome qui appelle l'API en relatif (`/api/...`) :
  il fonctionne tel quel avec `wrangler dev` comme en production.
- Le Worker applique lui-même les en-têtes de sécurité sur les assets.
- Fonctions de sécurité présentes dans le code : sessions `__Host-` en cookie,
  PBKDF2 100 000 itérations, limitation des tentatives, journal d'audit,
  verrouillage de lignes validées, historique des transferts logistiques.
