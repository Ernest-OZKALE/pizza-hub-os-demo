# Sécurité applicative et licences — Pizza Hub OS (Démonstration)

Ce document résume les mesures de sécurité déjà implémentées et vérifiées par tests automatisés dans cet export, les limites acceptées dans le cadre d'une démonstration portfolio (Scénario C), et le cadre juridique/licences.

> **Avertissement important** : ce dépôt est un **projet personnel de démonstration**. Il n'est pas certifié NF525, ne doit pas être déployé tel quel comme caisse fiscale commerciale en production, et les paiements/e-mails réels sont désactivés par défaut.

---

## 1. Contrôles de sécurité vérifiés dans le code

### 1.1 Backend Node.js (`server.js`, `routes/`, `services/`, `db/`)
- **Isolation multi-tenant (RLS applicatif)** : `createTenantScopedStore(tenantId)` dans `db/sqlite-store.js` impose le filtrage par `tenant_id` (prouvé par `tests/security-hardening-v12.test.js`).
- **Authentification & séparation des rôles** :
  - Super-Admin authentifié par cookie `HttpOnly` (`/admin/auth/login`, `/admin/auth/logout`), sans exposer le secret côté client (`SEC-037`).
  - Rôles opérateurs séparés (`manager`, `pos`, `kds`, `driver`, `kiosk`, `tv`, `pickup`). Les routes privilégiées (configuration, fiscalité, finances, annulations) refusent le rôle `kds` (`SEC-040`).
  - Sessions de démonstration strictement limitées au rôle `pos` (jamais `manager`), et refusées sur un tenant de production (`SEC-038`).
  - Révocation instantanée des jetons et appareils (`SEC-039`, `tests/zero-trust-security.test.js`).
- **Protection locale des écrans internes** : verrouillage par adresse IP autorisée et appairage obligatoire d'appareil avant `express.static()` pour `kiosk`, `pos`, `kds`, `tv` et `pickup` (`services/device-auth.js`).
- **Autorité des prix côté serveur** : recalcul serveur du catalogue et des options/suppléments ; rejet des prix modifiés côté client (`SEC-041`, `SEC-042`).
- **Protection anti-double paiement & anti-XSS** : déduplication par `Idempotency-Key` et filtrage des payloads `<script>` sur les formulaires (`routes/saas-billing-routes.js`, `tests/security-hardening-v12.test.js`).
- **Anti-SSRF & CSP stricte** : `services/url-guard.js` bloque `javascript:`, `data:`, identifiants dans les URL, métadonnées cloud (`169.254.169.254`), loopback et IPv6 ULA ; 0 script inline et 0 gestionnaire `on*=` sur les 13 pages HTML (`tests/security-exploits/tour4-csp-and-prod-env.test.js`).
- **Mode démo sûr** : dans `.env.example`, `DEMO_MODE=true`, `STRIPE_ENABLED=false` et `SMTP_ENABLED=false` afin qu'aucun paiement réel ni e-mail externe ne puisse être déclenché.

### 1.2 Extension & Thème WordPress (`plugins/pizza-hub-manager`, `themes/pizza-hub-storefront`)
Audit statique sur les 41 fichiers PHP de l'extension :
- **63** vérifications de nonces (`check_ajax_referer` / `wp_verify_nonce`) ;
- **81** vérifications de capacités (`current_user_can`) ;
- **998** appels d'assainissement/échappement (`sanitize_text_field`, `esc_html`, `esc_attr`, `esc_url`) ;
- **3** requêtes SQL préparées (`$wpdb->prepare`) ;
- tarification serveur des options et authentification des routes rapides (`SEC-042`, `SEC-045`).

### 1.3 Suite de tests de sécurité exécutée dans l'export
Commande : `npm test` — **46/46 tests passants** (dont les suites `tests/security-exploits/*.test.js`, `tests/security-hardening-v12.test.js` et `tests/zero-trust-security.test.js`).

---

## 2. Limites connues et risques acceptés (périmètre démonstration)

Les points suivants sont volontairement exclus du périmètre Scénario C et devront être traités si le projet était un jour industrialisé :
1. **Non certifié NF525** : bien que le journal des clôtures utilise un chaînage SHA-256 et un export au format FEC 18 colonnes, aucune certification officielle ni attestation fiscale commerciale n'a été passée.
2. **Paiements non configurés en production** : Stripe et les passerelles TPE fonctionnent uniquement en simulation / mode test ou restent désactivés.
3. **Hébergement & haute disponibilité** : la base SQLite WAL convient à une démonstration locale ou mono-instance, pas à un déploiement multi-régions haute disponibilité sans réplication dédiée.
4. **Démonstration publique** : si Ernest choisit de laisser une démo en ligne, prévoir une réinitialisation périodique de la base SQLite de démo et un rate-limiting en amont (reverse proxy).

---

## 3. Licences et propriété intellectuelle

| Composant | Licence / Provenance | Remarque |
|---|---|---|
| Code projet (Node.js, HTML/JS/CSS, PHP WordPress) | **GNU GPL v2 ou ultérieure** (`GPL-2.0-or-later`) | Cohérent avec l'écosystème WordPress (extension + thème). Voir [LICENSE](../LICENSE). |
| Captures d'écran réelles (`docs/screenshots/*.png`) | **Captures directes du projet** (servies aussi via `/demo-screens`) | Générées localement depuis l'application en mode démo Slice Up. Remplacent toutes les anciennes images générées de `public/assets/landing/` (supprimées). |
| Aperçus de thèmes (`plugins/.../previews/`, `themes/.../previews/`) | **Aperçus d'interfaces du projet** | Utilisés par le sélecteur de thèmes WordPress. |
| Visuels 3D & miniatures catalogue (`studio-3d/*.png`, `demo-images/*.jpg`) | **Visuels de prototype (sans certificat de licence banque d'images)** | Conservés uniquement pour ne pas casser les modules démontrés (Storefront 3D et catalogue démo Slice Up). Non revendiqués comme libres de droits tiers. |
| Polices (`Plus Jakarta Sans`, `Barlow Condensed`, `JetBrains Mono`) | **SIL Open Font License 1.1** | Libres d'utilisation commerciale et open source. |
| Dépendances npm (`express`, `socket.io`, `axios`, `dotenv`, `nodemailer`, `stripe`, `web-push`, `tailwindcss`) | **MIT / Apache-2.0 / BSD** | Installées via `npm install`, non vendues dans le dépôt. |

### Homonymes (aucune affiliation)
- **Pizza Hub** : le nom existe déjà pour un thème WordPress tiers ainsi qu'une marque déposée au Royaume-Uni dans la restauration. Ce dépôt est un projet personnel de démonstration sans aucun lien commercial avec ces entités.
- **NodeCore** : nom déjà utilisé par un projet open source actif (dRPC). Aucun lien avec ce projet.
