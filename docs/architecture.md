# Architecture technique — Pizza Hub OS

Ce document détaille l'organisation du code, les flux temps réel et les frontières de responsabilité dans cet export de démonstration.

---

## 1. Vue d'ensemble des composants

1. **Serveur applicatif Node.js (`server.js`, `routes/*.js`, `services/*.js`)**
   - Framework HTTP : Express 5 + Socket.IO 4.
   - Base de données : SQLite en mode WAL (`db/sqlite-store.js`) avec wrapper d'isolation par `tenant_id` (`createTenantScopedStore`).
   - Découpage modulaire :
     - `routes/` : 17 modules de routes HTTP (commandes, démo, SaaS/devis, revendeurs, auth appareils, cockpit, inventaire, TPE, livraison/HubRise, bipeurs, checklists).
     - `services/` : 14 modules métier purs (clôture fiscale chaînée SHA-256 & FEC, auth appareils & verrou IP, url-guard anti-SSRF, gestion des stocks/BOM, bipeurs, passerelle TPE, sauvegardes chiffrées AES-256-GCM, watchdog santé).
2. **Interfaces web statiques (`public/*.html`, `public/assets/js/*.js`)**
   - Zéro script inline et zéro gestionnaire `on*=` (CSP stricte vérifiée par test automatisé).
   - CSS compilé localement via Tailwind CSS (`src/tailwind-input.css` -> `public/assets/css/tailwind.min.css`), sans CDN Tailwind.
3. **Extension & Thème WordPress (`plugins/pizza-hub-manager/`, `themes/pizza-hub-storefront/`)**
   - Extension PHP 8.2+ : tableau de bord, synchronisation catalogue WooCommerce, appairage 1-clic des écrans (`pos`, `kds`, `kiosk`, `tv`, `pickup`, `driver`), activation du verrouillage IP local.
   - Thème Storefront : boutique de commande directe marque blanche avec ambiances prédéfinies.
4. **Pont d'impression local (`print-bridge/bridge.js`)**
   - Petit service Node.js local permettant d'envoyer des tickets thermiques ESC/POS 80 mm (avec QR code et numéro de bipeur) vers une imprimante locale, protégé par liste blanche d'origines CORS et blocage SSRF.

---

## 2. Cycle de vie d'une commande

```mermaid
sequenceDiagram
  participant Client as Client (Web / Borne)
  participant API as Node.js API
  participant POS as Caisse POS
  participant KDS as Cuisine KDS
  participant Pickup as Écran Retrait / Bipeur

  Client->>API: POST /api/orders (prix recalculés côté serveur)
  API-->>POS: Socket.IO order:created (AWAITING_PAYMENT si paiement comptoir)
  POS->>API: Validation encaissement (simulé en démo)
  API-->>KDS: Socket.IO order:stage (1. Garniture)
  KDS->>API: Passage au four puis Prêt
  API-->>Pickup: Mise à jour file retrait + sonnerie bipeur
```

---

## 3. Sécurité des accès écrans

Avant de servir `kiosk.html`, `pos.html`, `kitchen.kds2.html`, `tv-menu.html` ou `pickup.html` via `express.static()`, `server.js` exécute `enforceLocalScreenProtection(role)` :
- si le verrouillage IP local est actif pour le tenant, toute requête extérieure est bloquée ;
- si l'appairage d'écran est requis, un jeton d'appareil valide et non révoqué (émis depuis WordPress) est obligatoire.
