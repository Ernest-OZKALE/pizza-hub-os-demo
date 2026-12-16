'use strict';

/**
 * Pizza Hub OS — Référentiel & Persistance « Checklist Ouverture Restaurant 360° »
 * Couvre les 6 pôles essentiels d'ouverture d'un restaurant en France, avec liaison directe
 * vers les fonctionnalités natives Pizza Hub OS et les packs terrain clés-en-main.
 */

const OPENING_POLES = [
  { id: 'caisse_salle', title: 'Encaissement, bornes, bipeurs et parcours client', icon: '' },
  { id: 'securite_reseau', title: 'Vidéoprotection, réseau 4G anti-coupure, alarme et sonorisation', icon: '' },
  { id: 'cuisine_hygiene', title: 'Cuisine, chaîne du froid, stocks et hygiène sanitaire', icon: '' },
  { id: 'image_marketing', title: 'Identité visuelle, menus papier, avis Google et réseaux sociaux', icon: '' },
  { id: 'equipe_info', title: 'Équipe, codes PIN, informatique et maintenance', icon: '' },
  { id: 'juridique_admin', title: 'Juridique, permis d\'exploitation, DDPP et assurances', icon: '' }
];

const OPENING_CHECKLIST_ITEMS = [
  // Pôle 1 : Encaissement, Bornes, Bipeurs & Parcours Client
  { id: 'pos_nf525', pole: 'caisse_salle', title: 'Logiciel de caisse conforme NF525 (Multi-TVA 5,5% / 10% / 20%, clôtures X/Z, chaîne fiscale)', desc: 'Inclus nativement dans votre licence Pizza Hub OS avec attestation d\'inaltérabilité et export FEC.', coverage: 'included', linked_hw_id: 'pos_pack' },
  { id: 'pos_hardware', pole: 'caisse_salle', title: 'Poste Caisse Tactile 15" + Tiroir-caisse RJ11 + Imprimante thermique 80mm', desc: 'Matériel comptoir pré-configuré prêt à brancher avec pont d\'impression automatique.', coverage: 'addon_pack', linked_hw_id: 'pos_pack' },
  { id: 'kiosk_27', pole: 'caisse_salle', title: 'Borne(s) de commande tactile 27"/32" avec suggestions boissons et desserts avant règlement', desc: 'Fluidifie la file d\'attente aux heures de pointe avec paiement CB direct ou encaissement comptoir sécurisé.', coverage: 'addon_pack', linked_hw_id: 'kiosk_27' },
  { id: 'tpe_cb', pole: 'caisse_salle', title: 'Terminal de Paiement CB / Sans Contact / Apple Pay & Cartes Titres-Restaurant', desc: 'TPE connecté à la caisse et/ou aux bornes + contrat monétique bancaire et affiliation CNTR (Edenred, Swile, Pluxee).', coverage: 'addon_pack', linked_hw_id: 'tpe_stand' },
  { id: 'buzzer_pucks', pole: 'caisse_salle', title: 'Système Bipeurs Clients sans fil (16/24 palets vibrants couplés Caisse ↔ KDS)', desc: 'Attribution du numéro de palet à l\'encaissement et appel 1-clic depuis la cuisine quand la commande est prête.', coverage: 'addon_pack', linked_hw_id: 'buzzer_pack' },
  { id: 'tv_menuboard', pole: 'caisse_salle', title: 'Écran TV Menu Board 4K & Écran d\'appel Retrait Comptoir', desc: 'Affichage dynamique synchronisé en temps réel avec vos prix et ruptures Mode 86.', coverage: 'addon_pack', linked_hw_id: 'tv_board' },
  { id: 'qr_table_app', pole: 'caisse_salle', title: 'Commande à Table par QR Code & Addition partagée entre convives', desc: 'Inclus dans Pizza Hub OS : génération des QR par table prête à poser.', coverage: 'included', linked_hw_id: 'local_visibility' },

  // Pôle 2 : Vidéoprotection, Réseau 4G, Alarme & Son
  { id: 'cctv_cameras', pole: 'securite_reseau', title: 'Système de Vidéoprotection IP Pro (Caisse, Salle, Entrée, Cuisine/Livraison + NVR)', desc: 'Dissuasion vol/litiges rendu monnaie et relecture smartphone sécurisée.', coverage: 'addon_pack', linked_hw_id: 'cctv_pack' },
  { id: 'cctv_prefecture', pole: 'securite_reseau', title: 'Autorisation Préfectorale Vidéoprotection & Panneau légal à l\'entrée', desc: 'Obligatoire dès qu\'une caméra filme un lieu ouvert au public (téléprocédure ministère de l\'Intérieur + pictogramme entrée).', coverage: 'addon_pack', linked_hw_id: 'cctv_pack' },
  { id: 'network_failover', pole: 'securite_reseau', title: 'Réseau Pro & Bascule 4G Automatique Anti-Coupure (TPE / Caisse / Bornes)', desc: 'Empêche tout blocage d\'encaissement en cas de panne fibre opérateur + sépare le Wi-Fi public client du réseau caisse.', coverage: 'addon_pack', linked_hw_id: 'network_4g' },
  { id: 'alarm_intrusion', pole: 'securite_reseau', title: 'Alarme Intrusion Sans Fil, Détecteurs d\'ouverture & Sonorisation d\'ambiance salle', desc: 'Protection nocturne du local + diffusion musicale homogène en salle.', coverage: 'addon_pack', linked_hw_id: 'alarm_sound' },
  { id: 'fire_safety', pole: 'securite_reseau', title: 'Sécurité Incendie ERP (Extincteurs vérifiés + CO2 tableau électrique, BAES, registre)', desc: 'Vérification annuelle obligatoire et consignes d\'évacuation affichées.', coverage: 'external_guide', linked_hw_id: '' },

  // Pôle 3 : Cuisine, Froid, Stocks & Hygiène HACCP
  { id: 'kds_kitchen', pole: 'cuisine_hygiene', title: 'Écran Cuisine KDS tactile anti-projections + Fiches Recettes Express', desc: 'Zéro ticket papier perdu, chronomètre SLA couleur, alertes allergies/retraits et Mode 86 instantané.', coverage: 'addon_pack', linked_hw_id: 'kds_screen' },
  { id: 'label_dlc_uber', pole: 'cuisine_hygiene', title: 'Imprimante Étiquettes Autocollantes (Scellés sacs livraison Uber/Deliveroo & DLC)', desc: 'Sécurise les sacs livreurs et facilite l\'étiquetage sanitaire en cuisine.', coverage: 'addon_pack', linked_hw_id: 'label_printer' },
  { id: 'foodcost_stock', pole: 'cuisine_hygiene', title: 'Paramétrage des Fiches Techniques, Allergènes (14 obligatoires) & Food-Cost', desc: 'Inclus dans votre back-office Pizza Hub OS pour maîtriser la marge brute dès le jour 1.', coverage: 'included', linked_hw_id: '' },
  { id: 'cold_extraction', pole: 'cuisine_hygiene', title: 'Validation Chaîne du Froid (armoires positives/négatives), Hotte & Bac à graisse', desc: 'Certificat de ramonage/dégraissage de l\'extraction obligatoire pour l\'assurance.', coverage: 'external_guide', linked_hw_id: '' },
  { id: 'pms_haccp_plan', pole: 'cuisine_hygiene', title: 'Plan de Maîtrise Sanitaire (PMS), plan de nettoyage & traçabilité étiquettes fournisseurs', desc: 'Classeur sanitaire et procédure de conservation des étiquettes sanitaires en cas de contrôle DDPP.', coverage: 'external_guide', linked_hw_id: '' },

  // Pôle 4 : Identité Visuelle, Menus Papier, Google 5★ & Réseaux Sociaux
  { id: 'brand_logo_identity', pole: 'image_marketing', title: 'Création Logo, Charte Graphique & Habillage Marque Blanche du Site/Borne', desc: 'Identité visuelle mémorable déclinée sur vos écrans, sacs, tenues et enseigne.', coverage: 'addon_pack', linked_hw_id: 'brand_print_pack' },
  { id: 'paper_menus_flyers', pole: 'image_marketing', title: 'Conception & Impression Menus Papier, Sets de table & Flyers boîtes aux lettres QR', desc: 'Utilisez l\'onglet « Studio Menu Papier A4 » ci-dessus ou commandez notre pack création + impression 500 ex.', coverage: 'addon_pack', linked_hw_id: 'brand_print_pack' },
  { id: 'web_click_collect', pole: 'image_marketing', title: 'Site Web Click & Collect / Livraison 0 % commission + Codes Promo & Fidélité', desc: 'Inclus dans Pizza Hub OS pour capter vos clients en direct sans payer 30 % aux plateformes.', coverage: 'included', linked_hw_id: '' },
  { id: 'google_business_5stars', pole: 'image_marketing', title: 'Fiche Google Business Profile optimisée + Boost Avis 5★ (QR Ticket & Plaques Tables)', desc: '1er levier d\'acquisition local gratuit : configurez votre lien Google Review dans Contrôle Total.', coverage: 'addon_pack', linked_hw_id: 'local_visibility' },
  { id: 'social_launch', pole: 'image_marketing', title: 'Lancement Instagram, TikTok & Facebook + Kit de 15 publications d\'ouverture', desc: 'Création des comptes professionnels, bio optimisée, lien de commande direct et visuels d\'annonce d\'ouverture.', coverage: 'addon_pack', linked_hw_id: 'social_media_pack' },
  { id: 'exterior_signage', pole: 'image_marketing', title: 'Enseigne extérieure, vitrophanie horaires & affichage obligatoire des prix/origines viandes', desc: 'Affichage légal du menu à l\'extérieur et origine des viandes en salle/en ligne.', coverage: 'external_guide', linked_hw_id: '' },

  // Pôle 5 : Équipe, PIN, Informatique & Maintenance
  { id: 'staff_pins', pole: 'equipe_info', title: 'Création des profils Équipiers / Managers & Codes PIN individuels sur la Caisse POS', desc: 'Inclus dans Pizza Hub OS : trace chaque encaissement, remise et annulation par employé.', coverage: 'included', linked_hw_id: '' },
  { id: 'pc_backoffice_maint', pole: 'equipe_info', title: 'Poste PC Back-Office / Caisse de secours & Contrat de Maintenance Informatique', desc: 'Préparation matérielle, sécurisation Windows/réseau, mises à jour et assistance rapide.', coverage: 'addon_pack', linked_hw_id: 'pc_maintenance' },
  { id: 'dpae_duerp', pole: 'equipe_info', title: 'DPAE URSSAF avant embauche, contrats HCR, mutuelle obligatoire & Document Unique (DUERP)', desc: 'À transmettre avec votre expert-comptable avant la prise de poste du 1er salarié.', coverage: 'external_guide', linked_hw_id: '' },

  // Pôle 6 : Juridique, Permis d'Exploitation, DDPP & Assurances
  { id: 'kbis_bail', pole: 'juridique_admin', title: 'Société immatriculée (Kbis) & Bail commercial autorisant la restauration / extraction', desc: 'Vérifier la destination exacte du bail et le règlement de copropriété.', coverage: 'external_guide', linked_hw_id: '' },
  { id: 'haccp_training_14h', pole: 'juridique_admin', title: 'Attestation de formation Hygiène Alimentaire HACCP (14h obligatoire pour 1 référent)', desc: 'Obligatoire dans tout établissement de restauration commerciale.', coverage: 'external_guide', linked_hw_id: '' },
  { id: 'permis_licence_alcool', pole: 'juridique_admin', title: 'Permis d\'Exploitation (20h) & Déclaration Licence Restauration en Mairie (15j avant)', desc: 'Indispensable pour vendre bières, vins ou alcools en accompagnement des repas.', coverage: 'external_guide', linked_hw_id: '' },
  { id: 'ddpp_cerfa', pole: 'juridique_admin', title: 'Déclaration d\'ouverture sanitaire DDPP (Cerfa 13984) avant le 1er service', desc: 'Télédéclaration gratuite obligatoire auprès de la Direction Départementale de la Protection des Populations.', coverage: 'external_guide', linked_hw_id: '' },
  { id: 'rc_pro_sacem', pole: 'juridique_admin', title: 'Assurance Multirisque Pro Restaurateur + Contrats SACEM/SPRE & Collecte huiles usagées', desc: 'Couverture incendie, perte d\'exploitation, intoxication alimentaire et diffusion musicale.', coverage: 'external_guide', linked_hw_id: '' }
];

function getTenantOpeningChecklist(tenantId, sqliteStore) {
  const safeTid = String(tenantId || 'default').replace(/[^a-z0-9_-]/gi, '') || 'default';
  const saved = (sqliteStore && typeof sqliteStore.dbGetKV === 'function')
    ? (sqliteStore.dbGetKV('opening_checklist', safeTid, null) || {})
    : {};
  const stateMap = (saved && typeof saved.items === 'object' && saved.items) ? saved.items : {};

  let doneCount = 0;
  const items = OPENING_CHECKLIST_ITEMS.map((item) => {
    const st = stateMap[item.id] || {};
    const done = st.done !== undefined ? Boolean(st.done) : false;
    if (done) doneCount += 1;
    return {
      ...item,
      done,
      note: String(st.note || '').slice(0, 280),
      updated_at: String(st.updated_at || '')
    };
  });

  const poles = OPENING_POLES.map((p) => {
    const poleItems = items.filter((it) => it.pole === p.id);
    const poleDone = poleItems.filter((it) => it.done).length;
    return {
      ...p,
      total_count: poleItems.length,
      done_count: poleDone,
      progress_pct: poleItems.length > 0 ? Math.round((poleDone / poleItems.length) * 100) : 0
    };
  });

  return {
    tenant_id: safeTid,
    poles,
    items,
    summary: {
      total_count: items.length,
      done_count: doneCount,
      remaining_count: Math.max(0, items.length - doneCount),
      progress_pct: items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0,
      included_count: items.filter((i) => i.coverage === 'included').length,
      addon_count: items.filter((i) => i.coverage === 'addon_pack').length,
      updated_at: saved.updated_at || null
    }
  };
}

function saveTenantOpeningChecklist(tenantId, input, sqliteStore) {
  const safeTid = String(tenantId || 'default').replace(/[^a-z0-9_-]/gi, '') || 'default';
  const validIds = new Set(OPENING_CHECKLIST_ITEMS.map((i) => i.id));
  const cur = (sqliteStore && typeof sqliteStore.dbGetKV === 'function')
    ? (sqliteStore.dbGetKV('opening_checklist', safeTid, null) || { items: {} })
    : { items: {} };
  const nextItems = (cur.items && typeof cur.items === 'object') ? { ...cur.items } : {};
  const nowIso = new Date().toISOString();
  const b = (input && typeof input === 'object') ? input : {};

  if (b.toggle_id && validIds.has(String(b.toggle_id))) {
    const id = String(b.toggle_id);
    const prev = nextItems[id] || {};
    nextItems[id] = {
      done: b.done !== undefined ? Boolean(b.done) : !Boolean(prev.done),
      note: b.note !== undefined ? String(b.note || '').trim().slice(0, 280) : String(prev.note || ''),
      updated_at: nowIso
    };
  }

  if (b.items && typeof b.items === 'object') {
    for (const [id, val] of Object.entries(b.items)) {
      if (!validIds.has(id) || !val || typeof val !== 'object') continue;
      const prev = nextItems[id] || {};
      nextItems[id] = {
        done: val.done !== undefined ? Boolean(val.done) : Boolean(prev.done),
        note: val.note !== undefined ? String(val.note || '').trim().slice(0, 280) : String(prev.note || ''),
        updated_at: nowIso
      };
    }
  }

  const record = { items: nextItems, updated_at: nowIso };
  if (sqliteStore && typeof sqliteStore.dbSetKV === 'function') {
    sqliteStore.dbSetKV('opening_checklist', safeTid, record);
  }
  return getTenantOpeningChecklist(safeTid, sqliteStore);
}

module.exports = {
  OPENING_POLES,
  OPENING_CHECKLIST_ITEMS,
  getTenantOpeningChecklist,
  saveTenantOpeningChecklist
};
