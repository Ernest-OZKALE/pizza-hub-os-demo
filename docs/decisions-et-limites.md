# Décisions techniques, arbitrages et limites connues

Ce document explique les choix structurants pris pendant le développement de Pizza Hub OS ainsi que l'écart honnête entre cette démonstration portfolio et un logiciel SaaS commercial prêt pour la production.

---

## 1. Arbitrages techniques principaux

### Pourquoi WordPress / WooCommerce + un serveur Node.js ?
- **WordPress/WooCommerce** offre au restaurateur un site vitrine et une gestion de catalogue familiers, personnalisables par thème et hébergeables sur son propre nom de domaine.
- **Node.js + Socket.IO** gère ce que WordPress ne fait pas nativement : les flux temps réel à faible latence entre la borne, la caisse POS, la cuisine KDS, l'écran de retrait et le pont d'impression local.

### Pourquoi SQLite WAL plutôt que PostgreSQL dans ce prototype ?
- Démarrage en une commande (`npm start`), zéro serveur de base externe à administrer en local, performances élevées en lecture/écriture concurrente grâce au mode WAL, et sauvegarde locale chiffrée AES-256-GCM facile à tester.
- **Arbitrage assumé** : SQLite convient parfaitement à une démonstration mono-instance ou un déploiement léger ; une exploitation SaaS multi-régions nécessiterait une base relationnelle managée (PostgreSQL avec vrai RLS natif).

### Pourquoi un mode hors-ligne POS par `client_uuid` ?
- En restauration, une coupure Box Internet pendant le coup de feu ne doit pas bloquer la caisse. Les commandes créées hors-ligne portent un identifiant idempotent (`client_uuid`) évitant les doublons lors de la resynchronisation.

### Pourquoi un verrouillage IP local + appairage d'appareil ?
- Les écrans de salle (TV, borne, retrait) ou de cuisine (KDS) reposent sur des URL dédiées. Si un lien fuitait à l'extérieur du restaurant, un tiers pourrait l'ouvrir. Le verrouillage par IP publique du restaurant + jeton d'appairage révocable depuis WordPress réduit ce risque.

---

## 2. Limites connues et ce qu'exigerait une vraie production

1. **Certification fiscale NF525 / conformité légale**
   - **État actuel** : implémentation technique d'un journal chaîné SHA-256, de triggers d'immutabilité SQLite et d'un export au format FEC 18 colonnes.
   - **Exigence production** : audit légal complet, certification par un organisme accrédité (ex. Infocert / LNE) ou attestation éditeur juridiquement opposable, processus d'archivage fiscal pérenne.
2. **Paiements réels (Stripe & TPE bancaires)**
   - **État actuel** : désactivés par défaut en démonstration (`STRIPE_ENABLED=false`) ; flux simulés ou testés unitairement.
   - **Exigence production** : KYC commerçant, webhooks signés en production, rapprochement bancaire, gestion des litiges/remboursements et intégration matérielle TPE certifiée (Concert/Ingenico/SumUp/Stripe Terminal).
3. **Matériel & support terrain**
   - **État actuel** : pont d'impression ESC/POS local et écrans web responsives.
   - **Exigence production** : logistique bornes/imprimantes/TPE, astreinte soir & week-end pendant les services, remplacement matériel J+1.
4. **Identité de marque**
   - **État actuel** : noms historiques *Pizza Hub* et *NodeCore* conservés uniquement à titre de trace du prototype.
   - **Exigence production** : renommage complet après recherche d'antériorité INPI/EUIPO en raison des homonymes existants.
5. **Acquisition & viabilité économique**
   - L'étude de marché a confirmé que la quasi-totalité des briques existe déjà chez des acteurs spécialisés et certifiés. Le projet est donc figé comme preuve technique et produit de qualité, sans recherche de clients.
