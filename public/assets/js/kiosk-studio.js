(function () {
  'use strict';

  const isPreview = /[?&]studio_preview=1\b/.test(window.location.search);
  let currentLang = 'fr';
  let activeDiet = 'all';
  let searchQuery = '';
  let dineInMode = 'ticket_caisse';
  let selectedChevalet = '';
  let chevaletMax = 30;
  let lastModules = {};
  let styleRaf = false;
  let pendingCss = '';
  let audioCtx = null;

  function playTouchBeep() {
    if (!lastModules.kioskEnableTouchSound || isPreview) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(640, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.035, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.045);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.05);
    } catch (_e) {}
  }

  const DICT = {
    'Mode PMR': { en: 'Wheelchair', es: 'Modo PMR', it: 'Modalità PMR' },
    'Accessibilité': { en: 'Accessibility', es: 'Accesibilidad', it: 'Accessibilità' },
    'Accessibilité PMR': { en: 'Wheelchair Access', es: 'Accesibilidad PMR', it: 'Accessibilità PMR' },
    "Besoin d'aide ?": { en: 'Need help?', es: '¿Necesitas ayuda?', it: 'Serve aiuto?' },
    'Équipier prévenu !': { en: 'Staff notified!', es: '¡Personal avisado!', it: 'Staff avvisato!' },
    'Tout annuler': { en: 'Cancel order', es: 'Cancelar todo', it: 'Annulla tutto' },
    'Tous': { en: 'All', es: 'Todos', it: 'Tutti' },
    'Végétarien': { en: 'Vegetarian', es: 'Vegetariano', it: 'Vegetariano' },
    'Halal': { en: 'Halal', es: 'Halal', it: 'Halal' },
    'Épicé': { en: 'Spicy', es: 'Picante', it: 'Piccante' },
    'Sans gluten': { en: 'Gluten-free', es: 'Sin gluten', it: 'Senza glutine' },
    'Chevalet': { en: 'Table tent', es: 'Número mesa', it: 'Segnaposto' },
    'TOUCHER POUR COMMANDER': { en: 'TAP TO ORDER', es: 'TOCA PARA PEDIR', it: 'TOCCA PER ORDINARE' },
    "Touchez n'importe où sur l'écran pour démarrer": { en: 'Tap anywhere on the screen to start', es: 'Toca cualquier punto para empezar', it: 'Tocca lo schermo per iniziare' },
    'Envie de vous régaler ?': { en: 'Ready to order?', es: '¿Con ganas de comer?', it: 'Voglia di ordinare?' },
    'Accueil': { en: 'Home', es: 'Inicio', it: 'Home' },
    'Recommencer': { en: 'Start over', es: 'Reiniciar', it: 'Ricomincia' },
    'Étape 1 sur 2': { en: 'Step 1 of 2', es: 'Paso 1 de 2', it: 'Fase 1 di 2' },
    'Où souhaitez-vous déguster ?': { en: 'Where will you be eating?', es: '¿Dónde deseas comer?', it: 'Dove desideri mangiare?' },
    'SUR PLACE': { en: 'EAT IN', es: 'PARA COMER AQUÍ', it: 'SUL POSTO' },
    'Sur place': { en: 'Eat in', es: 'Para comer aquí', it: 'Sul posto' },
    'Servi chaud sur plateau en salle': { en: 'Served hot on a tray in our dining room', es: 'Servido caliente en bandeja en sala', it: 'Servito caldo al tavolo' },
    'À EMPORTER': { en: 'TAKE AWAY', es: 'PARA LLEVAR', it: 'DA ASPORTO' },
    'À emporter': { en: 'Take away', es: 'Para llevar', it: 'Da asporto' },
    'Sac kraft & boîte isotherme express': { en: 'Kraft bag & insulated express box', es: 'Bolsa kraft y caja térmica exprés', it: 'Sacchetto kraft e box termico' },
    'Fait Minute • Paiement Carte ou Comptoir': { en: 'Freshly Made • Card or Counter Payment', es: 'Hecho al momento • Carta o Caja', it: 'Fatto al momento • Carta o Cassa' },
    'Incontournables': { en: 'Featured', es: 'Destacados', it: 'In evidenza' },
    'Nos Incontournables': { en: 'Our Featured Picks', es: 'Nuestros Destacados', it: 'I Nostri Consigliati' },
    'Nos Recommandations & Best-Sellers': { en: 'Recommended & Best-Sellers', es: 'Recomendados y Top Ventas', it: 'Consigliati & Best-Seller' },
    'Touchez pour commander en 1 geste': { en: 'Tap to order in one touch', es: 'Toca para pedir en un gesto', it: 'Tocca per ordinare in un gesto' },
    'Menus & Box': { en: 'Combos & Boxes', es: 'Menús y Box', it: 'Menu & Box' },
    'Burgers Smash': { en: 'Smash Burgers', es: 'Smash Burgers', it: 'Smash Burger' },
    'Pizzas': { en: 'Pizzas', es: 'Pizzas', it: 'Pizze' },
    'Sides & Entrées': { en: 'Sides & Starters', es: 'Entrantes y Sides', it: 'Contorni & Antipasti' },
    'Boissons': { en: 'Drinks', es: 'Bebidas', it: 'Bevande' },
    'Desserts': { en: 'Desserts', es: 'Postres', it: 'Dolci' },
    'Voir mon panier': { en: 'View cart', es: 'Ver carrito', it: 'Vedi carrello' },
    'TERMINER MA COMMANDE': { en: 'CHECKOUT NOW', es: 'FINALIZAR PEDIDO', it: 'COMPLETA ORDINE' },
    'Votre commande': { en: 'Your order', es: 'Tu pedido', it: 'Il tuo ordine' },
    'Votre panier': { en: 'Your cart', es: 'Tu carrito', it: 'Il tuo carrello' },
    'Panier vide': { en: 'Empty cart', es: 'Carrito vacío', it: 'Carrello vuoto' },
    'Vider': { en: 'Clear', es: 'Vaciar', it: 'Svuota' },
    '+ AJOUTER': { en: '+ ADD', es: '+ AÑADIR', it: '+ AGGIUNGI' },
    '+ CHOISIR': { en: '+ CHOOSE', es: '+ ELEGIR', it: '+ SCEGLI' },
    '+ COMPOSER': { en: '+ BUILD', es: '+ CREAR', it: '+ COMPONI' },
    'Épuisé': { en: 'Sold out', es: 'Agotado', it: 'Esaurito' },
    'Suivant': { en: 'Next', es: 'Siguiente', it: 'Avanti' },
    'Précédent': { en: 'Previous', es: 'Anterior', it: 'Indietro' },
    'Retour': { en: 'Back', es: 'Volver', it: 'Indietro' },
    'Annuler': { en: 'Cancel', es: 'Cancelar', it: 'Annulla' },
    'Confirmer': { en: 'Confirm', es: 'Confirmar', it: 'Conferma' },
    'Valider et Payer': { en: 'Checkout & Pay', es: 'Confirmar y Pagar', it: 'Conferma e Paga' },
    'Paiement au Comptoir': { en: 'Pay at Counter', es: 'Pagar en Caja', it: 'Paga alla Cassa' },
    'Carte Bancaire': { en: 'Credit Card', es: 'Tarjeta Bancaria', it: 'Carta di Credito' },
    'Nouvelle commande': { en: 'New order', es: 'Nuevo pedido', it: 'Nuovo ordine' },
    'Suivi mobile': { en: 'Mobile tracking', es: 'Seguimiento móvil', it: 'Tracciamento mobile' },
    'Êtes-vous toujours là ?': { en: 'Are you still there?', es: '¿Sigues ahí?', it: 'Sei ancora lì?' },
    'Oui, continuer ma commande': { en: 'Yes, continue my order', es: 'Sí, continuar pedido', it: 'Sì, continua ordine' },
    'Formule du Midi': { en: 'Lunch Deal', es: 'Menú del Mediodía', it: 'Menu Pranzo' },
    'Choisissez votre N° de chevalet': { en: 'Pick your table tent number', es: 'Elige tu número de mesa', it: 'Scegli il numero segnaposto' },
    'Fermer': { en: 'Close', es: 'Cerrar', it: 'Chiudi' }
  };

  function tr(txt) {
    if (currentLang === 'fr') return txt;
    const k = String(txt || '').trim();
    return (DICT[k] && DICT[k][currentLang]) ? DICT[k][currentLang] : txt;
  }

  let transRaf = false;
  function translateDom() {
    if (transRaf) return;
    transRaf = true;
    requestAnimationFrame(() => {
      transRaf = false;
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
      let node;
      while ((node = walker.nextNode())) {
        const p = node.parentElement;
        if (!p || p.tagName === 'SCRIPT' || p.tagName === 'STYLE' || p.closest('#ph-splash-lang-bar')) continue;
        const raw = node.nodeValue;
        const t = raw.trim();
        if (!t) continue;
        if (!node.__phFr) {
          if (DICT[t]) node.__phFr = t;
          else continue;
        }
        const dst = tr(node.__phFr);
        if (t !== dst) node.nodeValue = raw.replace(t, dst);
      }
    });
  }

  function safeHex(val, fallback) {
    return /^#[0-9A-Fa-f]{6}$/.test(String(val || '').trim()) ? String(val).trim() : fallback;
  }

  function hexLum(hex) {
    const c = safeHex(hex, '#FFFFFF').slice(1);
    const rgb = [0, 2, 4].map((i) => {
      const v = parseInt(c.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  }

  function contrastRatio(a, b) {
    const la = hexLum(a);
    const lb = hexLum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }

  function bestTextOn(bgHex) {
    return hexLum(bgHex) < 0.38 ? '#FFFFFF' : '#0F172A';
  }

  function isDarkHex(hex) {
    return hexLum(hex) < 0.35;
  }

  function ensureGoogleFont(fontFam) {
    const allowed = ['Plus Jakarta Sans', 'Rubik', 'DM Sans', 'Fredoka', 'Outfit', 'Montserrat'];
    if (!allowed.includes(fontFam) || fontFam === 'Plus Jakarta Sans') return;
    let link = document.getElementById('ph-kiosk-gfonts');
    const href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(fontFam) + ':wght@500;600;700;800;900&display=swap';
    if (!link) {
      link = document.createElement('link');
      link.id = 'ph-kiosk-gfonts';
      link.rel = 'stylesheet';
      document.head.appendChild(link);
    }
    if (link.href !== href) link.href = href;
  }

  function commitStyle(css) {
    pendingCss = css;
    if (styleRaf) return;
    styleRaf = true;
    requestAnimationFrame(() => {
      styleRaf = false;
      let el = document.getElementById('ph-kiosk-studio-style');
      if (!el) {
        el = document.createElement('style');
        el.id = 'ph-kiosk-studio-style';
        document.head.appendChild(el);
      }
      el.textContent = pendingCss;
    });
  }

  function applyStudioStyles(m) {
    m = m || {};
    const theme = String(m.kioskThemePreset || 'classic');
    if (document.body) document.body.setAttribute('data-kiosk-theme', theme);

    const cols = Math.max(2, Math.min(4, Number(m.kioskGridCols || 3)));
    const gap = Math.max(8, Math.min(28, Number(m.kioskGridGap || 16)));
    const cardR = Math.max(0, Math.min(36, Number(m.kioskCardRadius ?? 20)));
    const btnR = Math.max(0, Math.min(999, Number(m.kioskBtnRadius ?? 14)));
    const sideW = Math.max(150, Math.min(320, Number(m.kioskSidebarWidth || 224)));
    const photoH = Math.max(110, Math.min(280, Number(m.kioskPhotoHeight || 176)));
    const photoR = Math.max(0, Math.min(24, Number(m.kioskPhotoRadius ?? 14)));
    const headH = Math.max(52, Math.min(110, Number(m.kioskHeaderHeight || 68)));

    const primary = safeHex(m.kioskPrimaryColor, '#D62828');
    const primaryTxt = bestTextOn(primary);
    const bgCol = safeHex(m.kioskBgColor, '#F7F7F8');
    const cardBg = safeHex(m.kioskCardBgColor, '#FFFFFF');
    const rawTxtCol = safeHex(m.kioskTextColor, '#1A1A1A');
    const txtCol = contrastRatio(cardBg, rawTxtCol) >= 4.2 ? rawTxtCol : bestTextOn(cardBg);
    const bgTxtCol = contrastRatio(bgCol, rawTxtCol) >= 4.2 ? rawTxtCol : bestTextOn(bgCol);
    const sideBg = safeHex(m.kioskSidebarBg, '#FFFFFF');
    const promoCol = safeHex(m.kioskAttractAccentColor, '#F59E0B');
    const rawPriceCol = safeHex(m.kioskPriceColor, '');
    const priceCol = (rawPriceCol && contrastRatio(cardBg, rawPriceCol) >= 3.5)
      ? rawPriceCol
      : (contrastRatio(cardBg, primary) >= 3.5 ? primary : txtCol);
    const addBtnCol = safeHex(m.kioskAddBtnColor, primary);
    const addBtnTxt = bestTextOn(addBtnCol);
    const addBtnContrastCol = contrastRatio(cardBg, addBtnCol) >= 3.5 ? addBtnCol : txtCol;
    const addBtnStyle = String(m.kioskAddBtnStyle || 'solid');
    const surfaceMat = String(m.kioskSurfaceMaterial || 'soft-3d');
    const cardPad = String(m.kioskCardPadding || 'normal');
    const badgeStyle = String(m.kioskBadgeStyle || 'tag');
    const priceAlign = String(m.kioskPriceAlign || 'left');
    const attractAlign = String(m.kioskAttractAlign || 'center');
    const promoStyle = String(m.kioskPromoBannerStyle || 'bar');
    const cardOrient = String(m.kioskCardOrientation || 'vertical');
    const cardHover = String(m.kioskCardHoverEffect || 'lift');
    const thumbStyle = String(m.kioskCatThumbStyle || 'rounded');
    const filterBarStyle = String(m.kioskFilterBarStyle || 'card');
    const modalStyle = String(m.kioskModalStyle || 'rounded-3d');
    const catRadius = Math.max(0, Math.min(999, Number(m.kioskCatRadius ?? 14)));
    const catGap = Math.max(4, Math.min(16, Number(m.kioskCatGap || 8)));
    const catThumbSize = m.kioskCatThumbSize === 'small' ? '28px' : (m.kioskCatThumbSize === 'large' ? '48px' : '38px');
    const cardBw = Math.max(0, Math.min(3, Number(m.kioskCardBorderWidth ?? 1)));
    const cardBCol = safeHex(m.kioskCardBorderColor, '');
    const shadLvl = String(m.kioskCardShadowLevel || 'soft');
    const bgImg = String(m.kioskBgImageUrl || '').trim();
    const bgImgOp = Math.max(5, Math.min(40, Number(m.kioskBgImageOpacity ?? 15))) / 100;
    const attractTitleSz = m.kioskAttractTitleSize === 'normal' ? 'clamp(28px,4vw,42px)' : (m.kioskAttractTitleSize === 'xl' ? 'clamp(44px,6.2vw,68px)' : 'clamp(34px,5vw,54px)');
    const attractTxtCol = safeHex(m.kioskAttractTextColor, '');
    const prodTitleSz = m.kioskProductTitleSize === 'large' ? '1.22rem' : (m.kioskProductTitleSize === 'xl' ? '1.38rem' : '1.05rem');
    const badgeCol = safeHex(m.kioskBadgeColor, primary);
    const badgeColTxt = bestTextOn(badgeCol);
    const cartThumbRad = m.kioskCartThumbRadius === 'circle' ? '999px' : (m.kioskCartThumbRadius === 'square' ? '0px' : '12px');
    const svcCardBg = safeHex(m.kioskServiceCardBg, cardBg);
    const svcCardTxt = contrastRatio(svcCardBg, txtCol) >= 4.2 ? txtCol : bestTextOn(svcCardBg);
    const svcAccent = safeHex(m.kioskServiceAccentColor, primary);
    const svcRad = Math.max(8, Math.min(36, Number(m.kioskServiceCardRadius ?? 24)));
    const checkoutBtnCol = safeHex(m.kioskCheckoutBtnColor, primary);
    const checkoutBtnTxt = bestTextOn(checkoutBtnCol);
    const wizardBtnCol = safeHex(m.kioskWizardBtnColor, primary);
    const wizardBtnTxt = bestTextOn(wizardBtnCol);
    const safeCustomCss = String(m.kioskCustomCss || '').replace(/[<>]/g, '').replace(/javascript:/gi, '').replace(/expression\(/gi, '');

    const headStyle = String(m.kioskHeaderStyle || 'clean');
    const headBg = safeHex(m.kioskHeaderBg, headStyle === 'primary' ? primary : (headStyle === 'dark' ? '#0F172A' : cardBg));
    const rawHeadTxt = safeHex(m.kioskHeaderTextColor, bestTextOn(headBg));
    const headTxt = contrastRatio(headBg, rawHeadTxt) >= 4.2 ? rawHeadTxt : bestTextOn(headBg);

    const dockStyle = String(m.kioskDockStyle || 'full');
    const dockBg = safeHex(m.kioskDockBg, cardBg);
    const rawDockTxt = safeHex(m.kioskDockTextColor, bestTextOn(dockBg));
    const dockTxt = contrastRatio(dockBg, rawDockTxt) >= 4.2 ? rawDockTxt : bestTextOn(dockBg);

    const cardStyle = String(m.kioskCardStyle || 'photo-top');
    const showDesc = m.kioskShowCardDesc !== false && cardStyle !== 'compact';
    const priceBadge = String(m.kioskPriceBadgeStyle || 'plain');
    const navPos = String(m.kioskNavPosition || 'left');
    const catStyle = String(m.kioskCatStyle || 'pill-slide');
    const showCatThumbs = m.kioskShowCatThumbs !== false;
    const imgFit = m.kioskImgFit === 'contain' ? 'contain' : 'cover';
    const ctaStyle = String(m.kioskCtaStyle || 'solid');
    const ctaAnim = String(m.kioskCtaAnim || 'pulse');
    const kbSpeed = String(m.kioskAttractKenBurnsSpeed || 'normal');
    const ovDir = String(m.kioskAttractOverlayDir || 'bottom');
    const ovOp = Math.max(0, Math.min(90, Number(m.kioskAttractOverlayOpacity ?? 55))) / 100;
    const svcLayout = String(m.kioskServiceLayout || 'cards-2col');

    const fontFam = String(m.kioskFontFamily || 'Plus Jakarta Sans').replace(/[^A-Za-z0-9 \-]/g, '').trim() || 'Plus Jakarta Sans';
    ensureGoogleFont(fontFam);
    const headWeight = [600, 700, 800, 900].includes(Number(m.kioskHeadingWeight)) ? Number(m.kioskHeadingWeight) : 800;
    const fontScalePx = m.kioskFontScale === 'large' ? '17px' : (m.kioskFontScale === 'compact' ? '14px' : '15.5px');

    const darkBg = isDarkHex(bgCol);
    const darkCard = isDarkHex(cardBg);
    const darkSide = isDarkHex(sideBg);
    const darkHead = isDarkHex(headBg);
    const darkDock = isDarkHex(dockBg);
    const darkSvcCard = isDarkHex(svcCardBg);
    const sideTxt = bestTextOn(sideBg);
    const mutedCol = darkCard ? '#CBD5E1' : '#475569';
    const mutedBgCol = darkBg ? '#CBD5E1' : '#475569';
    const svcCardMuted = darkSvcCard ? '#CBD5E1' : '#475569';
    const headMuted = darkHead ? 'rgba(255,255,255,0.80)' : '#475569';
    const headSurface = darkHead ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.06)';
    const headSurfaceHover = darkHead ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.10)';
    const headBorder = darkHead ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.10)';
    const dockMuted = darkDock ? 'rgba(255,255,255,0.80)' : '#475569';
    const dockSurface = darkDock ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.06)';
    const dockBorder = darkDock ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.10)';
    const sideSurface = darkSide ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.05)';
    const sideBorder = darkSide ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.09)';
    const cardSubSurface = darkCard ? 'rgba(255,255,255,0.07)' : '#F8FAFC';
    const cardBorderSmart = darkCard ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.10)';
    const activeCatBg = contrastRatio(sideBg, primary) >= 1.8 ? primary : (contrastRatio(sideBg, promoCol) >= 2.2 ? promoCol : (darkSide ? '#FFFFFF' : '#0F172A'));
    const activeCatTxt = bestTextOn(activeCatBg);
    const minCatActiveCol = contrastRatio(sideBg, primary) >= 3.8 ? primary : (contrastRatio(sideBg, promoCol) >= 3.8 ? promoCol : sideTxt);
    const borderCol = cardBCol || (darkBg ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.09)');
    const cardBorder = cardStyle === 'bordered'
      ? `2px solid ${cardBCol || (darkCard ? 'rgba(255,255,255,0.28)' : 'rgba(15,23,42,0.22)')}`
      : (cardBw === 0 ? 'none' : `${cardBw}px solid ${surfaceMat === 'glass' ? (darkCard ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.12)') : borderCol}`);
    const cardShadow = shadLvl === 'none' || surfaceMat === 'flat' || cardStyle === 'bordered'
      ? 'none'
      : (shadLvl === 'strong'
        ? '0 22px 48px rgba(15,23,42,0.20), 0 4px 12px rgba(15,23,42,0.08)'
        : (shadLvl === 'medium' || surfaceMat === 'soft-3d' || cardStyle === 'shadow'
          ? '0 14px 32px rgba(15,23,42,0.12), 0 2px 6px rgba(15,23,42,0.05)'
          : '0 6px 18px rgba(15,23,42,0.06)'));
    const cardGlassCss = surfaceMat === 'glass'
      ? `background: ${darkCard ? 'rgba(24,26,32,0.84)' : 'rgba(255,255,255,0.86)'} !important; backdrop-filter: blur(16px) !important; -webkit-backdrop-filter: blur(16px) !important;`
      : `background: ${cardBg} !important;`;
    const cardPadVal = cardPad === 'compact' ? '10px' : (cardPad === 'spacious' ? '20px' : '14px');
    const addBtnCss = addBtnStyle === 'outline'
      ? `background: transparent !important; color: ${addBtnContrastCol} !important; border: 2px solid ${addBtnContrastCol} !important;`
      : (addBtnStyle === 'soft'
        ? `background: ${addBtnContrastCol}1F !important; color: ${addBtnContrastCol} !important; border: 1px solid ${addBtnContrastCol}40 !important;`
        : `background-color: ${addBtnCol} !important; color: ${addBtnTxt} !important; border: none !important;`);

    const ovCss = ovDir === 'none'
      ? 'background: transparent !important;'
      : (ovDir === 'uniform'
        ? `background: rgba(0,0,0,${ovOp.toFixed(2)}) !important;`
        : `background: linear-gradient(to bottom, rgba(0,0,0,${(ovOp * 0.85).toFixed(2)}) 0%, rgba(0,0,0,${(ovOp * 0.25).toFixed(2)}) 45%, rgba(0,0,0,${Math.min(0.95, ovOp * 1.25).toFixed(2)}) 100%) !important;`);

    const ctaCss = ctaStyle === 'outline'
      ? `background: transparent !important; border: 3px solid ${primary} !important; color: #FFFFFF !important;`
      : (ctaStyle === 'glass'
        ? `background: rgba(255,255,255,0.18) !important; backdrop-filter: blur(12px); border: 1.5px solid rgba(255,255,255,0.45) !important; color: #FFFFFF !important;`
        : `background-color: ${primary} !important; color: ${primaryTxt} !important;`);

    commitStyle(`
      :root {
        --ph-primary: ${primary};
        --brand-primary: ${primary};
        --ph-bg: ${bgCol};
        --bg-main: ${bgCol};
        --ph-surface: ${cardBg};
        --surface: ${cardBg};
        --ph-text: ${txtCol};
        --ink: ${txtCol};
        --ph-radius-card: ${cardR}px;
        --ph-radius-btn: ${btnR}px;
        --ph-font-body: '${fontFam}', -apple-system, BlinkMacSystemFont, sans-serif;
        --ph-font-display: '${fontFam}', -apple-system, BlinkMacSystemFont, sans-serif;
        --ph-font-display-weight: ${headWeight};
      }
      body, #kiosk-app, #service-mode-screen {
        background-color: ${bgCol} !important;
        color: ${bgTxtCol} !important;
        font-family: '${fontFam}', -apple-system, BlinkMacSystemFont, sans-serif !important;
        font-size: ${fontScalePx};
      }
      #kiosk-app .font-display, #service-mode-screen .font-display, #splash-screen .font-display {
        font-family: '${fontFam}', -apple-system, BlinkMacSystemFont, sans-serif !important;
        font-weight: ${headWeight} !important;
      }
      #catalog-section-title, #service-mode-screen h2, #service-mode-screen [data-wl-brand-name] { color: ${bgTxtCol} !important; }
      #catalog-section-sub { color: ${mutedBgCol} !important; }
      #catalog-count-label {
        background: ${cardBg} !important;
        color: ${txtCol} !important;
        border-color: ${cardBorderSmart} !important;
      }
      #catalog-context-badge, #kiosk-bestsellers-wrap span.bg-\\[\\#F59E0B\\] {
        background: ${darkBg ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.06)'} !important;
        color: ${bgTxtCol} !important;
        border: 1px solid ${darkBg ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.10)'} !important;
        border-radius: 6px !important;
        letter-spacing: 0.04em !important;
      }
      #tag-filters {
        display: ${m.kioskShowDietBar === false ? 'flex' : 'none'} !important;
      }
      #kiosk-bestsellers-wrap h3 { color: ${bgTxtCol} !important; }
      #kiosk-bestsellers-wrap > div:first-child > span { color: ${mutedBgCol} !important; }
      #tag-filters button {
        background: ${cardBg} !important;
        color: ${txtCol} !important;
        border: 1px solid ${cardBorderSmart} !important;
      }
      #tag-filters button.is-active, #tag-filters button.bg-\\[\\#1A1A1A\\] {
        background: ${primary} !important;
        color: ${primaryTxt} !important;
        border-color: ${primary} !important;
      }
      #kiosk-bestsellers-rail > div,
      #kiosk-bestsellers-rail > button {
        background: ${cardBg} !important;
        color: ${txtCol} !important;
        border: 1px solid ${cardBorderSmart} !important;
        border-radius: ${Math.min(20, cardR)}px !important;
      }
      #kiosk-bestsellers-rail > div h3, #kiosk-bestsellers-rail > div h4, #kiosk-bestsellers-rail > div .font-display,
      #kiosk-bestsellers-rail > button .font-display {
        color: ${txtCol} !important;
      }
      #kiosk-bestsellers-rail > div p, #kiosk-bestsellers-rail > button p {
        color: ${mutedCol} !important;
      }
      #kiosk-bestsellers-rail [data-card-btn] {
        background-color: ${primary} !important;
        color: ${primaryTxt} !important;
      }
      #kiosk-bestsellers-rail span.bg-\\[\\#F59E0B\\],
      #catalog-container .ph-prod-badge {
        background: ${darkCard ? 'rgba(15,17,21,0.90)' : 'rgba(255,255,255,0.94)'} !important;
        color: ${darkCard ? '#FFFFFF' : '#111827'} !important;
        border: 1px solid ${darkCard ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.14)'} !important;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.18) !important;
      }
      #catalog-container .ph-prod-badge-primary {
        background: ${primary} !important;
        color: ${primaryTxt} !important;
        border: none !important;
      }
      #catalog-container .ph-allergen-pill {
        background: ${cardSubSurface} !important;
        color: ${mutedCol} !important;
        border-color: ${cardBorderSmart} !important;
      }

      /* =========================================================================
         COHÉRENCE TOTALE : VARIANTES, MODALES, TIROIR PANIER, UPSELL & PAIEMENT
         ========================================================================= */
      #modal-cart-drawer > div,
      #modal-payment-method > div,
      #modal-confirm > div,
      #modal-inactivity > div,
      #modal-unified-wizard > div,
      #modal-custom > div,
      #modal-side > div,
      #modal-panuozzo > div,
      #modal-milkshake > div,
      #modal-formula > div,
      #payment-processing-box,
      #payment-qr-box {
        background: ${cardBg} !important;
        color: ${txtCol} !important;
        border: 1px solid ${cardBorderSmart} !important;
        border-radius: ${modalStyle === 'sharp' ? '10px' : (modalStyle === 'sheet' ? '0px' : '24px')} !important;
        ${modalStyle === 'sheet' ? 'max-width: 680px !important; height: 92vh !important;' : ''}
      }
      #modal-cart-drawer > div > div:first-child,
      #modal-cart-drawer > div > div:last-child,
      #modal-cart-drawer #kiosk-cart-upsell,
      #modal-unified-wizard > div > div:first-child,
      #modal-unified-wizard #kwiz-footer,
      #modal-custom > div > div:first-child,
      #modal-custom > div > div:last-child,
      #modal-side > div > div:first-child,
      #modal-panuozzo > div > div:first-child,
      #modal-milkshake > div > div:first-child,
      #modal-formula > div > div:first-child,
      #modal-formula > div > div:last-child {
        background: ${cardBg} !important;
        color: ${txtCol} !important;
        border-color: ${cardBorderSmart} !important;
      }
      #modal-unified-wizard #kwiz-prog {
        background: ${cardSubSurface} !important;
        border-color: ${cardBorderSmart} !important;
      }
      #modal-unified-wizard #kwiz-bar,
      #modal-custom #custom-progress-fill,
      #modal-inactivity #inactivity-bar {
        background-color: ${primary} !important;
      }
      #modal-cart-drawer h2, #modal-cart-drawer h3, #modal-cart-drawer #drawer-cart-sum,
      #modal-upsell h2, #modal-upsell h3, #modal-upsell h4,
      #modal-payment-method h2, #modal-payment-method h3,
      #modal-confirm h2, #modal-confirm h3,
      #modal-inactivity h3,
      #modal-unified-wizard h2, #modal-unified-wizard h3, #modal-unified-wizard h4,
      #modal-custom h3, #modal-side h3, #modal-panuozzo h3, #modal-milkshake h3, #modal-formula h3,
      #modal-side label, #modal-panuozzo label, #modal-milkshake label,
      #payment-processing-box h3, #payment-qr-box h3 {
        color: ${txtCol} !important;
      }
      #modal-confirm p, #modal-inactivity p, #modal-unified-wizard #kwiz-sub, #modal-unified-wizard p,
      #modal-cart-drawer p, #modal-upsell p, #modal-payment-method p, #modal-formula p,
      #payment-processing-box p, #payment-qr-box #qr-service-badge {
        color: ${mutedCol} !important;
      }
      #modal-cart-drawer .text-\\[\\#D62828\\],
      #modal-custom #custom-live-price,
      #modal-side #side-live-price,
      #modal-panuozzo #pan-live-price,
      #modal-milkshake #ms-live-price,
      #modal-formula #formula-live-price,
      #modal-payment-method #method-total-amount,
      #payment-processing-box #payment-amount,
      #payment-qr-box #qr-order-number,
      #modal-upsell #upsell-live-total {
        color: ${priceCol} !important;
      }
      #modal-custom #custom-step-badge,
      #modal-side span.bg-\\[\\#FEF2F2\\],
      #modal-panuozzo span.bg-\\[\\#FEF2F2\\],
      #modal-milkshake span.bg-\\[\\#FEF2F2\\],
      #modal-formula span.bg-\\[\\#FEF3C7\\],
      #modal-payment-method span.bg-\\[\\#FEF2F2\\],
      #modal-upsell span.bg-\\[\\#FEF3C7\\] {
        background: ${cardSubSurface} !important;
        color: ${txtCol} !important;
        border: 1px solid ${cardBorderSmart} !important;
      }
      #modal-unified-wizard [data-kiosk-act="close-kwiz"],
      #modal-unified-wizard #kwiz-top-back,
      #modal-unified-wizard #kwiz-prev,
      #modal-confirm [data-kiosk-act="close-confirm"],
      #modal-cart-drawer [data-kiosk-act="close-drawer"],
      #modal-custom [data-kiosk-act="close-custom"],
      #modal-custom #custom-prev-btn,
      #modal-side [data-kiosk-act="close-side"],
      #modal-panuozzo [data-kiosk-act="close-panuozzo"],
      #modal-milkshake [data-kiosk-act="close-milkshake"],
      #modal-formula [data-kiosk-act="close-formula"],
      #modal-formula #formula-prev-btn,
      #modal-upsell [data-kiosk-act="close-upsell"],
      #modal-upsell [data-kiosk-act="go-payment"]:not(#upsell-pay-cta) {
        background: ${cardSubSurface} !important;
        color: ${txtCol} !important;
        border: 1px solid ${cardBorderSmart} !important;
      }

      /* VARIANTES & OPTIONS INTERNES (#kwiz-body, #custom-step-body, #formula-step-content) */
      #kwiz-body .text-\\[\\#334155\\],
      #kwiz-body .text-\\[\\#475569\\],
      #kwiz-body .text-\\[\\#D62828\\],
      #kwiz-steps {
        color: ${mutedCol} !important;
      }
      #kwiz-body .text-\\[\\#1A1A1A\\],
      #custom-step-body .text-\\[\\#1A1A1A\\],
      #formula-step-content .text-\\[\\#1A1A1A\\] {
        color: ${txtCol} !important;
      }
      #kwiz-body button[data-kiosk-act],
      #custom-step-body button[data-kiosk-act],
      #formula-step-content button[data-kiosk-act],
      #modal-side button[data-kiosk-act]:not([data-kiosk-act="confirm-side"]):not([data-kiosk-act="close-side"]),
      #modal-panuozzo button[data-kiosk-act]:not([data-kiosk-act="confirm-panuozzo"]):not([data-kiosk-act="close-panuozzo"]),
      #modal-milkshake button[data-kiosk-act]:not([data-kiosk-act="confirm-milkshake"]):not([data-kiosk-act="close-milkshake"]) {
        background: ${cardSubSurface} !important;
        color: ${txtCol} !important;
        border-color: ${cardBorderSmart} !important;
      }
      #kwiz-body button[data-kiosk-act] .font-display,
      #kwiz-body button[data-kiosk-act] div,
      #kwiz-body button[data-kiosk-act] span,
      #custom-step-body button[data-kiosk-act] *,
      #formula-step-content button[data-kiosk-act] * {
        color: inherit !important;
      }
      #kwiz-body button[data-kiosk-act].bg-\\[\\#1A1A1A\\],
      #kwiz-body button[data-kiosk-act].bg-\\[\\#D62828\\],
      #kwiz-body button[data-kiosk-act].bg-\\[\\#F0FDF4\\],
      #custom-step-body button[data-kiosk-act].bg-\\[\\#1A1A1A\\],
      #custom-step-body button[data-kiosk-act].bg-\\[\\#D62828\\],
      #formula-step-content button[data-kiosk-act].bg-\\[\\#1A1A1A\\],
      #formula-step-content button[data-kiosk-act].bg-\\[\\#D62828\\],
      #formula-step-content button[data-kiosk-act].bg-\\[\\#F0FDF4\\] {
        background: ${primary} !important;
        color: ${primaryTxt} !important;
        border-color: ${primary} !important;
        box-shadow: 0 8px 20px rgba(15, 23, 42, 0.14) !important;
      }
      #formula-step-content button[data-kiosk-act].bg-\\[\\#1A1A1A\\] *,
      #formula-step-content button[data-kiosk-act].bg-\\[\\#D62828\\] *,
      #formula-step-content button[data-kiosk-act].bg-\\[\\#F0FDF4\\] *,
      #custom-step-body button[data-kiosk-act].bg-\\[\\#1A1A1A\\] *,
      #custom-step-body button[data-kiosk-act].bg-\\[\\#D62828\\] * {
        color: ${primaryTxt} !important;
      }
      #checkout-btn, #drawer-checkout-btn {
        background-color: ${checkoutBtnCol} !important;
        color: ${checkoutBtnTxt} !important;
      }
      #checkout-btn *, #drawer-checkout-btn * {
        color: ${checkoutBtnTxt} !important;
      }
      #kwiz-body button[data-kiosk-act].bg-\\[\\#1A1A1A\\] span.rounded-full,
      #kwiz-body button[data-kiosk-act].bg-\\[\\#F0FDF4\\] span.ph-check-pop {
        border-color: ${primaryTxt} !important;
        color: ${primaryTxt} !important;
      }
      #kwiz-body button[data-kiosk-act]:not(.bg-\\[\\#1A1A1A\\]):not(.bg-\\[\\#D62828\\]):not(.bg-\\[\\#F0FDF4\\]) span.rounded-full {
        border-color: ${priceCol} !important;
        color: ${priceCol} !important;
      }
      #kwiz-body .bg-\\[\\#F8FAFC\\], #kwiz-body .bg-\\[\\#FFFFFF\\], #kwiz-body .bg-\\[\\#FEF2F2\\], #kwiz-body .bg-\\[\\#FFF7ED\\] {
        background: ${cardSubSurface} !important;
        border-color: ${cardBorderSmart} !important;
        color: ${txtCol} !important;
      }
      #kwiz-body input, #modal-panuozzo input, #modal-cart-drawer input, #modal-cart-drawer select,
      #modal-payment-method input, #modal-payment-method select {
        background: ${cardSubSurface} !important;
        color: ${txtCol} !important;
        border-color: ${cardBorderSmart} !important;
      }
      #kwiz-body input::placeholder, #modal-cart-drawer input::placeholder, #modal-payment-method input::placeholder {
        color: ${mutedCol} !important;
      }

      /* TIROIR PANIER INTERNE */
      #modal-cart-drawer #cart-box {
        background: ${cardBg} !important;
        color: ${txtCol} !important;
      }
      #modal-cart-drawer #cart-box li, #modal-cart-drawer #cart-box > * {
        border-color: ${cardBorderSmart} !important;
        color: ${txtCol} !important;
      }
      #modal-cart-drawer #cart-box .text-\\[\\#1A1A1A\\] { color: ${txtCol} !important; }
      #modal-cart-drawer #cart-box .text-\\[\\#334155\\], #modal-cart-drawer #cart-box .text-\\[\\#6B7280\\] { color: ${mutedCol} !important; }
      #modal-cart-drawer #cart-box button {
        background: ${cardSubSurface} !important;
        color: ${txtCol} !important;
        border: 1px solid ${cardBorderSmart} !important;
      }
      #modal-cart-drawer #cart-clear-btn {
        background: ${cardSubSurface} !important;
        color: ${txtCol} !important;
        border: 1px solid ${cardBorderSmart} !important;
      }
      #modal-cart-drawer #cart-menu-promo {
        background: ${cardSubSurface} !important;
        border: 1px solid ${cardBorderSmart} !important;
      }
      #modal-cart-drawer #cart-menu-promo span { color: ${txtCol} !important; }
      #modal-cart-drawer [data-kiosk-act="apply-promo"],
      #modal-cart-drawer [data-kiosk-act="check-loyalty"],
      #modal-cart-drawer [data-kiosk-act="drawer-solo-builder"],
      #modal-payment-method [data-kiosk-act="apply-promo-pay"],
      #modal-payment-method [data-kiosk-act="check-loyalty-pay"] {
        background: ${primary} !important;
        color: ${primaryTxt} !important;
      }
      #modal-cart-drawer #drawer-cart-sum { color: ${txtCol} !important; }

      /* ÉCRAN UPSELL PLEIN CADRE */
      #modal-upsell {
        background: ${bgCol} !important;
        color: ${bgTxtCol} !important;
      }
      #modal-upsell > header, #modal-upsell > footer {
        background: ${cardBg} !important;
        color: ${txtCol} !important;
        border-color: ${cardBorderSmart} !important;
      }
      #modal-upsell #upsell-items-grid > div,
      #modal-upsell #upsell-items-grid > button {
        background: ${cardBg} !important;
        color: ${txtCol} !important;
        border: 1px solid ${cardBorderSmart} !important;
      }
      #modal-upsell #upsell-pay-cta {
        background: ${checkoutBtnCol} !important;
        color: ${checkoutBtnTxt} !important;
        box-shadow: 0 12px 28px rgba(15, 23, 42, 0.16) !important;
        animation: none !important;
      }

      /* ÉCRANS PAIEMENT & CONFIRMATION QR */
      #modal-payment-method [data-method="kiosk_nfc"] {
        background: ${primary} !important;
        color: ${primaryTxt} !important;
        box-shadow: 0 14px 32px rgba(15, 23, 42, 0.18) !important;
      }
      #modal-payment-method #kiosk-pay-counter-btn {
        background: ${cardSubSurface} !important;
        color: ${txtCol} !important;
        border-color: ${cardBorderSmart} !important;
      }
      #modal-payment-method #kiosk-pay-counter-btn > div:first-child,
      #payment-processing-box #nfc-icon {
        background: ${cardBg} !important;
        color: ${priceCol} !important;
        border: 1px solid ${cardBorderSmart} !important;
      }
      #modal-payment-method details {
        background: ${cardSubSurface} !important;
        border-color: ${cardBorderSmart} !important;
        color: ${txtCol} !important;
      }
      #modal-payment-method details summary,
      #modal-payment-method [data-kiosk-act="close-paymethod"] {
        color: ${txtCol} !important;
      }
      #payment-qr-box #qr-instruction-banner,
      #payment-qr-box #qr-order-recap,
      #payment-qr-box #qr-track-link {
        background: ${cardSubSurface} !important;
        color: ${txtCol} !important;
        border: 1px solid ${cardBorderSmart} !important;
      }
      #payment-qr-box #payment-qrcode {
        background: #FFFFFF !important;
      }
      #payment-qr-box [data-kiosk-act="print-receipt"] {
        background: ${cardSubSurface} !important;
        color: ${txtCol} !important;
        border: 1px solid ${cardBorderSmart} !important;
      }
      #payment-qr-box [data-kiosk-act="reset-after-pay"],
      #modal-side [data-kiosk-act="confirm-side"],
      #modal-panuozzo [data-kiosk-act="confirm-panuozzo"],
      #modal-milkshake [data-kiosk-act="confirm-milkshake"],
      #modal-confirm #confirm-modal-ok,
      #modal-inactivity [data-kiosk-act="dismiss-inactivity"] {
        background: ${primary} !important;
        color: ${primaryTxt} !important;
      }

      /* EN-TÊTE */
      #kiosk-app > header {
        min-height: ${headH}px !important;
        padding-top: ${headStyle === 'compact' ? '6px' : '10px'} !important;
        padding-bottom: ${headStyle === 'compact' ? '6px' : '10px'} !important;
        background-color: ${headBg} !important;
        color: ${headTxt} !important;
        border-color: ${headBorder} !important;
      }
      #kiosk-app > header [data-kiosk-act="req-back-splash"] {
        background: ${headSurface} !important;
        color: ${headTxt} !important;
        border: 1px solid ${headBorder} !important;
      }
      #kiosk-app > header [data-kiosk-act="req-back-splash"]:hover {
        background: ${headSurfaceHover} !important;
      }
      #kiosk-app > header [data-kiosk-act="req-back-splash"] svg {
        color: ${headTxt} !important;
      }
      #kiosk-app > header #store-title {
        color: ${headTxt} !important;
      }
      #kiosk-app > header .text-left > div:not(#store-title) {
        color: ${headMuted} !important;
      }
      #kiosk-app > header #btn-dine, #kiosk-app > header #btn-take {
        color: ${headMuted} !important;
      }
      #kiosk-app > header #btn-dine.shadow-sm, #kiosk-app > header #btn-take.shadow-sm,
      #kiosk-app > header #btn-dine.bg-\\[\\#FFFFFF\\], #kiosk-app > header #btn-take.bg-\\[\\#FFFFFF\\] {
        background: #FFFFFF !important;
        color: #0F172A !important;
      }
      #kiosk-app > header .flex.p-1.rounded-2xl {
        background: ${headSurface} !important;
        border: 1px solid ${headBorder} !important;
      }
      #kiosk-app > header #badge-type {
        background: ${headSurface} !important;
        color: ${headTxt} !important;
        border: 1px solid ${headBorder} !important;
      }

      /* DOCK PANIER BAS */
      #bottom-cart-bar {
        background-color: ${dockBg} !important;
        color: ${dockTxt} !important;
        border-color: ${dockBorder} !important;
        ${dockStyle === 'floating' ? 'margin: 0 16px 14px 16px !important; border-radius: 22px !important; border: 1px solid ' + dockBorder + ' !important; box-shadow: 0 14px 36px rgba(15,23,42,0.16) !important;' : ''}
        ${dockStyle === 'pill' ? 'margin: 0 18px 14px 18px !important; border-radius: 999px !important; padding-left: 24px !important; padding-right: 16px !important; border: 1.5px solid ' + dockBorder + ' !important;' : ''}
        ${dockStyle === 'minimal' ? 'box-shadow: none !important; border-top: 1px solid ' + dockBorder + ' !important;' : ''}
      }
      #bottom-cart-bar #cart-sum {
        color: ${dockTxt} !important;
      }
      #bottom-cart-bar #bottom-cart-items-label, #bottom-cart-bar #ph-kiosk-pay-badges {
        color: ${dockMuted} !important;
      }
      #bottom-cart-bar #cart-fab-btn {
        background-color: ${primary} !important;
        color: ${primaryTxt} !important;
        border: none !important;
      }
      #bottom-cart-bar #cart-fab-btn svg {
        color: ${primaryTxt} !important;
      }
      #bottom-cart-bar [data-kiosk-act="open-drawer"]:not(#cart-fab-btn) {
        background: ${dockSurface} !important;
        color: ${dockTxt} !important;
        border: 1px solid ${dockBorder} !important;
      }

      #catalog-main {
        background-color: ${bgCol} !important;
        color: ${bgTxtCol} !important;
        position: relative;
      }
      ${/^https?:\/\//i.test(bgImg) ? `
        #catalog-main::before {
          content: ''; position: fixed; inset: 0; pointer-events: none; z-index: 0;
          background-image: url('${bgImg.replace(/'/g, '')}');
          background-size: cover; background-position: center; opacity: ${bgImgOp.toFixed(2)};
        }
        #catalog-main > * { position: relative; z-index: 1; }
      ` : ''}
      ${m.kioskShowHeaderBrandName === false ? '#kiosk-app > header #store-title { display: none !important; }' : ''}
      ${m.kioskShowHeaderHomeBtn === false ? '#kiosk-app > header [data-kiosk-act="show-splash"] { display: none !important; }' : ''}
      ${m.kioskShowHeaderResetBtn === false ? '#ph-cancel-all-btn { display: none !important; }' : ''}
      ${m.kioskEnablePromoCode !== true ? '#kiosk-promo-input, #pay-promo-input, [data-kiosk-act="apply-promo"], [data-kiosk-act="apply-promo-pay"] { display: none !important; }' : ''}
      ${m.kioskEnableLoyaltyInput === false ? '#kiosk-loyalty-phone, #pay-loyalty-phone { display: none !important; }' : ''}
      ${m.kioskEnableSlotPicker !== true ? '#kiosk-slot-select, #pay-slot-select { display: none !important; }' : ''}
      ${m.kioskShowCalories === false ? '[data-kcal], .ph-kcal-badge { display: none !important; }' : ''}
      ${m.kioskShowPrepTime === false ? '#kiosk-eta-badge, #attract-eta-pill, [data-prep-time] { display: none !important; }' : ''}
      ${m.kioskFeatureFirstItem ? '#catalog-container > div:first-child { grid-column: span 2 / span 2 !important; }' : ''}
      ${m.kioskAddBtnFullWidth === false ? '#catalog-container [data-card-btn] { width: auto !important; padding-left: 16px !important; padding-right: 16px !important; margin-left: auto !important; }' : ''}
      ${m.kioskShowHeaderWaitTime === false ? '#kiosk-eta-badge { display: none !important; }' : ''}
      ${m.kioskShowStarRating === false ? '#kiosk-bestsellers-rail [data-rating], #kiosk-bestsellers-rail .ph-star-rating { display: none !important; }' : ''}
      #catalog-container > div h3 { font-size: ${prodTitleSz} !important; }
      #catalog-container [data-pop-badge], #catalog-container .ph-card-pop-badge { background: ${badgeCol} !important; color: ${badgeColTxt} !important; }
      #modal-cart-drawer img { border-radius: ${cartThumbRad} !important; }
      #checkout-btn, #drawer-checkout-btn { background-color: ${checkoutBtnCol} !important; color: ${checkoutBtnTxt} !important; }
      #kwiz-next, #custom-next-btn, #formula-next-btn { background-color: ${wizardBtnCol} !important; color: ${wizardBtnTxt} !important; }
      ${m.kioskShowWizardProgress === false ? '#kwiz-prog, #custom-progress-fill { display: none !important; }' : ''}
      ${m.kioskShowWizardImage === false ? '#kwiz-img { display: none !important; }' : ''}
      ${m.kioskShowCartClearBtn === false ? '#cart-clear-btn { display: none !important; }' : ''}
      ${m.kioskShowTrackQrOnConfirm === false ? '#qr-track-link { display: none !important; }' : ''}
      ${attractTxtCol ? `#kiosk-attract-headline { color: ${attractTxtCol} !important; }` : ''}
      #kiosk-attract-headline { font-size: ${attractTitleSz} !important; }

      /* ÉCRAN SERVICE */
      #service-mode-screen #svc-card-dine, #service-mode-screen #svc-card-take {
        background-color: ${svcCardBg} !important;
        color: ${svcCardTxt} !important;
        border-radius: ${svcRad}px !important;
        border: 2px solid ${svcAccent}33 !important;
      }
      #service-mode-screen #svc-card-dine:hover, #service-mode-screen #svc-card-take:hover {
        border-color: ${svcAccent} !important;
      }
      #service-mode-screen #svc-card-dine .font-display, #service-mode-screen #svc-card-take .font-display {
        color: ${svcCardTxt} !important;
      }
      #service-mode-screen #svc-card-dine span.text-sm, #service-mode-screen #svc-card-take span.text-sm {
        color: ${svcCardMuted} !important;
      }
      #service-mode-screen [data-kiosk-act="show-splash"],
      #service-mode-screen [data-kiosk-act="toggle-pmr"] {
        background: ${cardBg} !important;
        color: ${txtCol} !important;
        border-color: ${cardBorderSmart} !important;
      }
      #service-mode-screen > div:last-child {
        color: ${mutedBgCol} !important;
      }
      #service-mode-screen .grid {
        ${svcLayout === 'list-large' ? 'grid-template-columns: 1fr !important; max-width: 620px !important;' : ''}
        ${svcLayout === 'split-vertical' ? 'max-width: 100% !important; gap: 16px !important;' : ''}
      }
      ${svcLayout === 'list-large' ? `
        #svc-card-dine, #svc-card-take { flex-direction: row !important; text-align: left !important; padding: 24px 28px !important; justify-content: flex-start !important; }
        #svc-card-dine > div:first-of-type, #svc-card-take > div:first-of-type { width: 72px !important; height: 72px !important; flex-shrink: 0; }
      ` : ''}
      ${m.kioskShowServiceIcons === false ? '#svc-card-dine > div:first-of-type, #svc-card-take > div:first-of-type { display: none !important; }' : ''}

      /* BOUTONS & ACCENTS */
      @keyframes phStudioCtaPulse {
        0%, 100% { transform: scale(1); box-shadow: 0 14px 32px rgba(15, 23, 42, 0.16); }
        50% { transform: scale(1.014); box-shadow: 0 18px 40px rgba(15, 23, 42, 0.22); }
      }
      #splash-screen [data-wl-logo], #service-mode-screen [data-wl-logo] {
        background-color: ${primary} !important;
        color: ${primaryTxt} !important;
        box-shadow: 0 10px 24px rgba(15, 23, 42, 0.14) !important;
        border: 1px solid rgba(255, 255, 255, 0.16) !important;
      }
      #splash-screen .ph-cta-pulse {
        ${ctaCss}
        border-radius: ${btnR}px !important;
        border: ${ctaStyle === 'outline' ? `2.5px solid ${primary}` : (ctaStyle === 'glass' ? '1.5px solid rgba(255,255,255,0.40)' : 'none')} !important;
        box-shadow: 0 14px 32px rgba(15, 23, 42, 0.16) !important;
        animation: ${ctaAnim === 'none' ? 'none' : 'phStudioCtaPulse 3.2s cubic-bezier(0.22, 1, 0.36, 1) infinite'} !important;
      }
      #kiosk-app button.btn-press, #cart-count-badge, #catalog-container [data-card-btn]:not(.bg-\\[\\#F3F4F6\\]) {
        background-color: ${primary} !important;
        color: ${primaryTxt} !important;
        border-radius: ${btnR}px !important;
      }
      #cat-active-pill {
        background-color: ${activeCatBg} !important;
        color: ${activeCatTxt} !important;
        border-radius: ${catRadius}px !important;
      }
      #kiosk-app #checkout-btn { border-radius: ${btnR}px !important; }

      /* NAVIGATION CATÉGORIES */
      #kiosk-app > .flex-1.flex { flex-direction: ${navPos === 'top' ? 'column' : 'row'} !important; }
      #category-sidebar {
        width: ${navPos === 'top' ? '100%' : sideW + 'px'} !important;
        min-width: ${navPos === 'top' ? '100%' : sideW + 'px'} !important;
        height: ${navPos === 'top' ? 'auto' : '100%'} !important;
        background: ${sideBg} !important;
        color: ${sideTxt} !important;
        border-right: ${navPos === 'top' ? 'none' : '1px solid ' + sideBorder} !important;
        border-bottom: ${navPos === 'top' ? '1px solid ' + sideBorder : 'none'} !important;
      }
      #category-sidebar > div:last-child {
        background: ${sideBg} !important;
        border-top-color: ${sideBorder} !important;
        ${navPos === 'top' ? 'display: none !important;' : ''}
      }
      #category-sidebar #btn-pmr-toggle {
        background: ${sideSurface} !important;
        color: ${sideTxt} !important;
        border-color: ${sideBorder} !important;
      }
      #category-sidebar-list {
        flex-direction: ${navPos === 'top' ? 'row' : 'column'} !important;
        overflow-x: ${navPos === 'top' ? 'auto' : 'visible'} !important;
        gap: ${catGap}px !important;
      }
      #category-sidebar .cat-pill {
        color: ${sideTxt} !important;
        border-radius: ${catRadius}px !important;
        min-height: ${navPos === 'top' ? '48px' : '68px'} !important;
        flex-shrink: 0;
      }
      #category-sidebar .cat-pill span {
        color: inherit !important;
      }
      ${!showCatThumbs ? '#category-sidebar [data-cat-thumb] { display: none !important; }' : ''}
      #category-sidebar [data-cat-thumb] {
        width: ${catThumbSize} !important;
        height: ${catThumbSize} !important;
        background: ${sideSurface} !important;
        border-radius: ${thumbStyle === 'circle' ? '999px' : (thumbStyle === 'clean' ? '0px' : '10px')} !important;
        ${thumbStyle === 'clean' ? 'background: transparent !important; border: none !important;' : ''}
      }
      #category-sidebar .cat-pill.is-active {
        color: ${activeCatTxt} !important;
        ${navPos === 'top' ? `background: ${activeCatBg} !important;` : ''}
      }
      #category-sidebar .cat-pill.is-active [data-cat-thumb] {
        background: rgba(255,255,255,0.22) !important;
      }
      #category-sidebar .cat-pill:not(.is-active):hover {
        background: ${darkSide ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.05)'} !important;
      }
      ${navPos === 'top' || catStyle !== 'pill-slide' ? '#cat-active-pill { display: none !important; }' : ''}
      ${catStyle === 'blocks' ? `
        #category-sidebar .cat-pill { border: 1.5px solid ${darkSide ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.12)'} !important; background: ${darkSide ? 'rgba(255,255,255,0.06)' : '#FFFFFF'} !important; color: ${sideTxt} !important; }
        #category-sidebar .cat-pill.is-active { background: ${activeCatBg} !important; border-color: ${activeCatBg} !important; color: ${activeCatTxt} !important; }
      ` : ''}
      ${catStyle === 'minimal' ? `
        #category-sidebar .cat-pill { border-bottom: 1px solid ${darkSide ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.08)'} !important; border-radius: 0 !important; color: ${sideTxt} !important; }
        #category-sidebar .cat-pill.is-active { background: transparent !important; color: ${minCatActiveCol} !important; border-left: 4px solid ${minCatActiveCol} !important; }
      ` : ''}

      /* GRILLE & CARTES PRODUITS RÉELLES */
      #catalog-container {
        display: grid !important;
        grid-template-columns: repeat(${cols}, minmax(0, 1fr)) !important;
        gap: ${gap}px !important;
      }
      #catalog-container > div {
        ${cardGlassCss}
        color: ${txtCol} !important;
        border-radius: ${cardR}px !important;
        border: ${cardBorder} !important;
        box-shadow: ${cardShadow} !important;
        padding: ${cardPadVal} !important;
        position: relative;
        transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.22s ease, box-shadow 0.22s ease;
        ${cardOrient === 'horizontal' ? 'display: grid !important; grid-template-columns: 118px 1fr !important; gap: 12px !important; align-items: center !important;' : ''}
      }
      ${cardHover === 'lift' ? '#catalog-container > div:hover { transform: translateY(-4px); box-shadow: 0 18px 36px rgba(15,23,42,0.16) !important; }' : ''}
      ${cardHover === 'scale' ? '#catalog-container > div:hover { transform: scale(1.02); }' : ''}
      ${cardHover === 'border' ? `#catalog-container > div:hover { border-color: ${primary} !important; }` : ''}
      ${cardOrient === 'horizontal' ? '#catalog-container > div > div:first-child { display: contents !important; } #catalog-container > div > div:first-child > div:first-child { width: 118px !important; height: 118px !important; }' : ''}
      #catalog-container > div h3 { color: ${txtCol} !important; }
      #catalog-container > div p { color: ${mutedCol} !important; ${!showDesc ? 'display: none !important;' : ''} }
      #catalog-container > div span.font-display.text-2xl {
        color: ${priceCol} !important;
        ${priceAlign === 'right' ? 'margin-left: auto; text-align: right; display: block;' : ''}
        ${priceBadge === 'pill' ? `background:${primary};color:${primaryTxt} !important;padding:3px 10px;border-radius:8px;display:inline-block;font-size:18px;` : ''}
        ${priceBadge === 'corner' ? `position:absolute;top:10px;right:10px;background:${primary};color:${primaryTxt} !important;padding:4px 10px;border-radius:999px;font-size:14px;box-shadow:0 4px 12px rgba(0,0,0,0.2);` : ''}
      }
      #catalog-container > div [data-card-btn] {
        ${addBtnCss}
        border-radius: ${btnR}px !important;
      }
      #catalog-container > div > div:first-child > div:first-child {
        height: ${photoH}px !important;
        aspect-ratio: auto !important;
        border-radius: ${photoR}px !important;
        overflow: hidden !important;
      }
      #catalog-container > div img {
        object-fit: ${imgFit} !important;
        border-radius: ${photoR}px !important;
        ${imgFit === 'contain' ? 'background: rgba(15,23,42,0.03); padding: 6px;' : ''}
      }
      ${badgeStyle === 'hidden' ? '#catalog-container .ph-card-pop-badge, #catalog-container [data-pop-badge] { display: none !important; }' : ''}
      ${badgeStyle === 'ribbon' ? '#catalog-container [data-pop-badge] { border-radius: 0 8px 8px 0 !important; left: 0 !important; top: 14px !important; }' : ''}
      ${m.kioskShowCardTags === false ? '#catalog-container [data-card-tags], #catalog-container .ph-card-tags { display: none !important; }' : ''}
      ${m.kioskShowCardQtyBadge === false ? '#catalog-container [data-card-qty] { display: none !important; }' : ''}
      ${m.kioskShowAllergens === false ? '[data-allergens], .ph-allergens-list { display: none !important; }' : ''}
      ${m.kioskShowCartTaxBreakdown === false ? '[data-tax-breakdown], .ph-tax-breakdown { display: none !important; }' : ''}

      /* SCÈNE D'ATTENTE */
      #splash-screen > div.bg-gradient-to-b { ${ovCss} }
      ${attractAlign === 'bottom-left' ? '#splash-screen > div:nth-of-type(4) { align-items: flex-start !important; text-align: left !important; justify-content: flex-end !important; padding-bottom: 64px !important; }' : ''}
      ${attractAlign === 'top-center' ? '#splash-screen > div:nth-of-type(4) { justify-content: flex-start !important; padding-top: 96px !important; }' : ''}
      ${kbSpeed === 'off' ? '.attract-slide.is-active img { animation: none !important; }' : (kbSpeed === 'slow' ? '.attract-slide.is-active img { animation-duration: 18s !important; }' : '')}
      ${m.kioskShowAttractDots === false ? '#attract-dots { display: none !important; }' : ''}

      #splash-screen[data-attract-tpl="split-promo"]:not(.hidden) {
        display: grid !important;
        grid-template-columns: 1.1fr 0.9fr;
        grid-template-rows: auto 1fr;
        background: ${bgCol} !important;
        color: ${bgTxtCol} !important;
      }
      #splash-screen[data-attract-tpl="split-promo"]:not(.hidden) #attract-carousel { position: relative !important; grid-column: 1; grid-row: 1 / span 2; height: 100% !important; }
      #splash-screen[data-attract-tpl="split-promo"] > div.bg-gradient-to-b { display: none !important; }
      #splash-screen[data-attract-tpl="split-promo"] > div:nth-of-type(3) { grid-column: 2; grid-row: 1; color: ${bgTxtCol} !important; }
      #splash-screen[data-attract-tpl="split-promo"] > div:nth-of-type(4) { grid-column: 2; grid-row: 2; align-items: flex-start !important; text-align: left !important; justify-content: center !important; color: ${bgTxtCol} !important; }
      #splash-screen[data-attract-tpl="split-promo"] h1,
      #splash-screen[data-attract-tpl="split-promo"] p,
      #splash-screen[data-attract-tpl="split-promo"] [data-wl-brand-name] { color: ${bgTxtCol} !important; text-shadow: none !important; }
      #splash-screen[data-attract-tpl="split-promo"] [data-wl-tagline],
      #splash-screen[data-attract-tpl="split-promo"] p.text-xs { color: ${mutedBgCol} !important; }
      #splash-screen[data-attract-tpl="split-promo"] #attract-dots span { background: ${darkBg ? 'rgba(255,255,255,0.35)' : 'rgba(15,23,42,0.22)'} !important; }
      #splash-screen[data-attract-tpl="split-promo"] #attract-dots span:first-child { background: ${primary} !important; }

      #splash-screen[data-attract-tpl="minimal-brand"] #attract-carousel { opacity: 0.16 !important; filter: blur(10px) scale(1.06); }
      #splash-screen[data-attract-tpl="minimal-brand"] { background: ${bgCol} !important; color: ${bgTxtCol} !important; }
      #splash-screen[data-attract-tpl="minimal-brand"] > div.bg-gradient-to-b { display: none !important; }
      #splash-screen[data-attract-tpl="minimal-brand"] h1,
      #splash-screen[data-attract-tpl="minimal-brand"] p,
      #splash-screen[data-attract-tpl="minimal-brand"] [data-wl-brand-name] { color: ${bgTxtCol} !important; text-shadow: none !important; }
      #splash-screen[data-attract-tpl="minimal-brand"] [data-wl-tagline],
      #splash-screen[data-attract-tpl="minimal-brand"] p.text-xs { color: ${mutedBgCol} !important; }
      #splash-screen[data-attract-tpl="minimal-brand"] #attract-dots span { background: ${darkBg ? 'rgba(255,255,255,0.35)' : 'rgba(15,23,42,0.22)'} !important; }
      #splash-screen[data-attract-tpl="minimal-brand"] #attract-dots span:first-child { background: ${primary} !important; }
      ${ctaStyle === 'outline' ? `
        #splash-screen[data-attract-tpl="split-promo"] .ph-cta-pulse,
        #splash-screen[data-attract-tpl="minimal-brand"] .ph-cta-pulse {
          color: ${contrastRatio(bgCol, primary) >= 3.5 ? primary : bgTxtCol} !important;
          border-color: ${contrastRatio(bgCol, primary) >= 3.5 ? primary : bgTxtCol} !important;
        }
      ` : ''}
      ${ctaStyle === 'glass' ? `
        #splash-screen[data-attract-tpl="split-promo"] .ph-cta-pulse,
        #splash-screen[data-attract-tpl="minimal-brand"] .ph-cta-pulse {
          background: ${darkBg ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.08)'} !important;
          border-color: ${darkBg ? 'rgba(255,255,255,0.35)' : 'rgba(15,23,42,0.22)'} !important;
          color: ${bgTxtCol} !important;
        }
      ` : ''}

      #attract-slide-caption {
        ${promoStyle === 'minimal' ? `background: transparent !important; color: ${promoCol} !important; border-bottom: 2px solid ${promoCol} !important; border-radius: 0 !important;` : ''}
        ${promoStyle === 'card' ? `background: ${cardBg} !important; color: ${txtCol} !important; border: 2px solid ${promoCol} !important; box-shadow: 0 8px 20px rgba(0,0,0,0.12) !important;` : ''}
        ${promoStyle === 'bar' ? `background-color: ${promoCol} !important; color: ${isDarkHex(promoCol) ? '#FFFFFF' : '#111827'} !important;` : ''}
      }

      /* BARRE STUDIO UTILITAIRE */
      .kiosk-studio-bar {
        display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
        padding: 8px 16px;
        background: ${filterBarStyle === 'transparent' ? 'transparent' : (filterBarStyle === 'tinted' ? `${primary}14` : cardBg)};
        color: ${filterBarStyle === 'transparent' ? bgTxtCol : txtCol};
        border-bottom: 1px solid ${borderCol};
      }
      #ph-kiosk-search-wrap {
        background: ${darkCard ? 'rgba(255,255,255,0.09)' : '#FFFFFF'} !important;
        border-color: ${cardBorderSmart} !important;
      }
      #ph-kiosk-search { color: ${txtCol} !important; }
      #ph-kiosk-search::placeholder { color: ${mutedCol} !important; opacity: 0.85; }
      .kiosk-diet-btn {
        padding: 7px 13px; border-radius: ${Math.min(12, btnR)}px; font-size: 12.5px; font-weight: 700;
        border: 1px solid ${cardBorderSmart}; background: ${cardSubSurface};
        color: ${txtCol}; cursor: pointer; transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
      }
      .kiosk-diet-btn.is-active { background: ${primary}; color: ${primaryTxt}; border-color: ${primary}; }
      #ph-help-staff-btn, #ph-svc-help-btn {
        background: ${cardSubSurface} !important;
        color: ${txtCol} !important;
        border: 1px solid ${cardBorderSmart} !important;
      }
      #ph-cancel-all-btn {
        background: ${cardSubSurface} !important;
        color: ${txtCol} !important;
        border: 1px solid ${cardBorderSmart} !important;
      }
      #ph-cancel-all-btn:hover {
        border-color: ${txtCol} !important;
      }
      #ph-splash-lang-bar {
        position: fixed; top: 18px; left: 50%; transform: translateX(-50%); z-index: 52;
        display: flex; gap: 6px; background: rgba(255,255,255,0.94);
        border: 1px solid rgba(15,23,42,0.12); box-shadow: 0 8px 24px rgba(15,23,42,0.10);
        backdrop-filter: blur(8px); padding: 6px; border-radius: 12px;
      }
      .ph-lang-pill { padding: 6px 11px; border-radius: 8px; font-size: 12px; font-weight: 800; color: #475569; background: transparent; border: none; cursor: pointer; }
      .ph-lang-pill.is-active { background: #0F172A; color: #FFFFFF; }

      /* 10 THÈMES ARCHITECTURAUX COMPLETS */
      /* CHANTIER 1 — NEW YORK MARKET (Shake Shack & Sweetgreen Editorial) */
      @keyframes nymCardEnter {
        from { opacity: 0; transform: translateY(10px) scale(0.985); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }
      @keyframes nymIslandBump {
        0% { transform: scale(1); }
        42% { transform: scale(1.032) translateY(-2px); }
        100% { transform: scale(1); }
      }
      @keyframes nymStepperExpand {
        from { transform: scale(0.88); opacity: 0.7; }
        to { transform: scale(1); opacity: 1; }
      }
      body[data-kiosk-theme="poke"] #kiosk-app > header {
        background: rgba(255, 255, 255, 0.92) !important;
        backdrop-filter: blur(20px) saturate(160%) !important;
        -webkit-backdrop-filter: blur(20px) saturate(160%) !important;
        border-bottom: 1px solid rgba(15, 23, 42, 0.06) !important;
        box-shadow: none !important;
      }
      body[data-kiosk-theme="poke"] #category-sidebar {
        background: rgba(255, 255, 255, 0.84) !important;
        backdrop-filter: blur(22px) saturate(165%) !important;
        -webkit-backdrop-filter: blur(22px) saturate(165%) !important;
        border-bottom: 1px solid rgba(15, 23, 42, 0.07) !important;
        padding: 10px 20px !important;
        position: sticky !important;
        top: 0 !important;
        z-index: 28 !important;
      }
      body[data-kiosk-theme="poke"] #category-sidebar .cat-pill {
        border-radius: 14px !important;
        min-height: 46px !important;
        padding: 8px 16px !important;
        border: 1px solid rgba(15, 23, 42, 0.08) !important;
        background: rgba(255, 255, 255, 0.90) !important;
        color: #0F172A !important;
        transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.2s ease, box-shadow 0.2s ease !important;
      }
      body[data-kiosk-theme="poke"] #category-sidebar .cat-pill:active {
        transform: scale(0.95) !important;
      }
      body[data-kiosk-theme="poke"] #category-sidebar .cat-pill.is-active {
        background: ${primary} !important;
        color: ${primaryTxt} !important;
        border-color: ${primary} !important;
        box-shadow: 0 8px 20px rgba(15, 23, 42, 0.14) !important;
      }
      body[data-kiosk-theme="poke"] .kiosk-studio-bar {
        background: transparent !important;
        border-bottom: none !important;
        padding: 12px 24px 4px !important;
      }
      body[data-kiosk-theme="poke"] #catalog-main {
        padding-bottom: 128px !important;
      }
      body[data-kiosk-theme="poke"] #catalog-container > div {
        padding: 0 !important;
        overflow: hidden !important;
        border-radius: ${Math.max(18, cardR)}px !important;
        border: 1px solid rgba(15, 23, 42, 0.06) !important;
        box-shadow: 0 14px 34px rgba(15, 23, 42, 0.06), 0 2px 6px rgba(15, 23, 42, 0.03) !important;
        animation: nymCardEnter 0.22s cubic-bezier(0.22, 1, 0.36, 1) both;
        transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.22s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease !important;
      }
      body[data-kiosk-theme="poke"] #catalog-container > div:active {
        transform: scale(0.978) !important;
      }
      body[data-kiosk-theme="poke"] #catalog-container > div.is-nym-in-cart {
        border: 1.5px solid ${primary} !important;
        box-shadow: 0 16px 36px rgba(5, 150, 105, 0.12), 0 0 0 3px ${primary}1A !important;
      }
      body[data-kiosk-theme="poke"] #catalog-container > div > div:first-child > div:first-child {
        border-radius: 0 !important;
        margin: 0 !important;
      }
      body[data-kiosk-theme="poke"] #catalog-container > div img {
        border-radius: 0 !important;
        transition: transform 0.5s cubic-bezier(0.22, 1, 0.36, 1) !important;
      }
      body[data-kiosk-theme="poke"] #catalog-container > div:hover img {
        transform: scale(1.045) !important;
      }
      body[data-kiosk-theme="poke"] #catalog-container > div > div:first-child > div:nth-child(2) {
        padding: 18px 22px 8px !important;
      }
      body[data-kiosk-theme="poke"] #catalog-container > div > div:last-child {
        padding: 8px 20px 18px 22px !important;
        align-items: center !important;
      }
      body[data-kiosk-theme="poke"] #catalog-container > div h3 {
        letter-spacing: -0.018em !important;
        line-height: 1.25 !important;
      }
      body[data-kiosk-theme="poke"] #catalog-container > div [data-card-btn] {
        display: none !important;
      }
      .ph-nym-stepper {
        display: none;
      }
      body[data-kiosk-theme="poke"] .ph-nym-stepper {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        margin-left: auto;
      }
      .ph-nym-add-circle {
        width: 48px;
        height: 48px;
        border-radius: 999px;
        border: none;
        background: ${addBtnCol};
        color: ${addBtnTxt};
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        box-shadow: 0 8px 20px rgba(15, 23, 42, 0.16);
        transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.16s ease;
      }
      .ph-nym-add-circle:active {
        transform: scale(0.90);
      }
      .ph-nym-qty-pill {
        height: 46px;
        border-radius: 999px;
        background: #0F172A;
        color: #FFFFFF;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 4px;
        box-shadow: 0 10px 24px rgba(15, 23, 42, 0.22);
        animation: nymStepperExpand 0.2s cubic-bezier(0.22, 1, 0.36, 1) both;
      }
      .ph-nym-qty-btn {
        width: 38px;
        height: 38px;
        border-radius: 999px;
        border: none;
        background: rgba(255, 255, 255, 0.14);
        color: #FFFFFF;
        font-size: 19px;
        font-weight: 800;
        line-height: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: background-color 0.15s ease, transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .ph-nym-qty-btn.is-plus {
        background: ${primary};
        color: ${primaryTxt};
      }
      .ph-nym-qty-btn:active {
        transform: scale(0.88);
      }
      .ph-nym-qty-val {
        min-width: 26px;
        text-align: center;
        font-size: 15px;
        font-weight: 800;
        letter-spacing: -0.01em;
      }
      body[data-kiosk-theme="poke"] #bottom-cart-bar {
        position: fixed !important;
        left: 24px !important;
        right: 24px !important;
        bottom: 20px !important;
        margin: 0 !important;
        border-radius: 24px !important;
        background: rgba(17, 24, 21, 0.94) !important;
        color: #FFFFFF !important;
        backdrop-filter: blur(22px) saturate(160%) !important;
        -webkit-backdrop-filter: blur(22px) saturate(160%) !important;
        border: 1px solid rgba(255, 255, 255, 0.14) !important;
        box-shadow: 0 24px 52px rgba(15, 23, 42, 0.30), 0 6px 16px rgba(15, 23, 42, 0.14) !important;
        padding: 14px 18px 14px 24px !important;
        z-index: 42 !important;
      }
      body[data-kiosk-theme="poke"] #bottom-cart-bar #cart-sum,
      body[data-kiosk-theme="poke"] #bottom-cart-bar #bottom-cart-items-label,
      body[data-kiosk-theme="poke"] #bottom-cart-bar #ph-kiosk-pay-badges {
        color: #FFFFFF !important;
      }
      body[data-kiosk-theme="poke"] #bottom-cart-bar [data-kiosk-act="open-drawer"]:not(#cart-fab-btn) {
        background: rgba(255, 255, 255, 0.14) !important;
        color: #FFFFFF !important;
        border: 1px solid rgba(255, 255, 255, 0.20) !important;
      }
      body[data-kiosk-theme="poke"] #bottom-cart-bar.is-nym-bumping {
        animation: nymIslandBump 0.28s cubic-bezier(0.22, 1, 0.36, 1);
      }
      body[data-kiosk-theme="poke"] #splash-screen[data-attract-tpl="split-promo"]:not(.hidden) {
        grid-template-columns: 1.15fr 0.85fr !important;
      }
      body[data-kiosk-theme="poke"] #splash-screen h1 {
        letter-spacing: -0.028em !important;
        line-height: 1.08 !important;
      }
      body[data-kiosk-theme="poke"] #service-mode-screen #svc-card-dine,
      body[data-kiosk-theme="poke"] #service-mode-screen #svc-card-take {
        border: 1px solid rgba(15, 23, 42, 0.06) !important;
        box-shadow: 0 20px 44px rgba(15, 23, 42, 0.07) !important;
        padding: 36px 28px !important;
        transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.22s ease !important;
      }
      body[data-kiosk-theme="poke"] #service-mode-screen #svc-card-dine:active,
      body[data-kiosk-theme="poke"] #service-mode-screen #svc-card-take:active {
        transform: scale(0.97) !important;
      }

      /* CHANTIER 2 — NEXTGEN ORDER WALL (McDonald's NextGen 3-Column Experience) */
      @keyframes ngTraySlideIn {
        from { opacity: 0; transform: translateX(16px); }
        to { opacity: 1; transform: translateX(0); }
      }
      @keyframes ngBadgePulse {
        0% { transform: scale(1); }
        45% { transform: scale(1.16); }
        100% { transform: scale(1); }
      }
      #ph-nextgen-tray {
        display: none;
      }
      @media (min-width: 860px) {
        body[data-kiosk-theme="mcdo"] #ph-nextgen-tray {
          display: flex !important;
          flex-direction: column;
          width: 304px;
          min-width: 304px;
          height: 100%;
          background: #F8FAFC;
          border-left: 1px solid #E5E7EB;
          color: #111827;
          z-index: 25;
          box-shadow: -8px 0 28px rgba(15, 23, 42, 0.03);
        }
        body[data-kiosk-theme="mcdo"] #bottom-cart-bar {
          display: none !important;
        }
      }
      @media (min-width: 1440px) {
        body[data-kiosk-theme="mcdo"] #ph-nextgen-tray {
          width: 344px;
          min-width: 344px;
        }
        body[data-kiosk-theme="mcdo"] #catalog-container {
          grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
        }
      }
      body[data-kiosk-theme="mcdo"] #cat-active-pill {
        display: none !important;
      }
      body[data-kiosk-theme="mcdo"] #category-sidebar {
        background: #F8FAFC !important;
        border-right: 1px solid #E5E7EB !important;
      }
      body[data-kiosk-theme="mcdo"] #category-sidebar .cat-pill {
        background: #FFFFFF !important;
        color: #1F2937 !important;
        border: 1px solid #E5E7EB !important;
        border-radius: 16px !important;
        position: relative !important;
        overflow: hidden !important;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.02) !important;
        transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.2s ease, border-color 0.2s ease !important;
      }
      body[data-kiosk-theme="mcdo"] #category-sidebar .cat-pill:active {
        transform: scale(0.96) !important;
      }
      body[data-kiosk-theme="mcdo"] #category-sidebar .cat-pill.is-active {
        background: #FFFFFF !important;
        color: #111827 !important;
        border-color: ${promoCol} !important;
        box-shadow: 0 10px 24px rgba(15, 23, 42, 0.08) !important;
      }
      body[data-kiosk-theme="mcdo"] #category-sidebar .cat-pill.is-active::before {
        content: '';
        position: absolute;
        left: 0;
        top: 8px;
        bottom: 8px;
        width: 5px;
        border-radius: 0 4px 4px 0;
        background: ${promoCol};
      }
      body[data-kiosk-theme="mcdo"] #catalog-main {
        background: #FFFFFF !important;
      }
      body[data-kiosk-theme="mcdo"] #catalog-container > div {
        background: #FFFFFF !important;
        border: 1px solid #E5E7EB !important;
        box-shadow: 0 6px 18px rgba(15, 23, 42, 0.04) !important;
        transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease, box-shadow 0.2s ease !important;
      }
      body[data-kiosk-theme="mcdo"] #catalog-container > div:active {
        transform: scale(0.976) !important;
      }
      body[data-kiosk-theme="mcdo"] #catalog-container > div > div:first-child > div:first-child {
        background: #F8FAFC !important;
        border-radius: 14px !important;
        padding: 10px !important;
      }
      body[data-kiosk-theme="mcdo"] #catalog-container > div img {
        object-fit: contain !important;
        background: transparent !important;
        transition: transform 0.32s cubic-bezier(0.22, 1, 0.36, 1) !important;
      }
      body[data-kiosk-theme="mcdo"] #catalog-container > div:hover img {
        transform: scale(1.05) !important;
      }
      body[data-kiosk-theme="mcdo"] #catalog-container > div span.font-display.text-2xl {
        background: ${promoCol} !important;
        color: ${bestTextOn(promoCol)} !important;
        padding: 4px 12px !important;
        border-radius: 10px !important;
        font-size: 18px !important;
        font-weight: 900 !important;
        letter-spacing: -0.015em !important;
        display: inline-block !important;
      }
      .ph-ng-tray-head {
        padding: 16px 18px 14px;
        background: #FFFFFF;
        border-bottom: 1px solid #E5E7EB;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .ph-ng-tray-title-wrap {
        display: flex;
        align-items: center;
        gap: 9px;
      }
      .ph-ng-tray-title {
        font-size: 18px;
        font-weight: 900;
        letter-spacing: -0.02em;
        color: #111827;
      }
      .ph-ng-tray-count {
        min-width: 26px;
        height: 26px;
        padding: 0 7px;
        border-radius: 8px;
        background: ${promoCol};
        color: ${bestTextOn(promoCol)};
        font-size: 13px;
        font-weight: 900;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .ph-ng-tray-count.is-pulsing {
        animation: ngBadgePulse 0.26s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .ph-ng-tray-clear {
        border: 1px solid #E5E7EB;
        background: #FFFFFF;
        color: #64748B;
        font-size: 11.5px;
        font-weight: 700;
        padding: 5px 10px;
        border-radius: 8px;
        cursor: pointer;
      }
      .ph-ng-tray-list {
        flex: 1;
        overflow-y: auto;
        padding: 12px 14px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .ph-ng-tray-empty {
        margin: auto 0;
        text-align: center;
        padding: 28px 14px;
        color: #64748B;
      }
      .ph-ng-tray-row {
        background: #FFFFFF;
        border: 1px solid #E5E7EB;
        border-radius: 14px;
        padding: 11px 12px;
        box-shadow: 0 2px 8px rgba(15, 23, 42, 0.03);
        animation: ngTraySlideIn 0.2s cubic-bezier(0.22, 1, 0.36, 1) both;
      }
      .ph-ng-row-top {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 8px;
      }
      .ph-ng-row-name {
        font-size: 13.5px;
        font-weight: 800;
        color: #111827;
        line-height: 1.3;
      }
      .ph-ng-row-price {
        font-size: 13.5px;
        font-weight: 900;
        color: #111827;
        white-space: nowrap;
      }
      .ph-ng-row-ctrl {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 6px;
      }
      .ph-ng-qbtn {
        width: 32px;
        height: 32px;
        border-radius: 9px;
        border: 1px solid #E5E7EB;
        background: #F8FAFC;
        color: #111827;
        font-size: 16px;
        font-weight: 800;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.15s ease;
      }
      .ph-ng-qbtn.is-plus {
        background: ${promoCol};
        border-color: ${promoCol};
        color: ${bestTextOn(promoCol)};
      }
      .ph-ng-qbtn:active {
        transform: scale(0.88);
      }
      .ph-ng-qval {
        min-width: 22px;
        text-align: center;
        font-size: 13.5px;
        font-weight: 900;
        color: #111827;
      }
      .ph-ng-tray-foot {
        padding: 14px 16px 16px;
        background: #FFFFFF;
        border-top: 1px solid #E5E7EB;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .ph-ng-promo-link {
        width: 100%;
        padding: 8px 10px;
        border-radius: 10px;
        border: 1px dashed #CBD5E1;
        background: #F8FAFC;
        color: #334155;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        text-align: center;
      }
      .ph-ng-total-line {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        padding: 2px 2px;
      }
      .ph-ng-total-lbl {
        font-size: 13px;
        font-weight: 800;
        color: #475569;
      }
      .ph-ng-total-val {
        font-size: 26px;
        font-weight: 900;
        letter-spacing: -0.025em;
        color: #111827;
      }
      .ph-ng-pay-btn {
        width: 100%;
        padding: 15px 16px;
        border-radius: 14px;
        border: none;
        font-size: 15px;
        font-weight: 900;
        letter-spacing: 0.01em;
        cursor: pointer;
        background: #E5E7EB;
        color: #9CA3AF;
        transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.2s ease, box-shadow 0.2s ease;
      }
      .ph-ng-pay-btn.is-ready {
        background: #14532D;
        color: #FFFFFF;
        box-shadow: 0 10px 24px rgba(20, 83, 45, 0.24);
      }
      .ph-ng-pay-btn:active {
        transform: scale(0.97);
      }
      /* CHANTIER 3 — TOKYO SHOKUKEN GRID (Ichiran & Matsuya Vending Matrix) */
      @keyframes tkBadgePop {
        0% { transform: scale(0.65); opacity: 0; }
        70% { transform: scale(1.12); opacity: 1; }
        100% { transform: scale(1); opacity: 1; }
      }
      @keyframes tkChipIn {
        from { opacity: 0; transform: translateY(6px) scale(0.94); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }
      @keyframes shokukenFlash {
        0% { box-shadow: 0 0 0 0 rgba(212, 175, 55, 0.55); }
        100% { box-shadow: 0 0 0 10px rgba(212, 175, 55, 0); }
      }
      body[data-kiosk-theme="izakaya"] #kiosk-app > header {
        background: #0B0C0F !important;
        color: #F4F4F5 !important;
        border-bottom: 1px solid rgba(201, 169, 98, 0.22) !important;
      }
      body[data-kiosk-theme="izakaya"] #kiosk-app > header [data-kiosk-act="req-back-splash"],
      body[data-kiosk-theme="izakaya"] #kiosk-app > header #badge-type {
        background: rgba(255, 255, 255, 0.08) !important;
        color: #F4F4F5 !important;
        border-color: rgba(255, 255, 255, 0.14) !important;
      }
      body[data-kiosk-theme="izakaya"] #bottom-cart-bar [data-kiosk-act="open-drawer"]:not(#cart-fab-btn) {
        background: rgba(255, 255, 255, 0.09) !important;
        color: #F4F4F5 !important;
        border: 1px solid rgba(255, 255, 255, 0.14) !important;
      }
      body[data-kiosk-theme="izakaya"] #category-sidebar {
        background: #0F1115 !important;
        border-bottom: 1px solid rgba(255, 255, 255, 0.07) !important;
        padding: 0 14px !important;
      }
      body[data-kiosk-theme="izakaya"] #category-sidebar-list {
        gap: 0 !important;
      }
      body[data-kiosk-theme="izakaya"] #category-sidebar .cat-pill {
        border-radius: 0 !important;
        border: none !important;
        border-right: 1px solid rgba(255, 255, 255, 0.06) !important;
        border-bottom: 3px solid transparent !important;
        background: transparent !important;
        color: #CBD5E1 !important;
        padding: 12px 18px !important;
        min-height: 52px !important;
        transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease !important;
      }
      body[data-kiosk-theme="izakaya"] #category-sidebar .cat-pill.is-active {
        background: rgba(212, 175, 55, 0.12) !important;
        color: #F8FAFC !important;
        border-left: none !important;
        border-bottom: 3px solid ${primary} !important;
      }
      body[data-kiosk-theme="izakaya"] #catalog-main {
        background: #0B0C0F !important;
      }
      @media (max-width: 899px) {
        body[data-kiosk-theme="izakaya"] #catalog-container {
          grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
        }
      }
      body[data-kiosk-theme="izakaya"] #catalog-container > div {
        padding: 0 !important;
        background: #14161B !important;
        border: 1px solid rgba(255, 255, 255, 0.09) !important;
        border-radius: 10px !important;
        overflow: hidden !important;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.07), 0 6px 18px rgba(0, 0, 0, 0.34) !important;
        transition: transform 0.11s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.16s ease, box-shadow 0.16s ease !important;
      }
      body[data-kiosk-theme="izakaya"] #catalog-container > div:active {
        transform: translateY(2px) scale(0.982) !important;
      }
      body[data-kiosk-theme="izakaya"] #catalog-container > div.is-tk-active {
        border: 1.5px solid ${primary} !important;
        box-shadow: 0 0 0 2px rgba(212, 175, 55, 0.22), 0 10px 24px rgba(0, 0, 0, 0.35) !important;
      }
      body[data-kiosk-theme="izakaya"] #catalog-container > div.is-tk-flash {
        animation: shokukenFlash 0.36s cubic-bezier(0.22, 1, 0.36, 1);
      }
      body[data-kiosk-theme="izakaya"] #catalog-container > div > div:first-child > div:first-child {
        border-radius: 0 !important;
      }
      body[data-kiosk-theme="izakaya"] #catalog-container > div img {
        border-radius: 0 !important;
      }
      body[data-kiosk-theme="izakaya"] #catalog-container > div > div:first-child > div:nth-child(2) {
        padding: 10px 11px 4px !important;
      }
      body[data-kiosk-theme="izakaya"] #catalog-container > div h3 {
        font-size: 13.5px !important;
        font-weight: 700 !important;
        line-height: 1.25 !important;
        display: -webkit-box;
        -webkit-line-clamp: 1;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      body[data-kiosk-theme="izakaya"] #catalog-container > div p,
      body[data-kiosk-theme="izakaya"] #catalog-container > div [data-card-btn] {
        display: none !important;
      }
      body[data-kiosk-theme="izakaya"] #catalog-container > div > div:last-child {
        padding: 4px 11px 11px !important;
        justify-content: flex-end !important;
      }
      body[data-kiosk-theme="izakaya"] #catalog-container > div span.font-display.text-2xl {
        border: 1px solid rgba(201, 169, 98, 0.36) !important;
        background: rgba(201, 169, 98, 0.10) !important;
        color: #E2CFA0 !important;
        padding: 2px 9px !important;
        border-radius: 6px !important;
        font-size: 14.5px !important;
        font-weight: 800 !important;
        letter-spacing: -0.01em !important;
        display: inline-block !important;
      }
      .ph-tk-code {
        position: absolute;
        top: 8px;
        left: 8px;
        z-index: 6;
        background: rgba(18, 19, 22, 0.90);
        color: ${primary};
        border: 1px solid rgba(212, 175, 55, 0.45);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 11.5px;
        font-weight: 800;
        padding: 2px 7px;
        border-radius: 5px;
        letter-spacing: 0.04em;
        pointer-events: none;
      }
      .ph-tk-qty-wrap {
        position: absolute;
        top: 8px;
        right: 8px;
        z-index: 7;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        background: ${primary};
        color: ${primaryTxt};
        border-radius: 7px;
        padding: 2px 4px 2px 7px;
        font-size: 12px;
        font-weight: 900;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
        animation: tkBadgePop 0.18s cubic-bezier(0.22, 1, 0.36, 1) both;
      }
      .ph-tk-qty-minus {
        width: 22px;
        height: 22px;
        border-radius: 5px;
        border: none;
        background: rgba(18, 19, 22, 0.20);
        color: inherit;
        font-size: 14px;
        font-weight: 900;
        line-height: 1;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      body[data-kiosk-theme="izakaya"] #bottom-cart-bar {
        background: #14161B !important;
        border-top: 1px solid rgba(212, 175, 55, 0.42) !important;
        gap: 12px !important;
      }
      #ph-tk-chips-rail {
        display: none;
      }
      body[data-kiosk-theme="izakaya"] #ph-tk-chips-rail {
        display: flex !important;
        flex: 1;
        min-width: 0;
        align-items: center;
        gap: 8px;
        overflow-x: auto;
        scrollbar-width: none;
        padding: 2px 4px;
      }
      #ph-tk-chips-rail::-webkit-scrollbar { display: none; }
      .ph-tk-chip {
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        gap: 7px;
        background: #1C1E24;
        border: 1px solid rgba(212, 175, 55, 0.38);
        color: #F8FAFC;
        border-radius: 8px;
        padding: 6px 8px 6px 10px;
        font-size: 12px;
        font-weight: 700;
        animation: tkChipIn 0.18s cubic-bezier(0.22, 1, 0.36, 1) both;
      }
      .ph-tk-chip-code {
        color: ${primary};
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-weight: 800;
      }
      .ph-tk-chip-x {
        width: 22px;
        height: 22px;
        border-radius: 6px;
        border: none;
        background: rgba(255, 255, 255, 0.10);
        color: #F8FAFC;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .ph-tk-chip-empty {
        font-size: 12px;
        color: #94A3B8;
        font-weight: 600;
        white-space: nowrap;
      }
      /* CHANTIER 4 — FLAME POP-OUT DINER (Smokehouse Craft 2-Plane Relief) */
      body[data-kiosk-theme="bk"] #kiosk-app > header {
        background: #1F1410 !important;
        color: #FFFFFF !important;
        border-bottom: 2px solid ${promoCol} !important;
      }
      body[data-kiosk-theme="bk"] #category-sidebar {
        background: #FFFFFF !important;
        border-right: 1px solid rgba(31, 20, 16, 0.08) !important;
      }
      body[data-kiosk-theme="bk"] #category-sidebar .cat-pill {
        border-radius: 16px !important;
        border: 1px solid rgba(31, 20, 16, 0.09) !important;
        background: #F4F3F1 !important;
        color: #1F1410 !important;
        transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.2s ease, box-shadow 0.2s ease !important;
      }
      body[data-kiosk-theme="bk"] #category-sidebar .cat-pill.is-active {
        background: #1F1410 !important;
        color: #FFFFFF !important;
        border-color: #1F1410 !important;
        box-shadow: 0 10px 22px rgba(31, 20, 16, 0.22) !important;
      }
      body[data-kiosk-theme="bk"] #catalog-container {
        padding-top: 28px !important;
        row-gap: 38px !important;
      }
      body[data-kiosk-theme="bk"] #catalog-container > div {
        overflow: visible !important;
        padding: 0 !important;
        border-radius: 24px !important;
        border: none !important;
        background: #FFFFFF !important;
        box-shadow: 0 16px 36px rgba(41, 23, 13, 0.09), 0 3px 8px rgba(41, 23, 13, 0.04) !important;
        transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.22s ease !important;
      }
      body[data-kiosk-theme="bk"] #catalog-container > div:active {
        transform: scale(0.98) !important;
      }
      body[data-kiosk-theme="bk"] #catalog-container > div > div:first-child > div:first-child {
        margin: -26px 14px 4px 14px !important;
        border-radius: 20px !important;
        overflow: hidden !important;
        box-shadow: 0 14px 28px rgba(41, 23, 13, 0.18) !important;
        transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.24s ease !important;
      }
      body[data-kiosk-theme="bk"] #catalog-container > div:hover > div:first-child > div:first-child {
        transform: translateY(-6px) scale(1.035) !important;
        box-shadow: 0 22px 38px rgba(41, 23, 13, 0.22) !important;
      }
      body[data-kiosk-theme="bk"] #catalog-container > div > div:first-child > div:nth-child(2) {
        padding: 12px 18px 6px !important;
      }
      body[data-kiosk-theme="bk"] #catalog-container > div > div:last-child {
        padding: 6px 18px 18px !important;
      }
      body[data-kiosk-theme="bk"] #catalog-container > div h3 {
        text-transform: uppercase !important;
        letter-spacing: -0.015em !important;
        font-weight: 900 !important;
      }
      body[data-kiosk-theme="bk"] #catalog-container > div [data-card-btn] {
        border-radius: 999px !important;
        padding-left: 18px !important;
        padding-right: 18px !important;
        box-shadow: 0 8px 18px rgba(214, 35, 0, 0.24) !important;
      }
      @media (min-width: 900px) {
        body[data-kiosk-theme="bk"] #catalog-container > div:first-child {
          grid-column: span 2 / span 2 !important;
          display: grid !important;
          grid-template-columns: 1.08fr 1fr !important;
          align-items: center !important;
          background: ${cardBg} !important;
          border: 1.5px solid rgba(63, 29, 17, 0.14) !important;
        }
        body[data-kiosk-theme="bk"] #catalog-container > div:first-child > div:first-child {
          display: contents !important;
        }
        body[data-kiosk-theme="bk"] #catalog-container > div:first-child > div:first-child > div:first-child {
          grid-column: 1 !important;
          grid-row: 1 / span 2 !important;
          height: 224px !important;
          margin: -22px 0 14px 16px !important;
        }
        body[data-kiosk-theme="bk"] #catalog-container > div:first-child > div:first-child > div:nth-child(2) {
          grid-column: 2 !important;
          grid-row: 1 !important;
          padding: 20px 22px 6px !important;
        }
        body[data-kiosk-theme="bk"] #catalog-container > div:first-child > div:last-child {
          grid-column: 2 !important;
          grid-row: 2 !important;
          padding: 6px 22px 20px !important;
        }
        body[data-kiosk-theme="bk"] #catalog-container > div:first-child h3 {
          font-size: 1.45rem !important;
        }
      }
      body[data-kiosk-theme="bk"] #bottom-cart-bar {
        background: #1F1410 !important;
        color: #FFFFFF !important;
        border-top: 2px solid ${promoCol} !important;
      }
      body[data-kiosk-theme="bk"] #bottom-cart-bar #cart-sum,
      body[data-kiosk-theme="bk"] #bottom-cart-bar #bottom-cart-items-label,
      body[data-kiosk-theme="bk"] #bottom-cart-bar #ph-kiosk-pay-badges {
        color: #FFFFFF !important;
      }
      body[data-kiosk-theme="bk"] #bottom-cart-bar [data-kiosk-act="open-drawer"]:not(#cart-fab-btn) {
        background: rgba(255, 255, 255, 0.16) !important;
        color: #FFFFFF !important;
        border: 1px solid rgba(255, 255, 255, 0.24) !important;
      }
      body[data-kiosk-theme="bk"] #checkout-btn {
        border-radius: 999px !important;
      }
      /* CHANTIER 5 — TRATTORIA ARTISAN TABLE (Editorial Horizontal List & Ingredients Drawer) */
      @keyframes tratDrawerOpen {
        from { opacity: 0; transform: translateY(-4px); }
        to { opacity: 1; transform: translateY(0); }
      }
      body[data-kiosk-theme="trattoria"] #catalog-main {
        background: ${bgCol} !important;
      }
      body[data-kiosk-theme="trattoria"] #catalog-container {
        grid-template-columns: 1fr !important;
        gap: 0 !important;
        background: ${cardBg} !important;
        border-radius: 16px !important;
        border: 1px solid ${cardBorderSmart} !important;
        padding: 4px 18px !important;
      }
      @media (min-width: 1280px) {
        body[data-kiosk-theme="trattoria"] #catalog-container {
          grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          column-gap: 28px !important;
        }
      }
      body[data-kiosk-theme="trattoria"] #catalog-container > div {
        background: transparent !important;
        border: none !important;
        border-bottom: 1px solid rgba(30, 41, 59, 0.11) !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        padding: 16px 4px !important;
        display: grid !important;
        grid-template-columns: 128px 1fr auto !important;
        gap: 16px !important;
        align-items: center !important;
        transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1) !important;
      }
      body[data-kiosk-theme="trattoria"] #catalog-container > div:hover {
        transform: translateX(4px) !important;
      }
      body[data-kiosk-theme="trattoria"] #catalog-container > div > div:first-child {
        display: contents !important;
      }
      body[data-kiosk-theme="trattoria"] #catalog-container > div > div:first-child > div:first-child {
        grid-column: 1 !important;
        width: 128px !important;
        height: 128px !important;
        border-radius: 12px !important;
        overflow: hidden !important;
      }
      body[data-kiosk-theme="trattoria"] #catalog-container > div > div:first-child > div:nth-child(2) {
        grid-column: 2 !important;
        padding: 0 !important;
      }
      body[data-kiosk-theme="trattoria"] #catalog-container > div p {
        -webkit-line-clamp: 3 !important;
        font-size: 13px !important;
        line-height: 1.5 !important;
      }
      body[data-kiosk-theme="trattoria"] #catalog-container > div > div:last-child {
        grid-column: 3 !important;
        flex-direction: column !important;
        align-items: flex-end !important;
        justify-content: center !important;
        padding: 0 !important;
        gap: 8px !important;
      }
      .ph-trat-ing-btn {
        margin-top: 8px;
        border: 1px solid ${priceCol}55;
        background: transparent;
        color: ${priceCol};
        font-size: 11.5px;
        font-weight: 700;
        padding: 4px 10px;
        border-radius: 7px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 5px;
      }
      .ph-trat-drawer {
        grid-column: 1 / -1;
        background: ${cardSubSurface};
        border: 1px solid ${cardBorderSmart};
        border-radius: 10px;
        padding: 10px 14px;
        font-size: 12.5px;
        color: ${txtCol};
        line-height: 1.5;
        display: none;
        animation: tratDrawerOpen 0.22s cubic-bezier(0.22, 1, 0.36, 1) both;
      }
      .ph-trat-drawer.is-open {
        display: block;
      }
      /* CHANTIER 6 — SEOUL K-CAFÉ GALLERY (3:4 Portrait Gallery, Magnetic Underline & Frosted Dock) */
      @keyframes seoulGalleryFade {
        from { opacity: 0; transform: translateY(6px); }
        to { opacity: 1; transform: translateY(0); }
      }
      body[data-kiosk-theme="sweet"] #kiosk-app > header {
        background: ${headBg} !important;
        border-bottom: 1px solid ${headBorder} !important;
        box-shadow: none !important;
      }
      body[data-kiosk-theme="sweet"] #category-sidebar {
        background: ${sideBg} !important;
        border-bottom: 1px solid ${sideBorder} !important;
        padding: 0 24px !important;
        position: sticky !important;
        top: 0 !important;
        z-index: 26 !important;
      }
      body[data-kiosk-theme="sweet"] #category-sidebar-list {
        position: relative !important;
        gap: 26px !important;
        padding-bottom: 2px !important;
      }
      body[data-kiosk-theme="sweet"] #category-sidebar [data-cat-thumb] {
        display: none !important;
      }
      body[data-kiosk-theme="sweet"] #category-sidebar .cat-pill {
        background: transparent !important;
        border: none !important;
        border-radius: 0 !important;
        padding: 15px 2px 13px !important;
        min-height: 48px !important;
        color: ${mutedCol} !important;
        font-weight: 600 !important;
        letter-spacing: 0.01em !important;
        transition: color 0.18s ease !important;
      }
      body[data-kiosk-theme="sweet"] #category-sidebar .cat-pill:hover {
        background: transparent !important;
        color: ${sideTxt} !important;
      }
      body[data-kiosk-theme="sweet"] #category-sidebar .cat-pill.is-active {
        background: transparent !important;
        border-left: none !important;
        color: ${sideTxt} !important;
        font-weight: 700 !important;
      }
      #ph-seoul-cat-indicator {
        display: none;
      }
      body[data-kiosk-theme="sweet"] #ph-seoul-cat-indicator {
        display: block;
        position: absolute;
        bottom: 0;
        left: 0;
        height: 2px;
        background: ${promoCol};
        border-radius: 2px;
        pointer-events: none;
        transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), width 0.28s cubic-bezier(0.22, 1, 0.36, 1);
      }
      body[data-kiosk-theme="sweet"] .kiosk-studio-bar {
        background: transparent !important;
        border-bottom: none !important;
        padding: 12px 24px 2px !important;
      }
      body[data-kiosk-theme="sweet"] #catalog-main {
        padding-bottom: 124px !important;
      }
      body[data-kiosk-theme="sweet"] #catalog-container > div {
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
        padding: 0 !important;
        border-radius: 0 !important;
        animation: seoulGalleryFade 0.22s cubic-bezier(0.22, 1, 0.36, 1) both;
      }
      body[data-kiosk-theme="sweet"] #catalog-container > div:hover {
        transform: none !important;
        box-shadow: none !important;
      }
      body[data-kiosk-theme="sweet"] #catalog-container > div > div:first-child > div:first-child {
        height: auto !important;
        aspect-ratio: 3 / 4 !important;
        background: ${cardBg} !important;
        border-radius: ${Math.max(10, cardR)}px !important;
        border: 1px solid ${cardBorderSmart} !important;
        overflow: hidden !important;
      }
      body[data-kiosk-theme="sweet"] #catalog-container > div img {
        border-radius: 0 !important;
        transition: transform 0.55s cubic-bezier(0.22, 1, 0.36, 1) !important;
      }
      body[data-kiosk-theme="sweet"] #catalog-container > div:hover img {
        transform: scale(1.035) !important;
      }
      body[data-kiosk-theme="sweet"] #catalog-container > div > div:first-child > div:nth-child(2) {
        padding: 12px 2px 4px !important;
      }
      body[data-kiosk-theme="sweet"] #catalog-container > div h3 {
        font-weight: 600 !important;
        letter-spacing: -0.015em !important;
        color: ${bgTxtCol} !important;
      }
      body[data-kiosk-theme="sweet"] #catalog-container > div p {
        font-size: 12.5px !important;
        color: ${mutedBgCol} !important;
      }
      body[data-kiosk-theme="sweet"] #catalog-container > div > div:last-child {
        padding: 4px 2px 6px !important;
        align-items: center !important;
        justify-content: space-between !important;
      }
      body[data-kiosk-theme="sweet"] #catalog-container > div span.font-display.text-2xl {
        font-size: 16px !important;
        font-weight: 700 !important;
        letter-spacing: -0.01em !important;
        color: ${bgTxtCol} !important;
      }
      body[data-kiosk-theme="sweet"] #catalog-container > div [data-card-btn] {
        width: auto !important;
        padding: 8px 14px !important;
        font-size: 12px !important;
        font-weight: 700 !important;
        letter-spacing: 0.02em !important;
        border-radius: ${Math.min(12, btnR)}px !important;
        background: ${primary} !important;
        color: ${primaryTxt} !important;
      }
      body[data-kiosk-theme="sweet"] #bottom-cart-bar {
        position: fixed !important;
        left: 24px !important;
        right: 24px !important;
        bottom: 18px !important;
        margin: 0 !important;
        border-radius: 20px !important;
        background: ${darkDock ? 'rgba(24, 24, 27, 0.90)' : 'rgba(255, 255, 255, 0.90)'} !important;
        backdrop-filter: blur(22px) saturate(160%) !important;
        -webkit-backdrop-filter: blur(22px) saturate(160%) !important;
        border: 1px solid ${dockBorder} !important;
        box-shadow: 0 20px 44px rgba(15, 23, 42, 0.12), 0 2px 8px rgba(15, 23, 42, 0.05) !important;
        padding: 12px 18px !important;
        z-index: 42 !important;
      }
      /* CHANTIER 7 — CANTINA NIGHT URBAN (Nocturne Anthracite, Liseré Tactile & Jauge Intensité) */
      body[data-kiosk-theme="neon"] #kiosk-app > header {
        background: ${headBg} !important;
        border-bottom: 1px solid rgba(255, 255, 255, 0.08) !important;
      }
      body[data-kiosk-theme="neon"] #category-sidebar {
        background: ${sideBg} !important;
        border-right: 1px solid rgba(255, 255, 255, 0.08) !important;
      }
      body[data-kiosk-theme="neon"] #category-sidebar .cat-pill {
        background: #14161D !important;
        color: #CBD5E1 !important;
        border: 1px solid rgba(255, 255, 255, 0.07) !important;
        border-radius: 10px !important;
        position: relative !important;
        overflow: hidden !important;
        transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.18s ease, border-color 0.18s ease !important;
      }
      body[data-kiosk-theme="neon"] #category-sidebar .cat-pill:active {
        transform: scale(0.97) !important;
      }
      body[data-kiosk-theme="neon"] #category-sidebar .cat-pill.is-active {
        background: #1E212B !important;
        color: #F4F4F6 !important;
        border-color: rgba(217, 91, 38, 0.45) !important;
      }
      body[data-kiosk-theme="neon"] #category-sidebar .cat-pill.is-active::before {
        content: '';
        position: absolute;
        left: 0;
        top: 6px;
        bottom: 6px;
        width: 3px;
        border-radius: 0 3px 3px 0;
        background: ${primary};
      }
      body[data-kiosk-theme="neon"] #catalog-container > div {
        background: ${cardBg} !important;
        border: 1px solid rgba(255, 255, 255, 0.08) !important;
        border-top: 2px solid rgba(255, 255, 255, 0.14) !important;
        border-radius: ${Math.max(8, cardR)}px !important;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05), 0 8px 20px rgba(0, 0, 0, 0.28) !important;
        transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), border-top-color 0.18s ease, border-color 0.18s ease !important;
      }
      body[data-kiosk-theme="neon"] #catalog-container > div:hover {
        transform: translateY(-2px) !important;
        border-top-color: ${primary} !important;
        border-color: rgba(217, 91, 38, 0.35) !important;
      }
      body[data-kiosk-theme="neon"] #catalog-container > div:active {
        transform: scale(0.98) !important;
      }
      body[data-kiosk-theme="neon"] #catalog-container > div span.font-display.text-2xl {
        color: ${priceCol} !important;
        font-variant-numeric: tabular-nums;
        letter-spacing: -0.02em !important;
      }
      .ph-cn-heat-meter {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        margin-top: 8px;
        padding: 3px 8px;
        border-radius: 6px;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.09);
      }
      .ph-cn-heat-bars {
        display: inline-flex;
        align-items: center;
        gap: 3px;
      }
      .ph-cn-heat-bar {
        width: 12px;
        height: 4px;
        border-radius: 2px;
        background: rgba(255, 255, 255, 0.14);
      }
      .ph-cn-heat-bar.is-lit {
        background: ${primary};
      }
      .ph-cn-heat-bar.is-hot {
        background: ${promoCol};
      }
      .ph-cn-heat-lbl {
        font-size: 10.5px;
        font-weight: 700;
        letter-spacing: 0.03em;
        text-transform: uppercase;
        color: #E2E8F0;
      }
      body[data-kiosk-theme="neon"] #bottom-cart-bar {
        background: ${dockBg} !important;
        border-top: 1px solid rgba(255, 255, 255, 0.10) !important;
      }
      /* CHANTIER 8 — ATELIER BOULANGER (Grille Architecturale 1px, Zéro Ombre & Bandeau Moment du Jour) */
      body[data-kiosk-theme="kraft"] #kiosk-app > header,
      body[data-kiosk-theme="kraft"] #bottom-cart-bar,
      body[data-kiosk-theme="kraft"] #category-sidebar {
        border-color: rgba(28, 25, 23, 0.16) !important;
        box-shadow: none !important;
      }
      body[data-kiosk-theme="kraft"] #category-sidebar .cat-pill {
        border-radius: 0 !important;
        border-bottom: 1px solid rgba(28, 25, 23, 0.10) !important;
        transition: background-color 0.16s ease, padding-left 0.18s cubic-bezier(0.22, 1, 0.36, 1) !important;
      }
      body[data-kiosk-theme="kraft"] #category-sidebar .cat-pill.is-active {
        background: #FFFFFF !important;
        color: #1C1917 !important;
        border-left: 3px solid #78350F !important;
        padding-left: 14px !important;
      }
      body[data-kiosk-theme="kraft"] #catalog-container > div {
        background: ${cardBg} !important;
        border: 1px solid rgba(28, 25, 23, 0.16) !important;
        border-radius: ${Math.min(10, cardR)}px !important;
        box-shadow: none !important;
        padding: 0 !important;
        overflow: hidden !important;
        transition: border-color 0.18s ease, transform 0.18s cubic-bezier(0.22, 1, 0.36, 1) !important;
      }
      body[data-kiosk-theme="kraft"] #catalog-container > div:hover {
        border-color: #1C1917 !important;
        transform: translateY(-2px) !important;
        box-shadow: none !important;
      }
      body[data-kiosk-theme="kraft"] #catalog-container > div > div:first-child > div:first-child {
        border-radius: 0 !important;
        background: #F5F5F3 !important;
        border-bottom: 1px solid rgba(28, 25, 23, 0.08) !important;
      }
      body[data-kiosk-theme="kraft"] #catalog-container > div img {
        border-radius: 0 !important;
      }
      body[data-kiosk-theme="kraft"] #catalog-container > div > div:first-child > div:nth-child(2) {
        padding: 14px 16px 10px !important;
      }
      body[data-kiosk-theme="kraft"] #catalog-container > div > div:last-child {
        padding: 10px 16px 14px !important;
        border-top: 1px solid rgba(28, 25, 23, 0.10) !important;
        align-items: center !important;
      }
      body[data-kiosk-theme="kraft"] #catalog-container > div span.font-display.text-2xl {
        color: ${priceCol} !important;
        font-size: 19px !important;
        font-weight: 800 !important;
        font-variant-numeric: tabular-nums;
      }
      #ph-kraft-time-banner {
        display: none;
      }
      body[data-kiosk-theme="kraft"] #ph-kraft-time-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
        background: #FFFFFF;
        border: 1px solid rgba(28, 25, 23, 0.16);
        border-radius: 8px;
        padding: 12px 16px;
        margin-bottom: 16px;
        color: #1C1917;
      }
      .ph-kraft-tb-title {
        font-size: 14px;
        font-weight: 800;
        letter-spacing: -0.01em;
        color: #1C1917;
      }
      .ph-kraft-tb-sub {
        font-size: 12px;
        font-weight: 500;
        color: #57534E;
        margin-top: 2px;
      }
      .ph-kraft-tb-clock {
        font-size: 12px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: #78350F;
        background: #F5F5F3;
        border: 1px solid rgba(120, 53, 15, 0.22);
        padding: 5px 10px;
        border-radius: 6px;
      }
      /* CHANTIER 9 — GRAB & GO EXPRESS (Itsu & Pret London 4-Col High-Density & Express Filters) */
      body[data-kiosk-theme="chicken"] #kiosk-app > header {
        background: ${headBg} !important;
        color: ${headTxt} !important;
        border-bottom: none !important;
      }
      body[data-kiosk-theme="chicken"] #category-sidebar {
        background: ${sideBg} !important;
        border-right: 1px solid rgba(17, 24, 39, 0.08) !important;
      }
      body[data-kiosk-theme="chicken"] #category-sidebar .cat-pill {
        background: #FFFFFF !important;
        color: #111827 !important;
        border: 1px solid rgba(17, 24, 39, 0.09) !important;
        border-radius: 10px !important;
        min-height: 54px !important;
        transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.16s ease !important;
      }
      body[data-kiosk-theme="chicken"] #category-sidebar .cat-pill:active {
        transform: scale(0.97) !important;
      }
      body[data-kiosk-theme="chicken"] #category-sidebar .cat-pill.is-active {
        background: ${primary} !important;
        color: ${primaryTxt} !important;
        border-color: ${primary} !important;
      }
      @media (max-width: 959px) {
        body[data-kiosk-theme="chicken"] #catalog-container {
          grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
        }
      }
      body[data-kiosk-theme="chicken"] #catalog-container > div {
        background: ${cardBg} !important;
        border: 1px solid rgba(17, 24, 39, 0.09) !important;
        border-radius: 10px !important;
        padding: 0 !important;
        overflow: hidden !important;
        box-shadow: none !important;
        transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.16s ease !important;
      }
      body[data-kiosk-theme="chicken"] #catalog-container > div:hover {
        border-color: ${primary} !important;
        transform: translateY(-2px) !important;
        box-shadow: 0 8px 20px rgba(17, 24, 39, 0.07) !important;
      }
      body[data-kiosk-theme="chicken"] #catalog-container > div > div:first-child > div:first-child {
        border-radius: 0 !important;
      }
      body[data-kiosk-theme="chicken"] #catalog-container > div img {
        border-radius: 0 !important;
      }
      body[data-kiosk-theme="chicken"] #catalog-container > div > div:first-child > div:nth-child(2) {
        padding: 10px 12px 4px !important;
      }
      body[data-kiosk-theme="chicken"] #catalog-container > div h3 {
        font-size: 14px !important;
        line-height: 1.25 !important;
      }
      body[data-kiosk-theme="chicken"] #catalog-container > div > div:last-child {
        padding: 6px 12px 12px !important;
        align-items: center !important;
      }
      body[data-kiosk-theme="chicken"] #catalog-container > div span.font-display.text-2xl {
        font-size: 17px !important;
        font-weight: 800 !important;
        color: ${priceCol} !important;
        font-variant-numeric: tabular-nums;
      }
      body[data-kiosk-theme="chicken"] #catalog-container > div [data-card-btn] {
        padding: 7px 11px !important;
        font-size: 11.5px !important;
        border-radius: 8px !important;
      }
      #ph-gg-filter-bar {
        display: none;
      }
      body[data-kiosk-theme="chicken"] #ph-gg-filter-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        background: #F8F9FA;
        border: 1px solid rgba(17, 24, 39, 0.10);
        border-radius: 10px;
        padding: 8px 12px;
        margin-bottom: 14px;
      }
      .ph-gg-pills {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .ph-gg-pill {
        border: 1px solid rgba(17, 24, 39, 0.12);
        background: #FFFFFF;
        color: #111827;
        font-size: 12px;
        font-weight: 700;
        padding: 6px 12px;
        border-radius: 8px;
        cursor: pointer;
        transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
      }
      .ph-gg-pill.is-active {
        background: ${primary};
        color: ${primaryTxt};
        border-color: ${primary};
      }
      .ph-gg-count {
        font-size: 12px;
        font-weight: 700;
        color: #475569;
        font-variant-numeric: tabular-nums;
      }
      /* CHANTIER 10 — GRANDE BRASSERIE (Vert Sapin Profond, Filets Laiton & Suggestion du Chef) */
      @keyframes brasSlowZoom {
        0% { transform: scale(1); }
        50% { transform: scale(1.045); }
        100% { transform: scale(1); }
      }
      body[data-kiosk-theme="brasserie"] #kiosk-app > header {
        background: ${headBg} !important;
        color: ${headTxt} !important;
        border-bottom: 1px solid rgba(181, 148, 91, 0.38) !important;
      }
      body[data-kiosk-theme="brasserie"] #category-sidebar {
        background: ${sideBg} !important;
        border-right: 1px solid rgba(181, 148, 91, 0.34) !important;
      }
      body[data-kiosk-theme="brasserie"] #category-sidebar .cat-pill {
        border-radius: 0 !important;
        border-bottom: 1px solid rgba(181, 148, 91, 0.18) !important;
        color: rgba(247, 247, 245, 0.78) !important;
        transition: color 0.18s ease, background-color 0.18s ease, padding-left 0.18s cubic-bezier(0.22, 1, 0.36, 1) !important;
      }
      body[data-kiosk-theme="brasserie"] #category-sidebar .cat-pill:hover {
        background: rgba(181, 148, 91, 0.10) !important;
        color: #F7F7F5 !important;
      }
      body[data-kiosk-theme="brasserie"] #category-sidebar .cat-pill.is-active {
        background: rgba(181, 148, 91, 0.14) !important;
        color: #E9D9B8 !important;
        border-left: 3px solid #B5945B !important;
        padding-left: 14px !important;
      }
      body[data-kiosk-theme="brasserie"] #catalog-container > div {
        background: ${cardBg} !important;
        border: 1px solid rgba(18, 43, 34, 0.13) !important;
        border-radius: 8px !important;
        box-shadow: none !important;
        padding: 0 !important;
        overflow: hidden !important;
        transition: border-color 0.2s ease, transform 0.2s cubic-bezier(0.22, 1, 0.36, 1) !important;
      }
      body[data-kiosk-theme="brasserie"] #catalog-container > div:hover {
        border-color: #B5945B !important;
        transform: translateY(-2px) !important;
      }
      body[data-kiosk-theme="brasserie"] #catalog-container > div > div:first-child > div:first-child {
        border-radius: 0 !important;
      }
      body[data-kiosk-theme="brasserie"] #catalog-container > div img {
        border-radius: 0 !important;
      }
      body[data-kiosk-theme="brasserie"] #catalog-container > div > div:first-child > div:nth-child(2) {
        padding: 14px 16px 8px !important;
      }
      body[data-kiosk-theme="brasserie"] #catalog-container > div > div:last-child {
        padding: 8px 16px 14px !important;
        border-top: 1px solid rgba(181, 148, 91, 0.20) !important;
        align-items: center !important;
      }
      body[data-kiosk-theme="brasserie"] #catalog-container > div span.font-display.text-2xl {
        color: ${priceCol} !important;
        font-size: 19px !important;
        font-weight: 800 !important;
        font-variant-numeric: tabular-nums;
      }
      #ph-bras-chef-hero {
        display: none;
      }
      body[data-kiosk-theme="brasserie"] #ph-bras-chef-hero {
        display: grid;
        grid-template-columns: 1.05fr 1.35fr;
        background: #122B22;
        color: #F7F7F5;
        border: 1px solid rgba(181, 148, 91, 0.45);
        border-radius: 10px;
        overflow: hidden;
        margin-bottom: 18px;
        min-height: 176px;
        cursor: pointer;
      }
      .ph-bras-hero-media {
        position: relative;
        overflow: hidden;
        background: #0D1F18;
        min-height: 176px;
      }
      .ph-bras-hero-media img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
        animation: brasSlowZoom 18s ease-in-out infinite;
      }
      .ph-bras-hero-body {
        padding: 18px 22px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 10px;
        border-left: 1px solid rgba(181, 148, 91, 0.30);
      }
      .ph-bras-hero-tag {
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: #E9D9B8;
      }
      .ph-bras-hero-name {
        font-size: 21px;
        font-weight: 800;
        line-height: 1.2;
        color: #F7F7F5;
        margin-top: 4px;
      }
      .ph-bras-hero-desc {
        font-size: 12.5px;
        color: rgba(247, 247, 245, 0.78);
        line-height: 1.45;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .ph-bras-hero-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding-top: 10px;
        border-top: 1px solid rgba(181, 148, 91, 0.24);
      }
      .ph-bras-hero-price {
        font-size: 22px;
        font-weight: 800;
        color: #E9D9B8;
        font-variant-numeric: tabular-nums;
      }
      .ph-bras-hero-btn {
        background: #B5945B;
        color: #122B22;
        border: none;
        border-radius: 6px;
        padding: 9px 18px;
        font-size: 12.5px;
        font-weight: 800;
        cursor: pointer;
        transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.16s ease;
      }
      .ph-bras-hero-btn:active {
        transform: scale(0.96);
      }
      body[data-kiosk-theme="brasserie"] #bottom-cart-bar {
        border-top: 1.5px solid #122B22 !important;
      }
      body[data-kiosk-theme="bk"] #catalog-container > div h3 { text-transform: uppercase; letter-spacing: -0.01em; }
      ${safeCustomCss}
    `);
  }

  function syncCategories(orderCsv, hiddenCsv) {
    const list = document.getElementById('category-sidebar-list');
    if (!list) return;
    const hiddenSet = new Set(String(hiddenCsv || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
    const btns = Array.from(list.querySelectorAll('button.cat-pill[data-cat]'));
    btns.forEach((b) => {
      b.style.display = hiddenSet.has(String(b.dataset.cat || '').toLowerCase()) ? 'none' : '';
    });
    const slugs = String(orderCsv || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (slugs.length) {
      btns.sort((a, b) => {
        const ia = slugs.indexOf(String(a.dataset.cat || '').toLowerCase());
        const ib = slugs.indexOf(String(b.dataset.cat || '').toLowerCase());
        return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
      });
      btns.forEach((b) => list.appendChild(b));
    }
  }

  function syncDayparting(rulesJson) {
    let rules = [];
    try {
      const parsed = typeof rulesJson === 'string' ? JSON.parse(rulesJson || '[]') : rulesJson;
      if (Array.isArray(parsed)) rules = parsed;
    } catch (_e) { rules = []; }
    const list = document.getElementById('category-sidebar-list');
    if (!list) return;
    const now = new Date();
    const dayIdx = now.getDay(); // 0=Dim .. 6=Sam
    const activeBySlug = {};
    rules.forEach((r) => {
      if (!r || r.enabled === false || !r.slug) return;
      const slug = String(r.slug).trim().toLowerCase();
      const days = Array.isArray(r.days) ? r.days.map(Number) : [0, 1, 2, 3, 4, 5, 6];
      const dayOk = days.includes(dayIdx);
      const timeOk = isTimeInRange(r.start || '00:00', r.end || '23:59');
      activeBySlug[slug] = { visible: dayOk && timeOk, label: (r.start || '00:00') + '–' + (r.end || '23:59') };
    });
    let needFallback = false;
    list.querySelectorAll('button.cat-pill[data-cat]').forEach((btn) => {
      const slug = String(btn.dataset.cat || '').toLowerCase();
      const rule = activeBySlug[slug];
      if (!rule) return;
      if (!isPreview && !rule.visible) {
        btn.style.display = 'none';
        if (btn.classList.contains('is-active')) needFallback = true;
      }
    });
    if (needFallback) {
      const firstVis = Array.from(list.querySelectorAll('button.cat-pill[data-cat]')).find((b) => b.style.display !== 'none');
      if (firstVis) firstVis.click();
    }
  }

  function isTimeInRange(startHHMM, endHHMM) {
    if (!startHHMM || !endHHMM) return true;
    const now = new Date();
    const cur = now.getHours() * 60 + now.getMinutes();
    const [sh, sm] = String(startHHMM).split(':').map(Number);
    const [eh, em] = String(endHHMM).split(':').map(Number);
    if (isNaN(sh) || isNaN(eh)) return true;
    const s = sh * 60 + (sm || 0);
    const e = eh * 60 + (em || 0);
    return s <= e ? (cur >= s && cur <= e) : (cur >= s || cur <= e);
  }

  function sendStaffHelpRequest(btn) {
    const devName = String(lastModules.kioskDeviceLabel || 'Borne Salle').trim() || 'Borne Salle';
    const sock = window.__phSocket;
    if (sock && sock.connected && typeof sock.emit === 'function') {
      sock.emit('kiosk_help_request', { device: devName });
    } else {
      const tid = new URLSearchParams(window.location.search).get('tenant') || window.PH_TENANT_ID || 'default';
      fetch('/api/kiosk/help?tenant=' + encodeURIComponent(tid), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device: devName })
      }).catch(() => {});
    }
    if (btn) {
      const oldTxt = btn.textContent;
      btn.textContent = tr('Équipier prévenu !');
      setTimeout(() => { btn.textContent = oldTxt; }, 4000);
    }
  }

  function applyConfig(modCfg) {
    const cfg = modCfg || window.__PH_TENANT_CONFIG__ || {};
    const m = { ...(cfg.modules || {}) };
    try {
      const qs = new URLSearchParams(window.location.search);
      const qPreset = qs.get('preset');
      const qColor = qs.get('color');
      const qBrand = qs.get('brand');
      if (qPreset && /^[a-z0-9_-]{2,24}$/i.test(qPreset)) m.kioskPreset = qPreset.toLowerCase();
      if (qColor && /^#[0-9a-f]{6}$/i.test(qColor)) m.kioskPrimaryColor = qColor;
      if (qBrand && qBrand.trim()) {
        const cleanBrand = qBrand.trim().slice(0, 60);
        m.kioskAttractHeadline = 'Bienvenue chez ' + cleanBrand;
        document.querySelectorAll('[data-wl-name]').forEach((el) => { el.textContent = cleanBrand; });
      }
    } catch (_) {}
    lastModules = m;
    applyStudioStyles(m);
    syncCategories(m.kioskCategoryOrder, m.kioskHiddenCategories);
    syncDayparting(m.kioskDaypartRulesJson);
    syncNewYorkMarketCards();
    syncNextGenTray();
    syncTokyoShokuken();
    syncTrattoriaRows();
    syncSeoulGallery();
    syncCantinaNight();
    syncAtelierBoulanger();
    syncGrabAndGo();
    syncGrandeBrasserie();

    chevaletMax = Math.max(6, Math.min(99, Number(m.kioskChevaletMax || 30)));
    dineInMode = m.kioskDineInMode === 'chevalet_client' ? 'chevalet_client' : 'ticket_caisse';
    const chevBtn = document.getElementById('ph-chevalet-open-btn');
    if (chevBtn) chevBtn.style.display = dineInMode === 'chevalet_client' ? '' : 'none';

    document.querySelectorAll('#ph-help-staff-btn, #ph-svc-help-btn').forEach((b) => {
      b.style.display = m.kioskEnableStaffHelpBtn === false ? 'none' : '';
    });
    document.querySelectorAll('#btn-pmr-toggle, #service-mode-screen [data-kiosk-act="toggle-pmr"]').forEach((b) => {
      b.style.display = m.kioskEnablePmr === false ? 'none' : '';
    });

    const langBar = document.getElementById('ph-splash-lang-bar');
    const splashVisible = Boolean(document.getElementById('splash-screen') && !document.getElementById('splash-screen').classList.contains('hidden'));
    if (langBar) langBar.style.display = (m.kioskEnableLangs === false || (m.kioskHideLangOnSplash && splashVisible)) ? 'none' : 'flex';

    const splashScreen = document.getElementById('splash-screen');
    if (splashScreen) {
      let tickerEl = document.getElementById('ph-attract-ticker-top');
      const tickerTxt = String(m.kioskAttractTickerText || '').trim();
      if (tickerTxt) {
        if (!tickerEl) {
          tickerEl = document.createElement('div');
          tickerEl.id = 'ph-attract-ticker-top';
          tickerEl.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:64;background:rgba(15,23,42,0.88);color:#FFFFFF;font-size:12.5px;font-weight:800;padding:7px 16px;text-align:center;letter-spacing:0.02em;';
          splashScreen.appendChild(tickerEl);
        }
        tickerEl.textContent = tickerTxt;
        tickerEl.style.display = 'block';
      } else if (tickerEl) {
        tickerEl.style.display = 'none';
      }

      let statusEl = document.getElementById('ph-attract-status-pill');
      const statusTxt = String(m.kioskAttractStatusBadge || '').trim();
      if (statusTxt) {
        if (!statusEl) {
          statusEl = document.createElement('div');
          statusEl.id = 'ph-attract-status-pill';
          statusEl.style.cssText = 'position:fixed;top:46px;left:18px;z-index:64;background:rgba(255,255,255,0.94);color:#0F172A;font-size:12px;font-weight:800;padding:6px 12px;border-radius:10px;border:1px solid rgba(15,23,42,0.12);';
          splashScreen.appendChild(statusEl);
        }
        statusEl.textContent = statusTxt;
        statusEl.style.display = 'block';
      } else if (statusEl) {
        statusEl.style.display = 'none';
      }

      let hoursEl = document.getElementById('ph-attract-hours-pill');
      if (m.kioskShowAttractHours) {
        if (!hoursEl) {
          hoursEl = document.createElement('div');
          hoursEl.id = 'ph-attract-hours-pill';
          hoursEl.style.cssText = 'position:fixed;bottom:24px;left:24px;z-index:64;background:rgba(15,23,42,0.82);color:#FFFFFF;font-size:12px;font-weight:700;padding:7px 12px;border-radius:10px;';
          splashScreen.appendChild(hoursEl);
        }
        hoursEl.textContent = 'Ouvert de ' + (m.kioskOpenTime || '11:00') + ' à ' + (m.kioskCloseTime || '23:00');
        hoursEl.style.display = 'block';
      } else if (hoursEl) {
        hoursEl.style.display = 'none';
      }
    }

    const cartDrawerTitle = document.querySelector('#modal-cart-drawer h2');
    if (cartDrawerTitle && m.kioskCartTitle) cartDrawerTitle.textContent = String(m.kioskCartTitle);

    const cartPromoEl = document.getElementById('cart-menu-promo');
    if (cartPromoEl && String(m.kioskCartPromoBanner || '').trim()) {
      cartPromoEl.textContent = String(m.kioskCartPromoBanner);
      cartPromoEl.classList.remove('hidden');
    }

    const catalogMain = document.getElementById('catalog-main');
    if (catalogMain) {
      let topBanner = document.getElementById('ph-catalog-top-banner');
      const topTxt = String(m.kioskCatalogTopBannerText || '').trim();
      if (topTxt) {
        const bgB = safeHex(m.kioskCatalogTopBannerBg, '#0F172A');
        const txtB = bestTextOn(bgB);
        if (!topBanner) {
          topBanner = document.createElement('div');
          topBanner.id = 'ph-catalog-top-banner';
          topBanner.style.cssText = 'padding:10px 16px;border-radius:12px;font-size:13px;font-weight:800;margin-bottom:14px;text-align:center;';
          catalogMain.prepend(topBanner);
        }
        topBanner.style.background = bgB;
        topBanner.style.color = txtB;
        topBanner.textContent = topTxt;
        topBanner.style.display = 'block';
      } else if (topBanner) {
        topBanner.style.display = 'none';
      }
    }

    const tpeSub = document.getElementById('payment-subtitle');
    if (tpeSub && String(m.kioskTpeWaitHeadline || '').trim()) {
      tpeSub.textContent = String(m.kioskTpeWaitHeadline);
    }

    const searchInpEl = document.getElementById('ph-kiosk-search');
    if (searchInpEl && String(m.kioskSearchPlaceholder || '').trim()) {
      searchInpEl.placeholder = String(m.kioskSearchPlaceholder);
    }
    const upTitle = document.getElementById('upsell-title');
    if (upTitle && String(m.kioskUpsellTitle || '').trim()) upTitle.textContent = String(m.kioskUpsellTitle);
    const upSub = document.getElementById('upsell-subtitle');
    if (upSub && String(m.kioskUpsellSubtitle || '').trim()) upSub.textContent = String(m.kioskUpsellSubtitle);
    const upSkip = document.getElementById('upsell-menu-solo-btn');
    if (upSkip && String(m.kioskUpsellSkipLabel || '').trim()) upSkip.textContent = String(m.kioskUpsellSkipLabel);
    const cntPayBtn = document.getElementById('kiosk-pay-counter-btn');
    if (cntPayBtn && String(m.kioskCounterPayLabel || '').trim()) {
      const span = cntPayBtn.querySelector('span, strong, div') || cntPayBtn;
      if (span === cntPayBtn) cntPayBtn.textContent = String(m.kioskCounterPayLabel);
      else span.textContent = String(m.kioskCounterPayLabel);
    }

    const svcDisabled = m.kioskEnableServiceChoice === false;
    const dineBtn = document.getElementById('btn-dine');
    if (dineBtn && dineBtn.parentElement) dineBtn.parentElement.style.display = svcDisabled ? 'none' : '';
    const badgeType = document.getElementById('badge-type');
    if (badgeType) badgeType.style.display = svcDisabled ? 'none' : '';

    const headerLogo = document.querySelector('#kiosk-app > header [data-wl-logo]');
    if (headerLogo) headerLogo.style.display = m.kioskShowHeaderLogo === false ? 'none' : '';
    const headerSvcSwitch = document.querySelector('#kiosk-app > header #btn-dine')?.parentElement;
    if (headerSvcSwitch && !svcDisabled) headerSvcSwitch.style.display = m.kioskShowHeaderServiceSwitch === false ? 'none' : '';

    const storeTitle = document.getElementById('store-title');
    if (storeTitle) {
      let tagEl = document.getElementById('ph-kiosk-header-tagline');
      const tagTxt = String(m.kioskHeaderTagline || '').trim();
      if (tagTxt) {
        if (!tagEl) {
          tagEl = document.createElement('div');
          tagEl.id = 'ph-kiosk-header-tagline';
          tagEl.style.cssText = 'font-size:11.5px;font-weight:700;opacity:0.78;line-height:1.2;margin-top:1px;';
          storeTitle.insertAdjacentElement('afterend', tagEl);
        }
        tagEl.textContent = tagTxt;
        tagEl.style.display = 'block';
      } else if (tagEl) {
        tagEl.style.display = 'none';
      }
    }

    const splash = document.getElementById('splash-screen');
    const carousel = document.getElementById('attract-carousel');
    const cap = document.getElementById('attract-slide-caption');
    const head = document.getElementById('kiosk-attract-headline');
    const subEl = splash ? splash.querySelector('p.text-base') : null;
    const logoWrap = splash ? splash.querySelector('[data-wl-logo]') : null;
    const ctaSpan = splash ? splash.querySelector('.ph-cta-pulse span') : null;
    const svcTitle = document.querySelector('#service-mode-screen h2');
    const svcDineLbl = document.querySelector('#svc-card-dine .font-display');
    const svcDineSub = document.querySelector('#svc-card-dine span.text-sm');
    const svcTakeLbl = document.querySelector('#svc-card-take .font-display');
    const svcTakeSub = document.querySelector('#svc-card-take span.text-sm');
    const checkoutLbl = document.querySelector('#checkout-btn span:first-child');
    const bsWrap = document.getElementById('kiosk-bestsellers-wrap');
    const tagFilters = document.getElementById('tag-filters');
    const dietBar = document.getElementById('ph-kiosk-studio-bar');

    if (head && m.kioskWelcomeHeadline) head.textContent = String(m.kioskWelcomeHeadline);
    if (subEl && m.kioskAttractSubheadline) subEl.textContent = String(m.kioskAttractSubheadline);
    if (ctaSpan && m.kioskCtaLabel) ctaSpan.textContent = String(m.kioskCtaLabel);
    if (svcTitle && m.kioskServiceHeadline) svcTitle.textContent = String(m.kioskServiceHeadline);
    if (svcDineLbl && m.kioskDineInLabel) svcDineLbl.textContent = String(m.kioskDineInLabel);
    if (svcDineSub && m.kioskDineInSub) svcDineSub.textContent = String(m.kioskDineInSub);
    if (svcTakeLbl && m.kioskTakeawayLabel) svcTakeLbl.textContent = String(m.kioskTakeawayLabel);
    if (svcTakeSub && m.kioskTakeawaySub) svcTakeSub.textContent = String(m.kioskTakeawaySub);
    if (checkoutLbl && m.kioskCheckoutLabel) checkoutLbl.textContent = String(m.kioskCheckoutLabel);
    if (bsWrap) bsWrap.style.display = m.kioskShowBestSellersRail === false ? 'none' : '';
    if (tagFilters) tagFilters.style.display = m.kioskShowTagFilters === false ? 'none' : '';
    if (dietBar) dietBar.style.display = m.kioskShowDietBar === false ? 'none' : '';
    if (logoWrap) logoWrap.style.display = m.kioskShowAttractLogo === false ? 'none' : '';
    if (cap && m.kioskAttractPromoTag) cap.textContent = String(m.kioskAttractPromoTag);

    if (carousel) {
      let gallery = [];
      try {
        const parsed = JSON.parse(String(m.kioskAttractGalleryJson || '[]'));
        if (Array.isArray(parsed)) gallery = parsed.filter((u) => /^https?:\/\//i.test(String(u || '')));
      } catch (_e) {}
      const customImg = String(m.kioskAttractImageUrl || '').trim();
      if (/^https?:\/\//i.test(customImg)) gallery[0] = customImg;
      const slideImgs = carousel.querySelectorAll('.attract-slide img');
      gallery.forEach((url, idx) => {
        if (slideImgs[idx] && slideImgs[idx].src !== url) slideImgs[idx].src = url;
      });
    }

    const vidUrl = String(m.kioskAttractVideoUrl || '').trim();
    const existingVid = document.getElementById('ph-attract-bg-video');
    if (carousel && /^https?:\/\//i.test(vidUrl)) {
      if (!existingVid) {
        const v = document.createElement('video');
        v.id = 'ph-attract-bg-video';
        v.src = vidUrl;
        v.autoplay = true;
        v.muted = true;
        v.loop = true;
        v.playsInline = true;
        v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:2;pointer-events:none;';
        v.addEventListener('error', () => { v.remove(); });
        carousel.appendChild(v);
        v.play().catch(() => {});
      } else if (existingVid.src !== vidUrl) {
        existingVid.src = vidUrl;
        existingVid.play().catch(() => {});
      }
    } else if (existingVid) {
      existingVid.remove();
    }

    let lunchEl = document.getElementById('ph-attract-lunch-pill');
    const showLunch = Boolean(m.__forceShowLunch) || (Boolean(m.kioskShowLunchPromoBtn) && isTimeInRange(m.kioskLunchStart || '11:30', m.kioskLunchEnd || '14:30'));
    if (splash && showLunch && !lunchEl) {
      lunchEl = document.createElement('div');
      lunchEl.id = 'ph-attract-lunch-pill';
      lunchEl.style.cssText = 'position:fixed;top:18px;left:18px;z-index:65;background:#16A34A;color:#FFFFFF;font-size:12.5px;font-weight:800;padding:8px 14px;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,0.25);';
      lunchEl.textContent = tr('Formule du Midi');
      splash.appendChild(lunchEl);
    } else if (lunchEl) {
      lunchEl.style.display = showLunch ? 'block' : 'none';
    }

    const closedMsg = String(m.kioskNightClosedMsg || '').trim();
    const isOpenNow = (!m.__forceShowClosed && isPreview) || !closedMsg || (!m.__forceShowClosed && isTimeInRange(m.kioskOpenTime || '00:00', m.kioskCloseTime || '23:59'));
    let closedOv = document.getElementById('ph-kiosk-closed-overlay');
    if (!isOpenNow && closedMsg) {
      if (!closedOv) {
        closedOv = document.createElement('div');
        closedOv.id = 'ph-kiosk-closed-overlay';
        closedOv.style.cssText = 'position:fixed;inset:0;z-index:200;background:rgba(15,23,42,0.94);color:#FFFFFF;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:32px;';
        document.body.appendChild(closedOv);
      }
      closedOv.innerHTML = '<div style="font-size:32px;font-weight:900;margin-bottom:10px;">Borne momentanément fermée</div><div style="font-size:18px;color:#CBD5E1;max-width:520px;"></div>';
      closedOv.lastChild.textContent = closedMsg;
      closedOv.style.display = 'flex';
    } else if (closedOv) {
      closedOv.style.display = 'none';
    }

    const confirmTitle = document.getElementById('confirm-modal-title');
    const confirmMsg = document.getElementById('confirm-modal-message');
    if (confirmTitle && m.kioskThankYouHeadline) confirmTitle.textContent = String(m.kioskThankYouHeadline);
    if (confirmMsg && m.kioskThankYouSub) confirmMsg.textContent = String(m.kioskThankYouSub);

    if (m.kioskAddBtnLabel) {
      const addTxt = String(m.kioskAddBtnLabel).trim();
      if (addTxt) {
        document.querySelectorAll('#catalog-container [data-card-btn]').forEach((btn) => {
          if (/ajouter|add/i.test(btn.textContent || '')) btn.textContent = addTxt;
        });
      }
    }

    const searchWrap = document.getElementById('ph-kiosk-search-wrap');
    if (searchWrap) searchWrap.style.display = m.kioskEnableSearch === false ? 'none' : 'flex';

    let payBar = document.getElementById('ph-kiosk-pay-badges');
    const bottomBar = document.getElementById('bottom-cart-bar');
    if (bottomBar && m.kioskShowPaymentLogos !== false) {
      if (!payBar) {
        payBar = document.createElement('div');
        payBar.id = 'ph-kiosk-pay-badges';
        payBar.style.cssText = 'font-size:11px;font-weight:700;opacity:0.72;letter-spacing:0.01em;margin-top:2px;';
        const leftInfo = bottomBar.querySelector('#cart-sum')?.parentElement;
        if (leftInfo) leftInfo.appendChild(payBar);
      }
      if (payBar) {
        payBar.textContent = String(m.kioskPaymentBadgesLabel || 'Carte Bancaire • Apple Pay • Tickets Restaurant');
        payBar.style.display = 'block';
      }
    } else if (payBar) {
      payBar.style.display = 'none';
    }

    let qrBox = document.getElementById('ph-attract-qr-box');
    if (splash && m.kioskShowAttractQr) {
      if (!qrBox) {
        qrBox = document.createElement('div');
        qrBox.id = 'ph-attract-qr-box';
        qrBox.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:65;background:rgba(255,255,255,0.96);color:#0F172A;border:1px solid rgba(15,23,42,0.12);border-radius:16px;padding:12px 14px;display:flex;align-items:center;gap:12px;box-shadow:0 12px 32px rgba(15,23,42,0.18);max-width:290px;';
        const qrTarget = encodeURIComponent(window.location.origin + '/?tenant=' + encodeURIComponent(new URLSearchParams(window.location.search).get('tenant') || 'default'));
        qrBox.innerHTML = `<img src="https://api.qrserver.com/v1/create-qr-code/?size=96x96&data=${qrTarget}" alt="QR Code commande mobile" width="60" height="60" style="border-radius:8px;flex-shrink:0;"><div style="font-size:12px;font-weight:800;line-height:1.35;" id="ph-attract-qr-txt"></div>`;
        splash.appendChild(qrBox);
      }
      const qrTxt = document.getElementById('ph-attract-qr-txt');
      if (qrTxt) qrTxt.textContent = String(m.kioskAttractQrLabel || 'Scannez pour commander sur mobile');
      qrBox.style.display = 'flex';
    } else if (qrBox) {
      qrBox.style.display = 'none';
    }

    if (splash) splash.setAttribute('data-attract-tpl', String(m.kioskAttractTemplate || 'split-promo'));
    if (!isPreview && m.kioskShowAttractScreen === false && splash && !splash.classList.contains('hidden')) {
      switchPreviewScreen(svcDisabled ? 'menu' : 'service');
    }
    if (!isPreview && m.kioskDefaultLang && ['fr', 'en', 'es', 'it'].includes(m.kioskDefaultLang) && currentLang === 'fr') {
      setLanguage(m.kioskDefaultLang);
    } else if (currentLang !== 'fr') {
      translateDom();
    }
  }

  function filterProductsByDiet() {
    const cards = document.querySelectorAll('#catalog-container > div');
    const kw = {
      veg: /végé|veggie|margherita|4 fromages|chèvre|salade|falafel|champignon/i,
      halal: /halal|poulet|tenders|steak|merguez|kebab|tacos/i,
      spicy: /épicé|spicy|piment|jalapeno|samouraï|harissa|diavola|chorizo|mexic/i,
      gf: /sans gluten|gluten free|salade|poke|bowl/i
    };
    const q = searchQuery.trim().toLowerCase();
    cards.forEach((c) => {
      const txt = c.textContent || '';
      const dietOk = activeDiet === 'all' || (kw[activeDiet] && kw[activeDiet].test(txt));
      const searchOk = !q || txt.toLowerCase().includes(q);
      c.style.display = (dietOk && searchOk) ? '' : 'none';
    });
  }

  function setLanguage(lang) {
    if (!['fr', 'en', 'es', 'it'].includes(lang)) return;
    currentLang = lang;
    document.querySelectorAll('.ph-lang-pill').forEach((b) => b.classList.toggle('is-active', b.dataset.lang === lang));
    translateDom();
  }

  function openChevaletGridModal() {
    let modal = document.getElementById('ph-chevalet-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'ph-chevalet-modal';
      modal.style.cssText = 'position:fixed;inset:0;z-index:130;background:rgba(15,23,42,0.55);display:none;align-items:center;justify-content:center;padding:16px;';
      modal.innerHTML = `
        <div style="background:#FFFFFF;color:#0F172A;border-radius:24px;padding:22px;width:460px;max-width:95vw;max-height:85vh;overflow-y:auto;box-shadow:0 24px 60px rgba(0,0,0,0.3);">
          <div style="font-size:18px;font-weight:900;margin-bottom:12px;text-align:center;">Choisissez votre N° de chevalet</div>
          <div id="ph-chev-grid" style="display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin-bottom:14px;"></div>
          <button type="button" id="ph-chev-close" style="width:100%;padding:10px;border-radius:12px;border:1px solid #CBD5E1;background:#FFFFFF;font-size:13px;font-weight:700;cursor:pointer;">Fermer</button>
        </div>
      `;
      document.body.appendChild(modal);
      document.getElementById('ph-chev-close').addEventListener('click', () => { modal.style.display = 'none'; });
      modal.addEventListener('click', (e) => {
        const b = e.target.closest('[data-chev-num]');
        if (!b) return;
        selectedChevalet = b.dataset.chevNum;
        const btn = document.getElementById('ph-chevalet-open-btn');
        if (btn) {
          btn.textContent = `Chevalet #${selectedChevalet}`;
          btn.classList.add('is-active');
        }
        modal.style.display = 'none';
      });
    }
    const grid = document.getElementById('ph-chev-grid');
    if (grid) {
      grid.innerHTML = Array.from({ length: chevaletMax }, (_, i) => i + 1)
        .map((n) => `<button type="button" data-chev-num="${n}" style="padding:12px 4px;border-radius:12px;border:1px solid #CBD5E1;background:#F8FAFC;font-size:15px;font-weight:900;cursor:pointer;">${n}</button>`)
        .join('');
    }
    modal.style.display = 'flex';
  }

  function switchPreviewScreen(screen) {
    const splash = document.getElementById('splash-screen');
    const svc = document.getElementById('service-mode-screen');
    const app = document.getElementById('kiosk-app');
    const cartDrawer = document.getElementById('modal-cart-drawer');
    if (cartDrawer && screen !== 'cart') {
      cartDrawer.classList.add('hidden');
      cartDrawer.classList.remove('flex');
    }
    if (screen === 'splash') {
      if (svc) { svc.classList.add('hidden'); svc.classList.remove('flex'); }
      if (app) { app.classList.add('hidden'); app.classList.remove('flex'); }
      if (splash) splash.classList.remove('hidden');
    } else if (screen === 'service') {
      if (splash) splash.classList.add('hidden');
      if (app) { app.classList.add('hidden'); app.classList.remove('flex'); }
      if (svc) { svc.classList.remove('hidden'); svc.classList.add('flex'); }
    } else if (screen === 'menu' || screen === 'cart') {
      if (splash) splash.classList.add('hidden');
      if (svc) { svc.classList.add('hidden'); svc.classList.remove('flex'); }
      if (app) { app.classList.remove('hidden'); app.classList.add('flex'); }
      if (screen === 'cart' && cartDrawer) {
        cartDrawer.classList.remove('hidden');
        cartDrawer.classList.add('flex');
      }
    }
  }

  function injectKioskUX() {
    if (!document.getElementById('ph-splash-lang-bar')) {
      const langBar = document.createElement('div');
      langBar.id = 'ph-splash-lang-bar';
      langBar.innerHTML = ['fr', 'en', 'es', 'it'].map((l) =>
        `<button type="button" class="ph-lang-pill ${l === 'fr' ? 'is-active' : ''}" data-lang="${l}">${l.toUpperCase()}</button>`
      ).join('');
      document.body.appendChild(langBar);
      langBar.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-lang]');
        if (btn) setLanguage(btn.dataset.lang);
      });
    }

    const svcFooter = document.querySelector('#service-mode-screen > div:last-child');
    if (svcFooter && !document.getElementById('ph-svc-help-btn')) {
      const sHelp = document.createElement('button');
      sHelp.type = 'button';
      sHelp.id = 'ph-svc-help-btn';
      sHelp.className = 'kiosk-diet-btn';
      sHelp.style.cssText = 'background:#FEF3C7;color:#92400E;border-color:#FCD34D;font-weight:800;';
      sHelp.textContent = "Besoin d'aide ?";
      sHelp.addEventListener('click', (e) => sendStaffHelpRequest(e.currentTarget));
      svcFooter.insertBefore(sHelp, svcFooter.children[1] || null);
    }

    const app = document.getElementById('kiosk-app');
    if (app && !document.getElementById('ph-kiosk-studio-bar')) {
      const bar = document.createElement('div');
      bar.id = 'ph-kiosk-studio-bar';
      bar.className = 'kiosk-studio-bar';
      bar.innerHTML = `
        <div class="flex items-center gap-1.5 flex-wrap">
          <button type="button" class="kiosk-diet-btn is-active" data-diet="all">Tous</button>
          <button type="button" class="kiosk-diet-btn" data-diet="veg">Végétarien</button>
          <button type="button" class="kiosk-diet-btn" data-diet="halal">Halal</button>
          <button type="button" class="kiosk-diet-btn" data-diet="spicy">Épicé</button>
          <button type="button" class="kiosk-diet-btn" data-diet="gf">Sans gluten</button>
        </div>
        <div class="ml-auto flex items-center gap-2 flex-wrap">
          <button type="button" id="ph-chevalet-open-btn" class="kiosk-diet-btn" style="display:none;">Chevalet</button>
          <button type="button" id="ph-help-staff-btn" class="kiosk-diet-btn" style="background:#FFFFFF;color:#141416;border-color:rgba(20,20,22,0.16);">Besoin d'aide</button>
          <button type="button" id="ph-cancel-all-btn" class="kiosk-diet-btn" style="background:#FFFFFF;color:#B91C1C;border-color:rgba(185,28,28,0.22);">Tout annuler</button>
        </div>
      `;
      const header = app.querySelector('header');
      if (header && header.nextSibling) app.insertBefore(bar, header.nextSibling);
      else app.prepend(bar);

      const searchInp = document.getElementById('ph-kiosk-search');
      if (searchInp) {
        searchInp.addEventListener('input', (e) => {
          searchQuery = e.target.value || '';
          filterProductsByDiet();
        });
      }

      bar.addEventListener('click', (e) => {
        const dBtn = e.target.closest('[data-diet]');
        if (dBtn) {
          activeDiet = dBtn.dataset.diet;
          bar.querySelectorAll('[data-diet]').forEach((b) => b.classList.toggle('is-active', b === dBtn));
          filterProductsByDiet();
        }
      });

      document.getElementById('ph-chevalet-open-btn').addEventListener('click', openChevaletGridModal);
      document.getElementById('ph-cancel-all-btn').addEventListener('click', () => {
        const homeBtn = document.querySelector('[data-kiosk-act="show-splash"], [data-kiosk-act="reset-after-pay"]');
        if (homeBtn) homeBtn.click();
      });
      document.getElementById('ph-help-staff-btn').addEventListener('click', (e) => sendStaffHelpRequest(e.currentTarget));
    }

    const splashEl = document.getElementById('splash-screen');
    const svcEl = document.getElementById('service-mode-screen');
    const syncLangVis = () => {
      const lb = document.getElementById('ph-splash-lang-bar');
      if (!lb) return;
      const onSplash = Boolean(splashEl && !splashEl.classList.contains('hidden'));
      const onSvc = Boolean(svcEl && !svcEl.classList.contains('hidden'));
      if (lastModules.kioskEnableLangs === false || (lastModules.kioskHideLangOnSplash && onSplash) || (!onSplash && !onSvc)) {
        lb.style.display = 'none';
      } else {
        lb.style.display = 'flex';
      }
    };
    if (splashEl) {
      new MutationObserver(() => {
        const onSplash = !splashEl.classList.contains('hidden');
        if (onSplash && currentLang !== 'fr') setLanguage('fr');
        syncLangVis();
      }).observe(splashEl, { attributes: true, attributeFilter: ['class'] });

      splashEl.addEventListener('click', () => {
        if (lastModules.kioskEnableServiceChoice === false) {
          setTimeout(() => switchPreviewScreen('menu'), 40);
        }
      }, { capture: true });
    }
    if (svcEl) {
      new MutationObserver(syncLangVis).observe(svcEl, { attributes: true, attributeFilter: ['class'] });
    }
    syncLangVis();
  }

  function syncNewYorkMarketCards() {
    const isNym = document.body && document.body.getAttribute('data-kiosk-theme') === 'poke';
    const cards = document.querySelectorAll('#catalog-container > div');
    if (!isNym) {
      cards.forEach((c) => {
        c.classList.remove('is-nym-in-cart');
        const st = c.querySelector('.ph-nym-stepper');
        if (st) st.remove();
      });
      return;
    }
    const bridge = window.__phKioskCartBridge;
    const cartItems = bridge && typeof bridge.getCart === 'function' ? bridge.getCart() : [];
    const qtyByPid = {};
    cartItems.forEach((it) => {
      const k = String(it.id);
      qtyByPid[k] = (qtyByPid[k] || 0) + (Number(it.qty) || 0);
    });

    cards.forEach((card, idx) => {
      card.style.animationDelay = Math.min(idx * 22, 180) + 'ms';
      const pid = card.dataset.productId;
      if (!pid || card.dataset.out === '1') return;
      const footer = card.lastElementChild;
      if (!footer) return;
      const qty = qtyByPid[String(pid)] || 0;
      card.classList.toggle('is-nym-in-cart', qty > 0);

      let stepper = footer.querySelector('.ph-nym-stepper');
      if (!stepper) {
        stepper = document.createElement('div');
        stepper.className = 'ph-nym-stepper';
        footer.appendChild(stepper);
      }

      const stateKey = qty > 0 ? 'qty:' + qty : 'zero';
      if (stepper.dataset.stateKey === stateKey) return;
      stepper.dataset.stateKey = stateKey;

      if (qty <= 0) {
        stepper.innerHTML = '<button type="button" class="ph-nym-add-circle" aria-label="Ajouter au panier"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button>';
        stepper.querySelector('.ph-nym-add-circle').addEventListener('click', (e) => {
          e.stopPropagation();
          if (window.__phKioskCartBridge) window.__phKioskCartBridge.addOrOpen(pid, card);
          else card.click();
        });
      } else {
        stepper.innerHTML = `
          <div class="ph-nym-qty-pill">
            <button type="button" class="ph-nym-qty-btn is-minus" aria-label="Retirer un">−</button>
            <span class="ph-nym-qty-val">${qty}</span>
            <button type="button" class="ph-nym-qty-btn is-plus" aria-label="Ajouter un">+</button>
          </div>
        `;
        stepper.querySelector('.is-minus').addEventListener('click', (e) => {
          e.stopPropagation();
          if (window.__phKioskCartBridge) window.__phKioskCartBridge.changeProductQty(pid, -1, card);
        });
        stepper.querySelector('.is-plus').addEventListener('click', (e) => {
          e.stopPropagation();
          if (window.__phKioskCartBridge) window.__phKioskCartBridge.changeProductQty(pid, 1, card);
        });
      }
    });
  }

  function ensureNextGenTrayDom() {
    let tray = document.getElementById('ph-nextgen-tray');
    if (tray) return tray;
    const catMain = document.getElementById('catalog-main');
    if (!catMain || !catMain.parentElement) return null;
    tray = document.createElement('aside');
    tray.id = 'ph-nextgen-tray';
    tray.setAttribute('aria-label', 'Mon Plateau en direct');
    tray.innerHTML = `
      <div class="ph-ng-tray-head">
        <div class="ph-ng-tray-title-wrap">
          <span class="ph-ng-tray-title">Mon Plateau</span>
          <span id="ph-ng-tray-count" class="ph-ng-tray-count">0</span>
        </div>
        <button type="button" id="ph-ng-tray-clear" class="ph-ng-tray-clear" style="display:none;">Vider</button>
      </div>
      <div id="ph-ng-tray-list" class="ph-ng-tray-list"></div>
      <div class="ph-ng-tray-foot">
        <button type="button" id="ph-ng-promo-link" class="ph-ng-promo-link">Code promo &amp; Fidélité</button>
        <div class="ph-ng-total-line">
          <span class="ph-ng-total-lbl">Total commande</span>
          <span id="ph-ng-total-val" class="ph-ng-total-val">0,00 €</span>
        </div>
        <button type="button" id="ph-ng-pay-btn" class="ph-ng-pay-btn">VALIDER &amp; PAYER</button>
      </div>
    `;
    catMain.parentElement.appendChild(tray);

    document.getElementById('ph-ng-tray-clear')?.addEventListener('click', () => {
      if (window.__phKioskCartBridge) window.__phKioskCartBridge.clearCart();
    });
    document.getElementById('ph-ng-promo-link')?.addEventListener('click', () => {
      if (window.__phKioskCartBridge) window.__phKioskCartBridge.openDrawer();
    });
    document.getElementById('ph-ng-pay-btn')?.addEventListener('click', () => {
      if (window.__phKioskCartBridge) window.__phKioskCartBridge.triggerCheckout();
    });
    tray.querySelector('#ph-ng-tray-list')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ng-row]');
      if (!btn || !window.__phKioskCartBridge) return;
      window.__phKioskCartBridge.updateRowQty(btn.dataset.ngRow, Number(btn.dataset.ngDelta || 0));
    });
    return tray;
  }

  function syncNextGenTray(pulseCount) {
    const isMcdo = document.body && document.body.getAttribute('data-kiosk-theme') === 'mcdo';
    if (!isMcdo) return;
    const tray = ensureNextGenTrayDom();
    if (!tray) return;

    const bridge = window.__phKioskCartBridge;
    const items = bridge && typeof bridge.getCart === 'function' ? bridge.getCart() : [];
    const totalItems = items.reduce((s, it) => s + (Number(it.qty) || 0), 0);
    const totalTxt = (bridge && typeof bridge.getTotalText === 'function' ? bridge.getTotalText() : null)
      || document.getElementById('cart-sum')?.textContent || '0,00 €';

    const countEl = document.getElementById('ph-ng-tray-count');
    if (countEl) {
      countEl.textContent = String(totalItems);
      if (pulseCount) {
        countEl.classList.remove('is-pulsing');
        void countEl.offsetWidth;
        countEl.classList.add('is-pulsing');
      }
    }
    const clearEl = document.getElementById('ph-ng-tray-clear');
    if (clearEl) clearEl.style.display = totalItems > 0 ? 'inline-flex' : 'none';
    const totalEl = document.getElementById('ph-ng-total-val');
    if (totalEl) totalEl.textContent = totalTxt;
    const payEl = document.getElementById('ph-ng-pay-btn');
    if (payEl) {
      payEl.classList.toggle('is-ready', totalItems > 0);
      const customLbl = String(lastModules.kioskCheckoutLabel || '').trim();
      payEl.textContent = customLbl || 'VALIDER & PAYER';
    }

    const listEl = document.getElementById('ph-ng-tray-list');
    if (!listEl) return;
    listEl.innerHTML = '';
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'ph-ng-tray-empty';
      empty.innerHTML = '<svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="margin:0 auto 10px;display:block;"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg><div style="font-size:14px;font-weight:800;color:#334155;margin-bottom:4px;">Plateau vide</div><div style="font-size:12px;line-height:1.4;">Touchez un plat au centre pour l\'ajouter ici en direct.</div>';
      listEl.appendChild(empty);
      return;
    }

    items.forEach((it) => {
      const row = document.createElement('div');
      row.className = 'ph-ng-tray-row';

      const top = document.createElement('div');
      top.className = 'ph-ng-row-top';
      const nameSpan = document.createElement('div');
      nameSpan.className = 'ph-ng-row-name';
      nameSpan.textContent = String(it.name || 'Article');
      const priceSpan = document.createElement('div');
      priceSpan.className = 'ph-ng-row-price';
      const lineTotal = ((Number(it.price) || 0) * (Number(it.qty) || 1)).toFixed(2).replace('.', ',') + ' €';
      priceSpan.textContent = lineTotal;
      top.appendChild(nameSpan);
      top.appendChild(priceSpan);

      const ctrl = document.createElement('div');
      ctrl.className = 'ph-ng-row-ctrl';
      const bMinus = document.createElement('button');
      bMinus.type = 'button';
      bMinus.className = 'ph-ng-qbtn';
      bMinus.dataset.ngRow = String(it.rowId || '');
      bMinus.dataset.ngDelta = '-1';
      bMinus.textContent = '−';

      const qVal = document.createElement('span');
      qVal.className = 'ph-ng-qval';
      qVal.textContent = String(it.qty || 1);

      const bPlus = document.createElement('button');
      bPlus.type = 'button';
      bPlus.className = 'ph-ng-qbtn is-plus';
      bPlus.dataset.ngRow = String(it.rowId || '');
      bPlus.dataset.ngDelta = '1';
      bPlus.textContent = '+';

      ctrl.appendChild(bMinus);
      ctrl.appendChild(qVal);
      ctrl.appendChild(bPlus);

      row.appendChild(top);
      row.appendChild(ctrl);
      listEl.appendChild(row);
    });
  }

  function syncTokyoShokuken(flashPid) {
    const isTk = document.body && document.body.getAttribute('data-kiosk-theme') === 'izakaya';
    const cards = document.querySelectorAll('#catalog-container > div');
    if (!isTk) {
      cards.forEach((c) => {
        c.classList.remove('is-tk-active', 'is-tk-flash');
        c.querySelectorAll('.ph-tk-code, .ph-tk-qty-wrap').forEach((el) => el.remove());
      });
      return;
    }

    const bridge = window.__phKioskCartBridge;
    const cartItems = bridge && typeof bridge.getCart === 'function' ? bridge.getCart() : [];
    const qtyByPid = {};
    cartItems.forEach((it) => {
      const k = String(it.id);
      qtyByPid[k] = (qtyByPid[k] || 0) + (Number(it.qty) || 0);
    });

    const codeByPid = {};
    let visIdx = 0;
    cards.forEach((card) => {
      if (card.style.display === 'none') return;
      const rowLetter = String.fromCharCode(65 + Math.floor(visIdx / 4));
      const colNum = (visIdx % 4) + 1;
      const code = rowLetter + colNum;
      visIdx++;

      const pid = String(card.dataset.productId || '');
      if (pid) codeByPid[pid] = code;
      card.dataset.shokukenCode = code;

      const mediaBox = card.querySelector('div > div:first-child');
      if (mediaBox) {
        let codeEl = mediaBox.querySelector('.ph-tk-code');
        if (!codeEl) {
          codeEl = document.createElement('span');
          codeEl.className = 'ph-tk-code';
          mediaBox.appendChild(codeEl);
        }
        codeEl.textContent = code;

        const qty = pid ? (qtyByPid[pid] || 0) : 0;
        card.classList.toggle('is-tk-active', qty > 0);
        if (flashPid && String(flashPid) === pid) {
          card.classList.remove('is-tk-flash');
          void card.offsetWidth;
          card.classList.add('is-tk-flash');
        }

        let qtyWrap = mediaBox.querySelector('.ph-tk-qty-wrap');
        if (qty > 0) {
          if (!qtyWrap) {
            qtyWrap = document.createElement('div');
            qtyWrap.className = 'ph-tk-qty-wrap';
            mediaBox.appendChild(qtyWrap);
          }
          if (qtyWrap.dataset.qty !== String(qty)) {
            qtyWrap.dataset.qty = String(qty);
            qtyWrap.innerHTML = '';
            const lbl = document.createElement('span');
            lbl.textContent = '×' + qty;
            const mBtn = document.createElement('button');
            mBtn.type = 'button';
            mBtn.className = 'ph-tk-qty-minus';
            mBtn.setAttribute('aria-label', 'Retirer un');
            mBtn.textContent = '−';
            mBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              if (window.__phKioskCartBridge) window.__phKioskCartBridge.changeProductQty(pid, -1, card);
            });
            qtyWrap.appendChild(lbl);
            qtyWrap.appendChild(mBtn);
          }
        } else if (qtyWrap) {
          qtyWrap.remove();
        }
      }
    });

    const dock = document.getElementById('bottom-cart-bar');
    if (dock) {
      let rail = document.getElementById('ph-tk-chips-rail');
      if (!rail) {
        rail = document.createElement('div');
        rail.id = 'ph-tk-chips-rail';
        const checkoutBtn = document.getElementById('checkout-btn');
        if (checkoutBtn && checkoutBtn.parentElement === dock) dock.insertBefore(rail, checkoutBtn);
        else dock.appendChild(rail);
        rail.addEventListener('click', (e) => {
          const xBtn = e.target.closest('[data-tk-row]');
          if (!xBtn || !window.__phKioskCartBridge) return;
          e.stopPropagation();
          window.__phKioskCartBridge.updateRowQty(xBtn.dataset.tkRow, -1);
        });
      }
      rail.innerHTML = '';
      if (!cartItems.length) {
        const empty = document.createElement('span');
        empty.className = 'ph-tk-chip-empty';
        empty.textContent = 'Touchez une case (A1, A2...) pour ajouter un ticket';
        rail.appendChild(empty);
      } else {
        cartItems.forEach((it) => {
          const chip = document.createElement('div');
          chip.className = 'ph-tk-chip';
          const c = codeByPid[String(it.id)];
          if (c) {
            const cSpan = document.createElement('span');
            cSpan.className = 'ph-tk-chip-code';
            cSpan.textContent = c;
            chip.appendChild(cSpan);
          }
          const nSpan = document.createElement('span');
          const shortName = String(it.name || 'Article');
          nSpan.textContent = (shortName.length > 18 ? shortName.slice(0, 17) + '…' : shortName) + ' ×' + (it.qty || 1);
          chip.appendChild(nSpan);
          const xBtn = document.createElement('button');
          xBtn.type = 'button';
          xBtn.className = 'ph-tk-chip-x';
          xBtn.dataset.tkRow = String(it.rowId || '');
          xBtn.setAttribute('aria-label', 'Retirer');
          xBtn.textContent = '✕';
          chip.appendChild(xBtn);
          rail.appendChild(chip);
        });
      }
    }
  }

  window.addEventListener('ph:kiosk-cart-updated', (e) => {
    syncNewYorkMarketCards();
    syncNextGenTray(true);
    const items = e?.detail?.items || [];
    const lastId = items.length ? items[items.length - 1].id : '';
    syncTokyoShokuken(lastId);
    const total = Number(e?.detail?.totalItems || 0);
    if (total > 0 && lastModules.kioskCartBumpAnim !== false) {
      const dock = document.getElementById('bottom-cart-bar');
      if (dock) {
        dock.classList.remove('is-nym-bumping');
        void dock.offsetWidth;
        dock.classList.add('is-nym-bumping');
      }
    }
  });

  function syncTrattoriaRows() {
    const isTrat = document.body && document.body.getAttribute('data-kiosk-theme') === 'trattoria';
    const cards = document.querySelectorAll('#catalog-container > div');
    if (!isTrat) {
      cards.forEach((c) => c.querySelectorAll('.ph-trat-ing-btn, .ph-trat-drawer').forEach((el) => el.remove()));
      return;
    }
    cards.forEach((card) => {
      if (card.querySelector('.ph-trat-ing-btn')) return;
      const bodyWrap = card.querySelector('div > div:nth-child(2)');
      if (!bodyWrap) return;
      const desc = bodyWrap.querySelector('p')?.textContent?.trim() || '';
      const allerg = bodyWrap.querySelector('div')?.textContent?.trim() || '';
      if (!desc && !allerg) return;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ph-trat-ing-btn';
      btn.textContent = 'Ingrédients';

      const drawer = document.createElement('div');
      drawer.className = 'ph-trat-drawer';
      const parts = [];
      if (desc) parts.push('Recette : ' + desc);
      if (allerg) parts.push('Allergènes : ' + allerg);
      drawer.textContent = parts.join(' — ');

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = drawer.classList.toggle('is-open');
        btn.textContent = open ? 'Masquer' : 'Ingrédients';
      });
      bodyWrap.appendChild(btn);
      card.appendChild(drawer);
    });
  }

  function syncSeoulGallery() {
    const isSeoul = document.body && document.body.getAttribute('data-kiosk-theme') === 'sweet';
    const list = document.getElementById('category-sidebar-list');
    let ind = document.getElementById('ph-seoul-cat-indicator');
    if (!isSeoul) {
      if (ind) ind.remove();
      return;
    }
    if (list) {
      if (!ind) {
        ind = document.createElement('div');
        ind.id = 'ph-seoul-cat-indicator';
        list.appendChild(ind);
      }
      const moveIndicator = () => {
        const active = list.querySelector('.cat-pill.is-active');
        if (!active || !ind) return;
        ind.style.width = active.offsetWidth + 'px';
        ind.style.transform = 'translate3d(' + active.offsetLeft + 'px, 0, 0)';
      };
      requestAnimationFrame(moveIndicator);
      if (!list.__phSeoulBound) {
        list.__phSeoulBound = true;
        list.addEventListener('click', () => setTimeout(moveIndicator, 25));
        window.addEventListener('resize', moveIndicator);
      }
    }
    document.querySelectorAll('#catalog-container > div').forEach((card, idx) => {
      card.style.animationDelay = Math.min(idx * 24, 160) + 'ms';
    });
  }

  function syncCantinaNight() {
    const isCantina = document.body && document.body.getAttribute('data-kiosk-theme') === 'neon';
    const cards = document.querySelectorAll('#catalog-container > div');
    if (!isCantina) {
      cards.forEach((c) => c.querySelectorAll('.ph-cn-heat-meter').forEach((el) => el.remove()));
      return;
    }
    const hotRe = /diavola|piment|jalapeno|harissa|habanero|chili|extra\s*hot/i;
    const medRe = /épicé|spicy|samouraï|chorizo|mexic|cajun|buffalo|poivre/i;
    const mildRe = /barbecue|bbq|fumé|tex|burger|tacos|chicken|wings/i;
    cards.forEach((card) => {
      if (card.querySelector('.ph-cn-heat-meter')) return;
      const bodyWrap = card.querySelector('div > div:nth-child(2)');
      if (!bodyWrap) return;
      const txt = card.textContent || '';
      let lvl = 0;
      let lbl = '';
      if (hotRe.test(txt)) { lvl = 3; lbl = 'Intense'; }
      else if (medRe.test(txt)) { lvl = 2; lbl = 'Épicé'; }
      else if (mildRe.test(txt)) { lvl = 1; lbl = 'Relevé'; }
      if (!lvl) return;

      const meter = document.createElement('div');
      meter.className = 'ph-cn-heat-meter';
      const bars = document.createElement('span');
      bars.className = 'ph-cn-heat-bars';
      for (let i = 1; i <= 3; i++) {
        const b = document.createElement('span');
        b.className = 'ph-cn-heat-bar' + (i <= lvl ? (lvl === 3 && i === 3 ? ' is-hot' : ' is-lit') : '');
        bars.appendChild(b);
      }
      const txtEl = document.createElement('span');
      txtEl.className = 'ph-cn-heat-lbl';
      txtEl.textContent = lbl;
      meter.appendChild(bars);
      meter.appendChild(txtEl);
      bodyWrap.appendChild(meter);
    });
  }

  function syncAtelierBoulanger() {
    const isKraft = document.body && document.body.getAttribute('data-kiosk-theme') === 'kraft';
    const existing = document.getElementById('ph-kraft-time-banner');
    if (!isKraft) {
      if (existing) existing.remove();
      return;
    }
    const catalogMain = document.getElementById('catalog-main');
    if (!catalogMain) return;
    let banner = existing;
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'ph-kraft-time-banner';
      catalogMain.prepend(banner);
    }
    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();
    let title = 'Service du soir';
    let sub = 'Pains, recettes chaudes et desserts disponibles au comptoir';
    if (mins < 11 * 60 + 30) {
      title = 'Fournée du matin';
      sub = 'Préparations fraîches du matin et boissons chaudes';
    } else if (mins < 15 * 60) {
      title = 'Service déjeuner';
      sub = 'Formules midi, plats du comptoir et accompagnements';
    } else if (mins < 18 * 60 + 30) {
      title = 'Pause goûter';
      sub = 'Douceurs, desserts maison et boissons fraîches ou chaudes';
    }
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    banner.innerHTML = '<div><div class="ph-kraft-tb-title"></div><div class="ph-kraft-tb-sub"></div></div><div class="ph-kraft-tb-clock"></div>';
    banner.querySelector('.ph-kraft-tb-title').textContent = title;
    banner.querySelector('.ph-kraft-tb-sub').textContent = sub;
    banner.querySelector('.ph-kraft-tb-clock').textContent = 'Service ' + hh + ':' + mm;
  }

  let ggActiveFilter = 'all';
  function applyGrabAndGoFilter() {
    const cards = document.querySelectorAll('#catalog-container > div');
    const protRe = /poulet|chicken|bœuf|steak|tenders|wings|burger|kebab|merguez|thon|saumon|viande/i;
    const vegRe = /végé|veggie|margherita|fromage|chèvre|salade|falafel|champignon/i;
    const menuRe = /menu|box|formule|duo|solo|famille/i;
    let shown = 0;
    cards.forEach((c) => {
      const txt = c.textContent || '';
      let ok = true;
      if (ggActiveFilter === 'protein') ok = protRe.test(txt);
      else if (ggActiveFilter === 'veg') ok = vegRe.test(txt);
      else if (ggActiveFilter === 'under10') {
        const pTxt = c.querySelector('span.font-display.text-2xl')?.textContent || '';
        const val = parseFloat(pTxt.replace(',', '.').replace(/[^0-9.]/g, ''));
        ok = !isNaN(val) && val > 0 && val <= 10;
      } else if (ggActiveFilter === 'menu') ok = menuRe.test(txt);
      c.style.display = ok ? '' : 'none';
      if (ok) shown++;
    });
    const cnt = document.getElementById('ph-gg-count');
    if (cnt) cnt.textContent = shown + (shown > 1 ? ' articles' : ' article');
  }

  function syncGrabAndGo() {
    const isGg = document.body && document.body.getAttribute('data-kiosk-theme') === 'chicken';
    const existing = document.getElementById('ph-gg-filter-bar');
    if (!isGg) {
      if (existing) {
        existing.remove();
        ggActiveFilter = 'all';
        document.querySelectorAll('#catalog-container > div').forEach((c) => { c.style.display = ''; });
      }
      return;
    }
    const catalogMain = document.getElementById('catalog-main');
    if (!catalogMain) return;
    let bar = existing;
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'ph-gg-filter-bar';
      const filters = [
        { id: 'all', lbl: 'Tout voir' },
        { id: 'protein', lbl: 'Protéiné' },
        { id: 'veg', lbl: 'Végétarien' },
        { id: 'under10', lbl: 'Moins de 10 €' },
        { id: 'menu', lbl: 'Menus & Box' }
      ];
      const pillsWrap = document.createElement('div');
      pillsWrap.className = 'ph-gg-pills';
      filters.forEach((f) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ph-gg-pill' + (f.id === ggActiveFilter ? ' is-active' : '');
        btn.dataset.ggFilter = f.id;
        btn.textContent = f.lbl;
        pillsWrap.appendChild(btn);
      });
      const cnt = document.createElement('span');
      cnt.id = 'ph-gg-count';
      cnt.className = 'ph-gg-count';
      bar.appendChild(pillsWrap);
      bar.appendChild(cnt);
      bar.addEventListener('click', (e) => {
        const b = e.target.closest('[data-gg-filter]');
        if (!b) return;
        ggActiveFilter = b.dataset.ggFilter;
        bar.querySelectorAll('.ph-gg-pill').forEach((p) => p.classList.toggle('is-active', p === b));
        applyGrabAndGoFilter();
      });
      catalogMain.prepend(bar);
    }
    applyGrabAndGoFilter();
  }

  function syncGrandeBrasserie() {
    const isBras = document.body && document.body.getAttribute('data-kiosk-theme') === 'brasserie';
    const existing = document.getElementById('ph-bras-chef-hero');
    if (!isBras) {
      if (existing) existing.remove();
      return;
    }
    const catalogMain = document.getElementById('catalog-main');
    const firstCard = document.querySelector('#catalog-container > div[data-product-id]:not([data-out="1"])');
    if (!catalogMain || !firstCard) {
      if (existing) existing.remove();
      return;
    }
    const pid = firstCard.dataset.productId;
    const imgSrc = firstCard.querySelector('img')?.src || '';
    const title = firstCard.querySelector('h3')?.textContent?.trim() || 'Plat signature';
    const desc = firstCard.querySelector('p')?.textContent?.trim() || 'Préparé à la commande selon la recette de la maison.';
    const price = firstCard.querySelector('span.font-display.text-2xl')?.textContent?.trim() || '';

    let hero = existing;
    if (!hero) {
      hero = document.createElement('div');
      hero.id = 'ph-bras-chef-hero';
      catalogMain.prepend(hero);
    }
    hero.innerHTML = `
      <div class="ph-bras-hero-media"><img alt=""></div>
      <div class="ph-bras-hero-body">
        <div>
          <div class="ph-bras-hero-tag">Suggestion du Chef</div>
          <div class="ph-bras-hero-name"></div>
          <div class="ph-bras-hero-desc"></div>
        </div>
        <div class="ph-bras-hero-foot">
          <span class="ph-bras-hero-price"></span>
          <button type="button" class="ph-bras-hero-btn">Commander</button>
        </div>
      </div>
    `;
    const imgEl = hero.querySelector('img');
    if (imgEl && imgSrc) imgEl.src = imgSrc;
    hero.querySelector('.ph-bras-hero-name').textContent = title;
    hero.querySelector('.ph-bras-hero-desc').textContent = desc;
    hero.querySelector('.ph-bras-hero-price').textContent = price;
    hero.onclick = () => {
      if (window.__phKioskCartBridge) window.__phKioskCartBridge.addOrOpen(pid, hero);
      else firstCard.click();
    };
  }

  window.onKioskCatalogRendered = function () {
    if (activeDiet !== 'all' || searchQuery.trim()) filterProductsByDiet();
    if (currentLang !== 'fr') translateDom();
    if (lastModules.kioskAddBtnLabel) {
      const addTxt = String(lastModules.kioskAddBtnLabel).trim();
      if (addTxt) {
        document.querySelectorAll('#catalog-container [data-card-btn]').forEach((btn) => {
          if (/ajouter|add/i.test(btn.textContent || '')) btn.textContent = addTxt;
        });
      }
    }
    syncNewYorkMarketCards();
    syncTokyoShokuken();
    syncTrattoriaRows();
    syncSeoulGallery();
    syncCantinaNight();
    syncGrabAndGo();
    syncGrandeBrasserie();
  };

  document.addEventListener('click', (e) => {
    if (e.target && e.target.closest('button')) playTouchBeep();
  }, { passive: true });
  document.addEventListener('contextmenu', (e) => {
    if (!isPreview && lastModules.kioskKioskLockMode) e.preventDefault();
  });

  let inspectMode = true;
  let inspectBox = null;
  let inspectLabel = null;
  let hoveredZone = null;

  const ZONE_SELECTORS = [
    { zone: 'splash-cta', sel: '#splash-screen .ph-cta-pulse', label: 'Bouton d\'action' },
    { zone: 'splash-hero', sel: '#kiosk-attract-headline', label: 'Titre d\'accueil' },
    { zone: 'splash-hero', sel: '#attract-slide-caption', label: 'Bandeau promo' },
    { zone: 'splash-hero', sel: '#splash-screen', label: 'Écran d\'accueil' },
    { zone: 'cart-drawer', sel: '#ph-nextgen-tray', label: 'Plateau en Direct' },
    { zone: 'cart-drawer', sel: '#modal-cart-drawer > div', label: 'Tiroir Panier' },
    { zone: 'service-screen', sel: '#svc-card-dine, #svc-card-take, #service-mode-screen h2', label: 'Choix du Service' },
    { zone: 'service-screen', sel: '#service-mode-screen', label: 'Écran Service' },
    { zone: 'header', sel: '#kiosk-app > header', label: 'En-tête & Logo' },
    { zone: 'dietbar', sel: '#ph-kiosk-studio-bar', label: 'Recherche & Régimes' },
    { zone: 'sidebar', sel: '#category-sidebar', label: 'Menu & Catégories' },
    { zone: 'bestsellers', sel: '#kiosk-bestsellers-wrap', label: 'Top Ventes' },
    { zone: 'card', sel: '#catalog-container > div', label: 'Cartes Produits' },
    { zone: 'dock', sel: '#bottom-cart-bar', label: 'Dock Panier' }
  ];

  function ensureInspectOverlay() {
    if (inspectBox) return;
    inspectBox = document.createElement('div');
    inspectBox.id = 'ph-inspect-box';
    inspectBox.style.cssText = 'position:fixed;pointer-events:none;z-index:99999;border:3px solid rgba(15,23,42,0.88);background:transparent;border-radius:18px;display:none;transition:all 0.14s cubic-bezier(0.22,1,0.36,1);box-sizing:border-box;box-shadow:0 0 0 3px rgba(255,255,255,0.92), 0 12px 32px rgba(15,23,42,0.14);';
    inspectLabel = document.createElement('div');
    inspectLabel.style.cssText = 'position:absolute;top:-52px;left:0;display:inline-flex;align-items:center;gap:10px;background:rgba(15,23,42,0.92);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);color:#FFFFFF;font-family:\'Plus Jakarta Sans\',-apple-system,sans-serif;font-size:24px;font-weight:700;line-height:1.2;padding:9px 16px;border-radius:11px;border:1px solid rgba(255,255,255,0.22);white-space:nowrap;box-shadow:0 10px 28px rgba(15,23,42,0.24);';
    inspectBox.appendChild(inspectLabel);
    document.body.appendChild(inspectBox);
  }

  function hideInspectOverlay() {
    hoveredZone = null;
    if (inspectBox) inspectBox.style.display = 'none';
  }

  if (isPreview) {
    document.addEventListener('mousemove', (e) => {
      if (!inspectMode) { hideInspectOverlay(); return; }
      let matched = null;
      let targetEl = null;
      for (const item of ZONE_SELECTORS) {
        const el = e.target && e.target.closest ? e.target.closest(item.sel) : null;
        if (el) { matched = item; targetEl = el; break; }
      }
      if (!matched || !targetEl) { hideInspectOverlay(); return; }
      ensureInspectOverlay();
      const r = targetEl.getBoundingClientRect();
      hoveredZone = matched.zone;
      const pad = 4;
      inspectBox.style.display = 'block';
      inspectBox.style.left = Math.max(6, r.left - pad) + 'px';
      inspectBox.style.top = Math.max(6, r.top - pad) + 'px';
      inspectBox.style.width = Math.max(44, Math.min(window.innerWidth - 12, r.width + pad * 2)) + 'px';
      inspectBox.style.height = Math.max(44, Math.min(window.innerHeight - 12, r.height + pad * 2)) + 'px';
      inspectLabel.style.top = r.top < 64 ? '12px' : '-54px';
      inspectLabel.style.left = r.left > window.innerWidth - 460 ? 'auto' : '0';
      inspectLabel.style.right = r.left > window.innerWidth - 460 ? '0' : 'auto';
      inspectLabel.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg><span></span>';
      inspectLabel.lastElementChild.textContent = matched.label + '  ·  Modifier';
    }, { passive: true });

    document.addEventListener('mouseleave', hideInspectOverlay);

    document.addEventListener('click', (e) => {
      if (!inspectMode || !hoveredZone) return;
      e.preventDefault();
      e.stopPropagation();
      if (window.parent) {
        window.parent.postMessage({ type: 'kiosk:inspect-select', zone: hoveredZone }, '*');
      }
    }, true);
  }

  window.addEventListener('message', (e) => {
    const d = e && e.data;
    if (!d || typeof d !== 'object') return;
    if (d.type === 'studio:ping') {
      if (window.parent) window.parent.postMessage({ type: 'kiosk:ready' }, '*');
    } else if (d.type === 'studio:apply' && d.modules) {
      applyConfig({ modules: d.modules });
    } else if (d.type === 'studio:screen' && d.screen) {
      switchPreviewScreen(d.screen);
    } else if (d.type === 'studio:lang' && d.lang) {
      setLanguage(d.lang);
    } else if (d.type === 'studio:pmr') {
      document.body.classList.toggle('kiosk-pmr-mode', Boolean(d.enabled));
    } else if (d.type === 'studio:inspect') {
      inspectMode = Boolean(d.enabled);
      if (!inspectMode) hideInspectOverlay();
    }
  });

  window.addEventListener('pizza-hub:config', (e) => applyConfig(e.detail));
  window.addEventListener('DOMContentLoaded', () => {
    injectKioskUX();
    applyConfig();
    if (window.__phSocket && typeof window.__phSocket.on === 'function') {
      window.__phSocket.on('kiosk:reload', () => {
        if (!isPreview) window.location.reload();
      });
    }
    if (isPreview && window.parent) {
      window.parent.postMessage({ type: 'kiosk:ready' }, '*');
      window.addEventListener('load', () => window.parent.postMessage({ type: 'kiosk:ready' }, '*'));
    }
  });
})();
