# Audit complet avant publication GitHub — Pizza Hub OS (Scénario C)

Date de l'audit : 16 décembre 2026  
Auteur du projet : Ernest  
Objectif : figer Pizza Hub OS en démonstration GitHub/portfolio propre, sûre, honnête et vérifiée, sans modifier le dossier original ni publier/déployer quoi que ce soit.

---

## 1. Cartographie du dossier original (`pizza-hub-os`)

Le dossier local original contient **24 257 fichiers** pour environ **13,3 Go**. L'audit par dossier de premier niveau montre que 99,7 % de ce volume provient de sauvegardes locales et d'outillage IA, tandis que le cœur réel du projet pèse environ **39 Mo**.

| Dossier / Élément | Fichiers | Taille approx. | Nature | Décision export GitHub |
|---|---:|---:|---|---|
| `backups/` | 322 | 12 726,00 Mo | Archives locales `.tar.gz`, `.zip`, `.enc` | **EXCLU** (conservé intact dans l'original) |
| `_skills-ref/` | 21 480 | 670,15 Mo | Référentiels tiers d'outillage IA | **EXCLU** |
| `.agent/` | 2 245 | 54,91 Mo | Skills et règles locales d'agent IA | **EXCLU** |
| `.git/` | 0 | 0,00 Mo | Dossier stub vide/illisible (`fatal: error reading '.git'`) | **EXCLU** (nouvel historique propre dans l'export) |
| `dist/` | 0 | 0,00 Mo | Builds régénérables | **EXCLU** |
| `prompts/` | 3 | 0,05 Mo | Prompts internes (contiennent IP LAN & user SSH) | **EXCLU** |
| `public/` | 105 | 17,18 Mo | Écrans HTML (landing, POS, KDS, borne, TV, suivi, admin), JS, CSS, visuels | **GARDÉ** (nettoyé) |
| `themes/` | 99 | 12,39 Mo | Thème WordPress `pizza-hub-storefront` | **GARDÉ** (sans archives) |
| `plugins/` | 89 | 8,77 Mo | Extension WordPress `pizza-hub-manager` | **GARDÉ** (sans archives) |
| `scripts/` | 30 | 0,24 Mo | Utilitaires + anciens scripts SSH/backup | **FILTRÉ** (`generate-repo-map.js` uniquement ; scripts SSH/LAN exclus) |
| `routes/` | 17 | 0,23 Mo | Handlers HTTP Express modulaires | **GARDÉ** |
| `services/` | 14 | 0,17 Mo | Logique métier (TVA, clôture Z SHA-256, stocks, bipeurs, auth appareils, etc.) | **GARDÉ** |
| `docs/` | 14 | 0,17 Mo | Anciens brouillons, notes Obsidian, archives | **REMPLACÉ** par documentation portfolio propre |
| `tests/` | 21 | 0,09 Mo | Suite de 46 tests unitaires et exploits sécurité (`node:test`) | **GARDÉ** (fixtures vérifiées) |
| `db/` | 2 | 0,03 Mo | Schéma SQLite WAL (`sqlite-store.js`) et script de migration | **GARDÉ** (aucune base `.db` incluse) |
| `print-bridge/` | 6 | 0,02 Mo | Pont d'impression local ESC/POS | **GARDÉ** |
| `src/` | 1 | < 0,01 Mo | Source CSS Tailwind (`tailwind-input.css`) | **GARDÉ** |
| `.github/` | 1 | < 0,01 Mo | Workflow CI (`ci.yml`, qualité & sécurité, sans déploiement ni secret) | **GARDÉ** |
| Racine (`server.js`, `package.json`, etc.) | 6 | 0,20 Mo | Point d'entrée Node.js, config Tailwind, icône | **GARDÉ** (scripts de déploiement `deploy-to-remote.ps1` et `build-release.ps1` exclus) |

**Résultat de l'export propre (`pizza-hub-os-github-demo/`)** : **~39 Mo** (~365 fichiers), soit une réduction de **99,7 %** par rapport au dossier de travail original.

---

## 2. État Git réel (éclaircissement du point ambigu)

Le premier script d'inventaire signalait l'absence de dépôt Git alors que `.git` apparaissait dans les dossiers racine. L'inspection directe (`git status`, `git branch -a`, `git rev-list --all --count`) confirme que `.git` est un **dossier vide/corrompu** (`0` fichier, erreur `fatal: error reading '.git'`).

**Action retenue** : ne pas copier ce dossier `.git`. Initialiser un dépôt Git neuf et propre directement dans `pizza-hub-os-github-demo/`, avec `.gitignore` en place avant le premier commit, sans aucun push distant.

---

## 3. Audit des secrets, chemins locaux et données personnelles

### 3.1 Secrets
- **Aucun fichier `.env` réel ni `wp-config.php`** présent dans le dossier racine ou dans le cœur du projet.
- **Aucun vrai secret trouvé dans le code applicatif** (`server.js`, `routes/`, `services/`, `plugins/`, `themes/`, `public/`, `db/`, `print-bridge/`).
- Les **8 détections** signalées par l'inventaire dans `tests/` ont toutes été inspectées manuellement : il s'agit exclusivement de **fixtures fictives de tests unitaires** (`hr-secret-key-99`, `PasswordA1234`, `super-secret-tpe-key`, `test-secret-32`, `https://user:pass@pizzahub.nodecore.dev`).
- Les autres détections du premier scan provenaient uniquement de `_skills-ref/` et `.agent/`, tous deux exclus de l'export.

### 3.2 Chemins locaux, adresses IP et domaines internes
- **Chemins Windows absolus locaux** : aucun dans le code applicatif copié.
- **Identifiant SSH et IP LAN privée** : présents uniquement dans les scripts de déploiement/sauvegarde locaux et les prompts internes — **tous exclus de l'export**.
- **Domaine `nodecore.dev`** : présent comme URL d'exemple ou origine CORS historique dans certains fichiers. Les références commerciales et e-mails `contact@nodecore.dev` sont remplacés dans la landing et la documentation de l'export par des valeurs fictives explicites (`example.invalid`) afin d'éviter toute confusion avec le projet open source homonyme NodeCore (dRPC).

### 3.3 Données personnelles
- Les 33 adresses e-mail détectées dans le cœur du projet sont toutes des adresses fictives de démonstration ou de test (`marc@roma.fr`, `alice@private.test`, `contact@pizzeria.fr`, etc.).
- **Aucune demande client réelle, aucun téléphone réel, aucune adresse réelle** n'est présent dans l'export.

---

## 4. Affirmations commerciales relevées avant nettoyage

Dans la landing et les documents d'origine figuraient plusieurs éléments incompatibles avec le Scénario C (démonstration honnête) :
1. Un témoignage anonyme (« Retour terrain : pizzeria et restauration rapide indépendante, France ») — **retiré**.
2. Des formulaires commerciaux actifs (« Activer mon abonnement », « Essai 14 jours gratuit », « Programme Revendeurs ») — **remplacés par une présentation honnête de démonstration sans offre commerciale**.
3. Un calculateur d'économies sans taux de migration prudent ni frais de paiement — **rendu transparent et pédagogique avec hypothèses explicites, sans aucune économie garantie**.
4. Des mentions pouvant laisser penser à une conformité fiscale prête pour la production — **remplacées par la mention explicite : projet de démonstration, 0 client, paiements non configurés en production, non certifié NF525**.

---

## 5. Risques bloquants avant publication

| Risque | État dans l'export | Action requise avant passage public |
|---|---|---|
| Fuites de sauvegardes (12,7 Go) | **Résolu** (`backups/` exclu + `.gitignore`) | Aucune |
| Code tiers d'outillage IA (`_skills-ref/`, `.agent/`) | **Résolu** (exclu + `.gitignore`) | Aucune |
| Scripts contenant IP LAN / user SSH | **Résolu** (exclus de l'export) | Aucune |
| Confusion de marque (Pizza Hub / NodeCore) | **Résolu** (avertissement explicite dans README & LICENSE) | Choisir le nom final du dépôt GitHub |
| Déploiement involontaire / push | **Bloqué par garde-fou** (aucun remote configuré) | Publication manuelle par Ernest en privé d'abord |
