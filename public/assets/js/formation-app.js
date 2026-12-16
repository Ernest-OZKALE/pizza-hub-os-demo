(function () {
  const STORAGE_KEY = 'ph_training_progress_v1';

  const MODULES = [
    {
      id: 'pos',
      title: 'Caisse POS de A à Z',
      short: 'Caisse POS',
      desc: 'Maîtriser l\'ouverture de caisse, la prise de commande rapide, les encaissements mixtes, les avoirs clients et la clôture Z.',
      launchUrl: '/pos.html',
      launchLabel: 'Ouvrir la Caisse POS',
      memo: [
        'Toujours saisir le fond de caisse le matin dans Caisse & Clôture avant le premier encaissement espèces.',
        'Les commandes prises sur la Borne en mode Comptoir apparaissent dans le bouton orange « À encaisser (Borne) ».',
        'Une annulation après encaissement exige toujours un motif (règle fiscale NF525).',
        'En cas d\'oubli ou geste commercial, utiliser le bouton vert « Avoir » pour générer un code AVOIR-XXXX à usage unique.',
        'En fin de soirée, vérifier que la cuisine est vide puis lancer la Clôture Z et télécharger l\'export CSV.'
      ],
      lessons: [
        {
          id: 'pos-1',
          title: 'Ouverture de poste, code PIN équipier et fond de caisse',
          summary: 'Avant d\'encaisser le premier client, chaque équipier s\'identifie et le fond de caisse espèces est enregistré.',
          steps: [
            'Ouvrez la Caisse POS et saisissez votre code PIN équipier (bouton PIN en haut à droite pour changer d\'opérateur).',
            'Ouvrez l\'onglet « Caisse & Clôture » et vérifiez le montant du fond de caisse présent dans le tiroir (ex. 150,00 €).',
            'Vérifiez le voyant « 80mm » en haut à droite : il indique si le pont d\'impression thermique local est connecté.'
          ],
          tip: 'Réflexe ouverture : cochez « Auto 80mm » si vous souhaitez que chaque ticket client et bon cuisine sorte automatiquement dès l\'encaissement.'
        },
        {
          id: 'pos-2',
          title: 'Prendre une commande au comptoir (Sur place, À emporter, Livraison)',
          summary: 'Saisir un panier en quelques touches avec tailles, suppléments, menus et note cuisine.',
          steps: [
            'Choisissez le type de commande (À emporter, Sur place ou Livraison) et saisissez le prénom du client ou le numéro de table.',
            'Touchez un produit pour l\'ajouter directement, ou touchez « Opts » pour choisir taille, pâte, cuisson, boisson ou retrait d\'ingrédient.',
            'Pour mettre un client en attente pendant qu\'il réfléchit, cliquez sur « Attente » : le ticket est sauvegardé et vous pouvez encaisser le client suivant.'
          ],
          tip: 'Si un ingrédient est épuisé pendant le service, cliquez sur « Ruptures de stock » en haut : le plat disparaît immédiatement de la borne et du site web.'
        },
        {
          id: 'pos-3',
          title: 'Encaisser une commande Borne (« À encaisser ») et gérer les Tables',
          summary: 'Valider les commandes clients créées sur la borne tactile ou par QR Code à table.',
          steps: [
            'Lorsqu\'un client commande à la borne et choisit « Payer au comptoir », le compteur orange « À encaisser (Borne) » s\'incrémente.',
            'Cliquez dessus, retrouvez le numéro du client et encaissez en espèces, CB ou Ticket Restaurant : la commande part immédiatement en cuisine KDS.',
            'Dans l\'onglet « Tables », vous pouvez ajouter des articles à une table ouverte, transférer une table, imprimer une proforma ou partager l\'addition.'
          ],
          tip: 'Une commande Borne en attente de paiement ne part jamais en cuisine tant qu\'elle n\'a pas été encaissée en caisse (évite le gaspillage).'
        },
        {
          id: 'pos-4',
          title: 'Encaissement mixte : Espèces, CB / TPE et Tickets Restaurant',
          summary: 'Encaisser un client avec plusieurs moyens de paiement sur un même ticket.',
          steps: [
            'Cliquez sur le bouton d\'encaissement pour ouvrir le clavier de règlement.',
            'Sélectionnez le premier moyen (ex. Ticket Restaurant 10,00 €), validez : la caisse calcule automatiquement le reste à payer.',
            'Encaissez le solde en CB (envoi automatique vers le TPE si configuré) ou en espèces (la caisse affiche le rendu monnaie exact).'
          ],
          tip: 'Pour un groupe d\'amis, utilisez l\'onglet « Partager » dans la fenêtre d\'encaissement pour diviser en parts égales ou par article.'
        },
        {
          id: 'pos-5',
          title: 'Geste commercial (Code Avoir unique) et Annulation tracée NF525',
          summary: 'Régler un incident client proprement tout en restant conforme aux obligations comptables.',
          steps: [
            'Pour un oubli ou un retard, cliquez sur « Avoir » en haut de la caisse, choisissez le montant (5 €, 10 €, libre) et le motif.',
            'Cliquez sur « Générer le code avoir » : un code unique AVOIR-XXXX valable 30 jours est créé. Vous pouvez le copier ou l\'imprimer sur le ticket 80mm.',
            'Pour annuler une commande erronée, ouvrez « Historique », sélectionnez la commande, cliquez sur « Annuler » et indiquez obligatoirement le motif.'
          ],
          tip: 'Les annulations sont enregistrées dans le journal fiscal chaîné SHA-256 : ne supprimez jamais un ticket en espèces sans motif.'
        },
        {
          id: 'pos-6',
          title: 'Bilan X, Clôture Z du soir et Mode hors-ligne secours',
          summary: 'Clôturer la journée proprement et continuer à encaisser même sans internet.',
          steps: [
            'En milieu de journée, cliquez sur « Imprimer Ticket X » dans Caisse & Clôture pour consulter le chiffre d\'affaires sans clôturer.',
            'Le soir, vérifiez vos encaissements multi-TVA (5,5 %, 10 %, 20 %), lancez la Clôture Z et téléchargez l\'export CSV ou FEC pour votre comptable.',
            'Si la connexion internet coupe, un bandeau jaune « Mode hors-ligne actif » s\'affiche : continuez à encaisser, puis cliquez sur « Synchroniser » au retour du réseau.'
          ],
          tip: 'Vous pouvez aussi utiliser la Clôture Guidée dans WordPress > Clôture de caisse pour compter vos billets et pièces en 2 minutes.'
        }
      ],
      quiz: [
        {
          q: 'Un client a commandé à la borne en choisissant « Payer au comptoir ». Où retrouvez-vous sa commande ?',
          options: [
            'Dans le bouton orange « À encaisser (Borne) » en haut de la caisse',
            'Directement dans la colonne Prêt de la cuisine',
            'Dans les réglages WordPress'
          ],
          answer: 0
        },
        {
          q: 'Un livreur a oublié une boisson. Quelle est l\'action recommandée pour dédommager le client sans tout annuler ?',
          options: [
            'Effacer la commande de l\'historique',
            'Cliquer sur « Avoir » en caisse pour générer un code AVOIR-XXXX unique et tracé',
            'Redémarrer la borne tactile'
          ],
          answer: 1
        },
        {
          q: 'Quelle est la différence entre un Ticket X et une Clôture Z ?',
          options: [
            'Le Ticket X est un bilan intermédiaire sans remise à zéro ; la Clôture Z fige la journée fiscale',
            'Le Ticket X sert uniquement aux cartes bancaires',
            'Il n\'y a aucune différence'
          ],
          answer: 0
        }
      ]
    },
    {
      id: 'kds',
      title: 'Cuisine KDS 2.0 (Équipe Four & Préparation)',
      short: 'Cuisine KDS',
      desc: 'Piloter les bons en cuisine en temps réel sans papier, séparer le chaud du froid et appeler les clients.',
      launchUrl: '/kitchen.kds2.html',
      launchLabel: 'Ouvrir la Cuisine KDS',
      memo: [
        'Colonne 1 : À préparer (garniture) — Colonne 2 : Au four — Colonne 3 : Prêt au comptoir.',
        'Un tap sur une ligne barre l\'article préparé pour éviter les oublis sur les grosses commandes.',
        'Utilisez le sélecteur de poste en haut pour n\'afficher que le Four ou que les Boissons/Desserts.',
        'Le bouton « Rappel » permet de réafficher le dernier bon validé par erreur.'
      ],
      lessons: [
        {
          id: 'kds-1',
          title: 'Comprendre les 3 colonnes de production',
          summary: 'Chaque commande avance en 1 touche de la réception jusqu\'à la remise client.',
          steps: [
            'Les nouvelles commandes payées (site web, borne, caisse POS ou table QR) arrivent dans la colonne 1 avec un signal sonore.',
            'Touchez le bouton d\'avancement pour passer le bon « Au four » (colonne 2), puis « Prêt » (colonne 3).',
            'Dès qu\'un bon passe en « Prêt », l\'écran Retrait en salle et le suivi téléphone du client se mettent à jour automatiquement.'
          ],
          tip: 'Cochez chaque ligne individuellement en touchant le plat sur la carte pour ne jamais oublier une boisson ou une sauce.'
        },
        {
          id: 'kds-2',
          title: 'Filtrer par poste (Four vs Boissons & Desserts)',
          summary: 'Si vous avez deux écrans en cuisine, chacun peut n\'afficher que ce qui le concerne.',
          steps: [
            'En haut de l\'écran KDS, choisissez le filtre de poste (Tous, Chaud / Four ou Froid / Boissons).',
            'Les articles marqués sans cuisson (boissons, tiramisus, glaces) s\'orientent automatiquement sur le poste froid.'
          ],
          tip: 'Activez le mode plein écran et vérifiez que le son est activé sur la tablette cuisine avant le coup de feu.'
        },
        {
          id: 'kds-3',
          title: 'Rappel de bon et appel client (Buzzer / Écran Retrait)',
          summary: 'Corriger une validation trop rapide et prévenir le client que sa commande est chaude.',
          steps: [
            'Si vous avez validé un ticket par erreur, cliquez sur « Rappel » pour le ramener instantanément dans la colonne active.',
            'Lorsque la commande est prête, validez la remise ou déclenchez le bipper/buzzer attribué au client.'
          ],
          tip: 'En période de rush, utilisez le mode « Rush » depuis le tableau de bord WordPress pour allonger automatiquement le délai affiché aux clients.'
        }
      ],
      quiz: [
        {
          q: 'Que se passe-t-il côté client dès que la cuisine passe un bon en colonne « Prêt » ?',
          options: [
            'Rien, il faut appeler le client par téléphone',
            'L\'écran Retrait en salle et la page de suivi mobile se mettent à jour automatiquement',
            'La commande est annulée'
          ],
          answer: 1
        },
        {
          q: 'Comment corriger un bon validé trop vite en cuisine ?',
          options: [
            'Utiliser le bouton « Rappel » pour le remettre à l\'écran',
            'Recréer la commande en caisse',
            'Fermer le navigateur'
          ],
          answer: 0
        },
        {
          q: 'Pourquoi toucher une ligne précise sur un bon KDS ?',
          options: [
            'Pour supprimer le plat de la facture',
            'Pour barrer l\'article déjà préparé et éviter les oublis',
            'Pour changer son prix'
          ],
          answer: 1
        }
      ]
    },
    {
      id: 'kiosk',
      title: 'Borne Tactile, Studio & Écran TV 4K',
      short: 'Borne & TV',
      desc: 'Exploiter la borne de commande en salle, choisir son design, activer les horaires automatiques et l\'upsell.',
      launchUrl: '/kiosk.html',
      launchLabel: 'Ouvrir la Borne Tactile',
      memo: [
        'Studio Borne (WordPress > Contrôle Total > Borne) : 10 architectures complètes prêtes à l\'emploi.',
        'Dayparting (Ma Carte > Horaires Auto) : masque automatiquement les formules midi en dehors de 11h30–14h30.',
        'Upsell (Ma Carte > Ventes Additionnelles) : épinglez jusqu\'à 6 desserts/boissons proposés avant paiement.',
        'L\'écran TV Menu Board (/tv-menu.html) se synchronise automatiquement avec vos prix et vos ruptures.'
      ],
      lessons: [
        {
          id: 'kiosk-1',
          title: 'Parcours client sur la borne en salle',
          summary: 'Comprendre ce que voit le client de l\'écran d\'accueil jusqu\'au ticket.',
          steps: [
            'Le client touche l\'écran d\'accueil, choisit Sur place ou À emporter, puis compose sa commande avec personnalisation.',
            'Avant le paiement, la borne propose une sélection de ventes additionnelles (boissons, desserts, accompagnements).',
            'Le client paie par CB sur le TPE ou choisit « Payer au comptoir » (la commande part alors dans « À encaisser » sur le POS).'
          ],
          tip: 'Si un client reste bloqué, le bouton d\'appel équipier en haut de la borne alerte la caisse.'
        },
        {
          id: 'kiosk-2',
          title: 'Changer le design de la borne (10 architectures) et les règles automatiques',
          summary: 'Adapter l\'interface borne à votre métier sans aucune compétence technique.',
          steps: [
            'Dans WordPress, ouvrez « Pizza Hub > Contrôle Total > Borne Tactile » pour choisir parmi les 10 architectures (Trattoria, Smash Burger, Poké, Boulangerie, etc.).',
            'Dans « Ma Carte > Horaires Auto (Dayparting) », programmez les créneaux d\'affichage de vos catégories midi ou soir.',
            'Dans « Ma Carte > Ventes Additionnelles (Upsell) », cochez vos 4 à 6 produits à pousser avant paiement.'
          ],
          tip: 'Chaque modification enregistrée dans WordPress se répercute en direct sur la borne en salle.'
        },
        {
          id: 'kiosk-3',
          title: 'Installer l\'Écran Retrait et le TV Menu Board 4K',
          summary: 'Afficher la carte et les numéros prêts au-dessus du comptoir.',
          steps: [
            'Ouvrez WordPress > Mes Écrans pour récupérer le lien direct du TV Menu Board ou de l\'Écran Retrait.',
            'Lancez l\'URL en plein écran sur la TV ou le mini-PC : les plats en rupture sont masqués automatiquement.'
          ],
          tip: 'Utilisez les lanceurs Windows (.bat) ou Linux (.desktop) dans Mes Écrans pour démarrer automatiquement la TV au démarrage.'
        }
      ],
      quiz: [
        {
          q: 'À quoi sert l\'onglet « Horaires Auto (Dayparting) » dans Ma Carte ?',
          options: [
            'À changer l\'heure de l\'ordinateur',
            'À afficher ou masquer automatiquement des catégories sur la borne selon l\'heure et le jour',
            'À imprimer le Z de caisse'
          ],
          answer: 1
        },
        {
          q: 'Combien de produits prioritaires pouvez-vous épingler pour l\'Upsell de la borne ?',
          options: [
            'Jusqu\'à 6 produits',
            'Un seul produit',
            'Aucun, c\'est figé'
          ],
          answer: 0
        },
        {
          q: 'Que fait le TV Menu Board lorsqu\'un plat est mis en rupture ?',
          options: [
            'Il continue de l\'afficher toute la soirée',
            'Il le masque automatiquement en temps réel',
            'Il redémarre la télévision'
          ],
          answer: 1
        }
      ]
    },
    {
      id: 'menu',
      title: 'Ma Carte, Ruptures & Site Vitrine WordPress',
      short: 'Carte & Site Web',
      desc: 'Gérer ses plats, prix, ruptures de stock et l\'apparence du site web depuis WordPress sans jamais se perdre.',
      launchUrl: '/app.html',
      launchLabel: 'Voir la commande mobile',
      memo: [
        'Ma Carte > + Ajouter un plat : créez un produit avec photo et prix sans ouvrir WooCommerce.',
        'Ma Carte > Import CSV & Packs Métier : chargez une carte complète de départ en 1 clic.',
        'Ruptures de stock : coupez un plat en 1 geste pendant le rush.',
        'Mon Site Web : 3 onglets clairs (Essentiel, Textes & Visuels, Adresse & Horaires) + 10 ambiances.'
      ],
      lessons: [
        {
          id: 'menu-1',
          title: 'Créer ou modifier ses plats dans « Ma Carte »',
          summary: 'Tout gérer depuis un tableau unique au lieu d\'ouvrir chaque fiche WooCommerce.',
          steps: [
            'Cliquez sur « + Ajouter un plat » pour publier un nouveau produit (nom, catégorie, prix, photo, Best-Seller).',
            'Modifiez plusieurs prix ou ordres d\'affichage directement dans le tableau, puis cliquez sur « Enregistrer les modifications ».',
            'Pour un démarrage rapide, utilisez l\'onglet « Import CSV & Packs Métier » (Pizzeria, Smash Burger, Boulangerie, Tacos, Sushi).'
          ],
          tip: 'L\'ajout et la modification de prix se synchronisent automatiquement vers le site web, la borne et la caisse.'
        },
        {
          id: 'menu-2',
          title: 'Gérer les ruptures en plein service et les modes Calme / Midi / Rush',
          summary: 'Réagir immédiatement lorsque la cuisine est chargée ou qu\'un ingrédient manque.',
          steps: [
            'Dans le Tableau de bord, cliquez sur Service Calme, Coup de Feu Midi ou Mode Rush pour ajuster délai et capacité en un geste.',
            'Dans « Ruptures de stock », désactivez un produit épuisé : il devient indisponible partout en moins de 2 secondes.'
          ],
          tip: 'Pensez à utiliser le bouton « Tout remettre en stock » en fin de soirée pour repartir propre le lendemain.'
        },
        {
          id: 'menu-3',
          title: 'Personnaliser son site vitrine et vérifier la mise en route',
          summary: 'Choisir son ambiance visuelle et vérifier que les pages /commander/ et /suivi-commande/ sont actives.',
          steps: [
            'Dans « Mon Site Web », sélectionnez une des 10 ambiances, puis renseignez nom, logo et couleur dans l\'onglet Essentiel.',
            'Dans le Tableau de bord, vérifiez que la checklist « Mise en route » affiche 5 / 5 prêts.',
            'Lorsque vous visitez votre site connecté en administrateur, la barre flottante en bas à gauche vous ramène en 1 clic vers vos réglages.'
          ],
          tip: 'Dans Réglages, le bouton « Lancer le diagnostic » vérifie en un clic la licence, les pages et le catalogue.'
        }
      ],
      quiz: [
        {
          q: 'Faut-il ouvrir l\'éditeur complet WooCommerce pour ajouter une pizza et sa photo ?',
          options: [
            'Oui, c\'est obligatoire',
            'Non, le bouton « + Ajouter un plat » dans Ma Carte le fait en un seul écran',
            'Uniquement le lundi'
          ],
          answer: 1
        },
        {
          q: 'Que fait le mode « Rush » sur le Tableau de bord ?',
          options: [
            'Il ferme définitivement le restaurant',
            'Il allonge le délai affiché et ajuste la capacité des créneaux sur tous les écrans',
            'Il supprime les produits en stock'
          ],
          answer: 1
        },
        {
          q: 'Comment vérifier en 1 clic que la licence, le serveur et les pages /commander/ fonctionnent ?',
          options: [
            'Avec le bouton « Lancer le diagnostic » dans Pizza Hub > Réglages',
            'En réinstallant WordPress',
            'En vidant le cache de la TV'
          ],
          answer: 0
        }
      ]
    },
    {
      id: 'table',
      title: 'App Table QR, Livraison & Clôture en 2 min',
      short: 'Table, Livraison & Clôture',
      desc: 'Déployer les QR codes sur table, suivre les livreurs et boucler la caisse du soir sans stress.',
      launchUrl: '/driver.html',
      launchLabel: 'Ouvrir l\'App Livreur',
      memo: [
        'Mes Écrans > Chevalets QR Tables (A4) : imprimez vos QR codes numérotés de la table 1 à 50.',
        'Sur Table QR, plusieurs convives peuvent commander ensemble, ajouter un pourboire et partager l\'addition.',
        'Les livreurs se connectent sur /driver.html avec leur code PIN pour voir leurs courses et lancer Waze/Maps.',
        'Clôture de caisse WordPress : comptage billets/pièces + vérification tickets ouverts + réactivation ruptures + export Z CSV.'
      ],
      lessons: [
        {
          id: 'table-1',
          title: 'Imprimer ses chevalets QR Tables et activer le partage d\'addition',
          summary: 'Permettre aux clients de commander et calculer leur part directement depuis leur table.',
          steps: [
            'Ouvrez WordPress > Mes Écrans > Chevalets QR Tables (A4), indiquez vos numéros de tables et imprimez la planche prête à découper.',
            'Les clients scannent le QR code : ils peuvent ajouter leurs plats sur le même panier de table, choisir un pourboire et calculer leur part (parts égales ou par plat).'
          ],
          tip: 'Les commandes à table arrivent en cuisine avec le numéro de table bien visible sur le bon KDS.'
        },
        {
          id: 'table-2',
          title: 'Utiliser l\'interface mobile Livreur',
          summary: 'Donner à chaque livreur un accès mobile clair sans installer d\'application.',
          steps: [
            'Configurez le code PIN livreur dans WordPress > Mes Écrans (bloc Appairage).',
            'Le livreur ouvre l\'écran mobile (/driver.html), voit ses courses assignées, ouvre l\'itinéraire GPS en 1 touche et valide la livraison à l\'arrivée.'
          ],
          tip: 'Le livreur n\'accède jamais aux chiffres de caisse ni aux réglages du restaurant.'
        },
        {
          id: 'table-3',
          title: 'Réaliser la clôture guidée de fin de service en 2 minutes',
          summary: 'Vérifier le tiroir espèces, préparer le lendemain et archiver le Z comptable.',
          steps: [
            'Ouvrez WordPress > Clôture de caisse en fin de soirée et vérifiez qu\'aucun ticket cuisine ne reste ouvert.',
            'Saisissez le nombre de billets et pièces présents dans le tiroir : l\'écart par rapport au fond de caisse et aux ventes espèces s\'affiche immédiatement.',
            'Cliquez sur « Tout réactiver » si des plats étaient en rupture, puis imprimez la feuille du soir ou téléchargez le Z CSV.'
          ],
          tip: 'Archivez vos exports CSV mensuellement dans un dossier dédié pour votre expert-comptable.'
        }
      ],
      quiz: [
        {
          q: 'Où générer une planche A4 de QR codes numérotés pour les tables du restaurant ?',
          options: [
            'Dans WordPress > Mes Écrans > Chevalets QR Tables (A4)',
            'Dans le menu de la borne client',
            'Dans l\'application livreur'
          ],
          answer: 0
        },
        {
          q: 'Que calcule automatiquement l\'assistant de clôture de caisse lorsque vous saisissez vos billets et pièces ?',
          options: [
            'Le nombre de pizzas à acheter',
            'L\'écart exact entre le tiroir compté et le montant attendu (fond de caisse + espèces encaissées)',
            'Le prix de la livraison'
          ],
          answer: 1
        },
        {
          q: 'Un livreur connecté sur /driver.html peut-il modifier vos prix ou voir votre clôture Z ?',
          options: [
            'Oui, il a accès à tout',
            'Non, son accès PIN est strictement limité à ses missions de livraison',
            'Seulement le week-end'
          ],
          answer: 1
        }
      ]
    }
  ];

  function loadProgress() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return {
        done: Array.isArray(raw.done) ? raw.done : [],
        quizPassed: Array.isArray(raw.quizPassed) ? raw.quizPassed : []
      };
    } catch (_) {
      return { done: [], quizPassed: [] };
    }
  }

  function saveProgress(p) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(p)); } catch (_) {}
  }

  let progress = loadProgress();
  const qsMod = new URLSearchParams(window.location.search).get('module') || 'pos';
  let activeModId = MODULES.some((m) => m.id === qsMod) ? qsMod : 'pos';
  let quizAnswers = {};

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function updateGlobalProgress() {
    const total = MODULES.reduce((acc, m) => acc + m.lessons.length, 0);
    const done = progress.done.length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    const txt = document.getElementById('frm-prog-text');
    const fill = document.getElementById('frm-prog-fill');
    if (txt) txt.textContent = done + ' / ' + total + ' leçons (' + pct + ' %)';
    if (fill) fill.style.width = pct + '%';
  }

  function renderTabs() {
    const nav = document.getElementById('frm-tabs');
    if (!nav) return;
    nav.innerHTML = MODULES.map((m) => {
      const modDone = m.lessons.filter((l) => progress.done.includes(l.id)).length;
      const mastered = progress.quizPassed.includes(m.id);
      const badge = mastered ? 'Maîtrisé' : (modDone + '/' + m.lessons.length);
      return '<button type="button" class="frm-tab' + (m.id === activeModId ? ' is-active' : '') + '" data-frm-mod="' + esc(m.id) + '">' +
        '<span>' + esc(m.short) + '</span>' +
        '<span class="frm-tab-badge">' + esc(badge) + '</span>' +
      '</button>';
    }).join('');
  }

  function renderActiveModule() {
    const mod = MODULES.find((m) => m.id === activeModId) || MODULES[0];
    document.getElementById('frm-mod-title').textContent = mod.title;
    document.getElementById('frm-mod-desc').textContent = mod.desc;
    const launch = document.getElementById('frm-mod-launch');
    if (launch) {
      launch.href = mod.launchUrl;
      launch.textContent = mod.launchLabel;
    }

    const lessonsEl = document.getElementById('frm-lessons');
    lessonsEl.innerHTML = mod.lessons.map((l) => {
      const isDone = progress.done.includes(l.id);
      return '<article class="frm-lesson' + (isDone ? ' is-done' : '') + '">' +
        '<div class="frm-lesson-head">' +
          '<div><h3>' + esc(l.title) + '</h3><p>' + esc(l.summary) + '</p></div>' +
          '<button type="button" class="frm-check-btn" data-frm-toggle="' + esc(l.id) + '">' + (isDone ? 'Acquis' : 'Marquer acquis') + '</button>' +
        '</div>' +
        '<ul class="frm-steps">' + l.steps.map((st) => '<li>' + esc(st) + '</li>').join('') + '</ul>' +
        '<div class="frm-tip"><strong>Bon réflexe :</strong> ' + esc(l.tip) + '</div>' +
      '</article>';
    }).join('');

    const memoEl = document.getElementById('frm-memo-list');
    if (memoEl) {
      memoEl.innerHTML = mod.memo.map((m) => '<li>' + esc(m) + '</li>').join('');
    }

    renderQuiz(mod);
    renderTabs();
    updateGlobalProgress();
  }

  function renderQuiz(mod) {
    const body = document.getElementById('frm-quiz-body');
    const scoreBox = document.getElementById('frm-quiz-score');
    if (!body || !scoreBox) return;
    body.innerHTML = mod.quiz.map((q, qi) => {
      const picked = quizAnswers[mod.id + ':' + qi];
      return '<div class="frm-quiz-q">' +
        '<strong>' + esc(q.q) + '</strong>' +
        q.options.map((opt, oi) => {
          let cls = 'frm-quiz-opt';
          if (picked !== undefined) {
            if (oi === q.answer) cls += ' is-right';
            else if (oi === picked) cls += ' is-wrong';
          }
          return '<button type="button" class="' + cls + '" data-frm-quiz="' + qi + '" data-frm-opt="' + oi + '">' + esc(opt) + '</button>';
        }).join('') +
      '</div>';
    }).join('');

    let answered = 0;
    let right = 0;
    mod.quiz.forEach((q, qi) => {
      const picked = quizAnswers[mod.id + ':' + qi];
      if (picked !== undefined) {
        answered++;
        if (picked === q.answer) right++;
      }
    });
    if (answered === mod.quiz.length) {
      scoreBox.style.display = 'block';
      if (right === mod.quiz.length) {
        scoreBox.style.background = '#ECFDF5';
        scoreBox.style.color = '#065F46';
        scoreBox.style.border = '1px solid #A7F3D0';
        scoreBox.textContent = 'Score : ' + right + ' / ' + mod.quiz.length + ' — Module maîtrisé.';
        if (!progress.quizPassed.includes(mod.id)) {
          progress.quizPassed.push(mod.id);
          saveProgress(progress);
          renderTabs();
        }
      } else {
        scoreBox.style.background = '#FFFBEB';
        scoreBox.style.color = '#92400E';
        scoreBox.style.border = '1px solid #FDE68A';
        scoreBox.textContent = 'Score : ' + right + ' / ' + mod.quiz.length + ' — Relisez les étapes ci-contre puis réessayez.';
      }
    } else {
      scoreBox.style.display = 'none';
    }
  }

  document.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('[data-frm-mod]');
    if (tabBtn) {
      activeModId = tabBtn.dataset.frmMod;
      renderActiveModule();
      return;
    }
    const togBtn = e.target.closest('[data-frm-toggle]');
    if (togBtn) {
      const id = togBtn.dataset.frmToggle;
      if (progress.done.includes(id)) progress.done = progress.done.filter((x) => x !== id);
      else progress.done.push(id);
      saveProgress(progress);
      renderActiveModule();
      return;
    }
    const qBtn = e.target.closest('[data-frm-quiz]');
    if (qBtn) {
      const mod = MODULES.find((m) => m.id === activeModId) || MODULES[0];
      quizAnswers[mod.id + ':' + qBtn.dataset.frmQuiz] = Number(qBtn.dataset.frmOpt);
      renderQuiz(mod);
      return;
    }
    const actBtn = e.target.closest('[data-frm-act]');
    if (actBtn) {
      const act = actBtn.dataset.frmAct;
      if (act === 'print') window.print();
      else if (act === 'reset-progress') {
        progress = { done: [], quizPassed: [] };
        quizAnswers = {};
        saveProgress(progress);
        renderActiveModule();
      }
    }
  });

  renderActiveModule();

  // Préserve le tenant actif sur tous les liens d'ouverture d'écran depuis la formation
  (function syncFormationTenantLinks() {
    const qp = new URLSearchParams(window.location.search);
    const tid = (qp.get('tenant') || '').trim();
    const ret = (qp.get('return_url') || '').trim();
    if (tid) {
      document.querySelectorAll('a[href^="/pos.html"], a[href^="/kiosk.html"], a[href^="/kitchen.kds2.html"], a[href^="/app.html"]').forEach((a) => {
        try {
          const u = new URL(a.getAttribute('href'), window.location.origin);
          if (!u.searchParams.get('tenant')) u.searchParams.set('tenant', tid);
          a.setAttribute('href', u.pathname + u.search);
        } catch (_e) {}
      });
    }
    if (/^https?:\/\//i.test(ret)) {
      const brand = document.querySelector('.frm-brand');
      if (brand) brand.setAttribute('href', ret);
    }
  })();
})();
