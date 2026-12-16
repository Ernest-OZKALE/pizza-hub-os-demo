# Politique de sécurité — Pizza Hub OS (Démonstration)

## Statut du projet

Ce dépôt est un **projet personnel de démonstration et de portfolio** (Scénario C).
- Il n'est **pas certifié NF525** et ne constitue pas une caisse fiscale agréée.
- Les paiements réels et envois d'e-mails sont **désactivés par défaut** dans `.env.example`.
- Il ne doit **pas être utilisé en production commerciale** sans audit de sécurité indépendant, durcissement complet d'infrastructure et mise en conformité légale/fiscale.

## Signaler un problème de sécurité

Si vous identifiez une vulnérabilité ou une fuite potentielle dans ce dépôt :
1. **Ne publiez aucun secret, jeton, mot de passe ou exploit actif** dans une issue publique.
2. Utilisez l'onglet **Security > Advisories** (Signalement privé de vulnérabilité) du dépôt GitHub, ou contactez directement l'auteur (Ernest) par canal privé.
3. Indiquez le fichier concerné, le type de problème et les étapes de reproduction en environnement local.

## Mesures déjà vérifiées dans cet export

La suite de tests (`npm test`, 46 tests) couvre notamment :
- isolation multi-tenant applicative (SQLite RLS) ;
- autorité des prix côté serveur ;
- CSP stricte (0 script inline et 0 gestionnaire `on*=` sur les 13 pages HTML) ;
- protection anti-SSRF (`services/url-guard.js`) ;
- verrouillage IP local et appairage d'appareils (`services/device-auth.js`) ;
- contrôle des nonces, capacités et échappements sur les fichiers PHP WordPress.
