# Pizza Hub OS

Un logiciel de restauration que j'ai développé pour relier la prise de commande, la caisse, la cuisine et les écrans muraux sur une seule carte.

> Projet personnel et portfolio : toutes les données affichées sont fictives (catalogue *Slice Up* en euros), les paiements et e-mails sont désactivés en démo, et le logiciel n'est pas certifié NF525.

![Borne de commande tactile Pizza Hub OS avec le catalogue fictif Slice Up](docs/screenshots/01-borne-commande.png)
*La borne en salle : le client choisit sur place ou à emporter, filtre par régime alimentaire et compose sa commande.*

## Pourquoi je l'ai construit

Quand un restaurateur indépendant s'équipe, il finit souvent avec une tablette pour les commandes en ligne, une caisse séparée, des tickets papier en cuisine et des écrans menus figés. À chaque changement de prix ou rupture d'ingrédient, il faut tout ressaisir à plusieurs endroits.

J'ai voulu voir jusqu'où je pouvais aller en construisant moi-même l'ensemble de la chaîne : une seule carte gérée depuis WordPress/WooCommerce, et des écrans web qui se mettent à jour en direct dès qu'une commande tombe ou passe au four.

## Le parcours d'une commande

Une commande passe d'un écran à l'autre sans ressaisie, via un serveur Node.js et Socket.IO.

![Parcours complet d'une commande de la borne tactile au tableau de retrait en 45 secondes](docs/demo/pizza-hub-os-parcours.gif)
*Le parcours complet, de la borne au retrait et aux écrans menus 4K, en 45 secondes (données fictives Slice Up).*

https://github.com/user-attachments/assets/03d5a92a-8bf9-4d19-a47a-9623e08761fb

### 1. Prise de commande et encaissement en caisse POS

Les commandes de la borne ou du site arrivent au comptoir. En caisse, on peut aussi saisir directement une commande avec les tailles, bases, suppléments et remarques cuisine, tout en ventilant automatiquement les taux de TVA (5,5 %, 10 % et 20 %).

![Caisse POS Pizza Hub OS avec la modale d'options Pizza Margherita et le ticket en cours](docs/screenshots/02-caisse-pos.png)
*La caisse comptoir : sélection des options produit, remarques rapides pour le pizzaiolo et calcul du ticket en direct.*

### 2. Suivi en cuisine (KDS 3 colonnes)

Dès que la commande est validée, le bon apparaît en cuisine dans trois colonnes : **Garniture**, **Four** et **Comptoir**. Chaque ticket embarque son minuteur et ses remarques.

![Écran cuisine KDS trois colonnes avec commandes en cuisson et prêtes au comptoir](docs/screenshots/03-cuisine-kds.png)
*L'écran cuisine : on fait avancer les tickets d'un clic au fil de la préparation, sans papier qui se perd au coup de feu.*

### 3. Appel client et écran de retrait

Quand un bon passe en prêt au comptoir, l'écran de retrait en salle se met à jour en direct avec le numéro de commande et le numéro de bipeur.

![Écran de retrait client affichant les commandes en préparation et prêtes au comptoir avec numéros de bipeur](docs/screenshots/05-suivi-retrait.png)
*Le tableau de retrait en salle : les numéros en préparation à gauche, les commandes prêtes et leur bipeur à droite.*

## Les autres écrans du projet

### Studio d'écrans menus 4K

J'ai ajouté un éditeur pour composer des murs de deux ou trois écrans TV (portrait 9:16 ou paysage 16:9) à partir de plusieurs styles prédéfinis, avec sauvegarde locale automatique.

![Studio Écrans Menus 4K affichant plusieurs écrans portrait en cours d'édition](docs/screenshots/04-studio-menus-4k.png)
*Le studio menus 4K : choix du pack d'écrans, édition des titres et aperçu immédiat avant diffusion plein écran.*

### Page de présentation (desktop et mobile)

Le dépôt inclut aussi une page de présentation locale qui explique le projet, affiche les captures réelles et propose un simulateur pédagogique de coûts commande directe.

| Version desktop | Version mobile |
|---|---|
| ![Page de présentation desktop](docs/screenshots/06-landing-demo-desktop.png) | ![Page de présentation mobile](docs/screenshots/07-landing-demo-mobile.png) |

## Comment c'est fait

- **Backend temps réel** : Node.js, Express 5 et Socket.IO (`server.js`, 17 modules dans `routes/`, 14 services métier dans `services/`).
- **Base de données** : SQLite en mode WAL (`db/sqlite-store.js`) pour pouvoir lancer la démo en une commande sans installer de serveur externe, avec cloisonnement par `tenant_id`.
- **Site et administration WordPress** : un thème de boutique (`themes/pizza-hub-storefront`) et une extension PHP (`plugins/pizza-hub-manager`) qui gère la synchro catalogue, l'appairage des écrans et le verrouillage par IP locale.
- **Impression thermique** : un petit pont Node.js local (`print-bridge/bridge.js`) pour imprimer des tickets 80 mm en ESC/POS.
- **Sécurité et tests** : 46 tests automatisés (`node:test`) qui vérifient le recalcul des prix côté serveur, la TVA, le mode hors-ligne POS (`client_uuid`), le chaînage SHA-256 des clôtures, l'anti-SSRF, l'isolation entre comptes et l'absence de scripts inline (CSP stricte).

Le schéma complet et les choix techniques sont détaillés dans [docs/architecture.md](docs/architecture.md) et [docs/decisions-et-limites.md](docs/decisions-et-limites.md).

## Limites actuelles

Je préfère être clair sur ce que ce projet est — et n'est pas :
- **Projet personnel / portfolio** : 0 client réel, aucune exploitation commerciale.
- **Données fictives** : toutes les commandes et le catalogue *Slice Up* sont factices.
- **Paiements et e-mails coupés** : Stripe et SMTP sont désactivés par défaut dans `.env.example`.
- **Pas de certification NF525** : le journal chaîné SHA-256 et l'export FEC 18 colonnes montrent comment structurer ce type de logique, mais ne remplacent pas une certification fiscale officielle.

## Lancer la démo en local

Prérequis : **Node.js 20+**. PHP 8.2+ et WordPress sont optionnels (uniquement si vous voulez tester l'extension et le thème dans un WordPress local).

```bash
npm install
cp .env.example .env
npm test
npm start
```

Une fois le serveur lancé, ouvrez `http://localhost:3000/` (accueil), `/kiosk.html` (borne), `/pos.html` (caisse), `/kitchen.kds2.html` (cuisine), `/tv-studio` (menus 4K) ou `/pickup.html` (retrait). Le parcours détaillé en 12 étapes est dans [docs/demo-bout-en-bout.md](docs/demo-bout-en-bout.md).

## Documentation, licence et auteur

- [docs/demo-bout-en-bout.md](docs/demo-bout-en-bout.md) : parcours de test complet en local
- [docs/architecture.md](docs/architecture.md) : architecture et flux temps réel
- [docs/decisions-et-limites.md](docs/decisions-et-limites.md) : choix techniques et limites
- [docs/securite-et-licences.md](docs/securite-et-licences.md) : sécurité, inventaire des assets et licences
- [SECURITY.md](SECURITY.md) et [CHANGELOG.md](CHANGELOG.md)

Distribué sous licence **GNU GPL v2 ou ultérieure** ([LICENSE](LICENSE)).  
Réalisé par **Ernest OZKALE**.
