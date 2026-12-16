/**
 * Source de vérité unique pour le Studio Visuel Borne v3 :
 * - 10 thèmes architecturaux complets (T031-T040)
 * - Schéma v3 par défaut (T001-T007)
 * - Validation & sanitation stricte (T008)
 */

const KIOSK_STUDIO_PRESETS = {
  mcdo: {
    id: 'mcdo',
    name: 'NextGen Order Wall',
    description: 'Architecture 3 colonnes blanc architectural, plats détourés, prix or satiné & colonne Mon Plateau à droite',
    kioskThemePreset: 'mcdo',
    kioskPrimaryColor: '#111317',
    kioskBgColor: '#FFFFFF',
    kioskCardBgColor: '#FFFFFF',
    kioskTextColor: '#111317',
    kioskSidebarBg: '#F7F8FA',
    kioskPriceColor: '#111317',
    kioskAttractAccentColor: '#C69214',
    kioskHeaderStyle: 'clean',
    kioskHeaderBg: '#FFFFFF',
    kioskHeaderTextColor: '#111317',
    kioskDockStyle: 'full',
    kioskDockBg: '#FFFFFF',
    kioskDockTextColor: '#111317',
    kioskFontFamily: 'Plus Jakarta Sans',
    kioskHeadingWeight: 800,
    kioskCardRadius: 18,
    kioskBtnRadius: 12,
    kioskGridCols: 2,
    kioskCardStyle: 'bordered',
    kioskNavPosition: 'left',
    kioskCatStyle: 'pill-slide',
    kioskAttractTemplate: 'split-promo',
    kioskImgFit: 'contain',
    kioskPhotoHeight: 168,
    kioskGridGap: 16,
    kioskSidebarWidth: 196,
    kioskPriceBadgeStyle: 'pill',
    kioskServiceLayout: 'cards-2col'
  },
  bk: {
    id: 'bk',
    name: 'Flame Pop-Out Diner',
    description: 'Photos débordantes en relief 2 plans, vitrine panoramique en tête, espresso & terre cuite',
    kioskThemePreset: 'bk',
    kioskPrimaryColor: '#B8321A',
    kioskBgColor: '#F4F3F1',
    kioskCardBgColor: '#FFFFFF',
    kioskTextColor: '#1F1410',
    kioskSidebarBg: '#FFFFFF',
    kioskPriceColor: '#B8321A',
    kioskAttractAccentColor: '#C2591A',
    kioskHeaderStyle: 'dark',
    kioskHeaderBg: '#1F1410',
    kioskHeaderTextColor: '#FFFFFF',
    kioskDockStyle: 'full',
    kioskDockBg: '#1F1410',
    kioskDockTextColor: '#FFFFFF',
    kioskFontFamily: 'Rubik',
    kioskHeadingWeight: 800,
    kioskCardRadius: 22,
    kioskBtnRadius: 999,
    kioskGridCols: 3,
    kioskCardStyle: 'shadow',
    kioskNavPosition: 'left',
    kioskCatStyle: 'blocks',
    kioskAttractTemplate: 'video-fullscreen',
    kioskImgFit: 'cover',
    kioskPhotoHeight: 184,
    kioskGridGap: 20,
    kioskSidebarWidth: 216,
    kioskPriceBadgeStyle: 'plain',
    kioskServiceLayout: 'cards-2col'
  },
  izakaya: {
    id: 'izakaya',
    name: 'Tokyo Shokuken Grid',
    description: 'Matrice japonaise 4 colonnes A1/B2, obsidienne mate, touches champagne & ruban ticket en bas',
    kioskThemePreset: 'izakaya',
    kioskPrimaryColor: '#C9A962',
    kioskBgColor: '#0B0C0F',
    kioskCardBgColor: '#14161B',
    kioskTextColor: '#F4F4F5',
    kioskSidebarBg: '#0F1115',
    kioskPriceColor: '#E2CFA0',
    kioskAttractAccentColor: '#C9A962',
    kioskHeaderStyle: 'dark',
    kioskHeaderBg: '#0B0C0F',
    kioskHeaderTextColor: '#F4F4F5',
    kioskDockStyle: 'full',
    kioskDockBg: '#0F1115',
    kioskDockTextColor: '#F4F4F5',
    kioskFontFamily: 'DM Sans',
    kioskHeadingWeight: 700,
    kioskCardRadius: 10,
    kioskBtnRadius: 8,
    kioskGridCols: 4,
    kioskCardStyle: 'compact',
    kioskNavPosition: 'top',
    kioskCatStyle: 'minimal',
    kioskAttractTemplate: 'minimal-brand',
    kioskImgFit: 'cover',
    kioskPhotoHeight: 144,
    kioskGridGap: 12,
    kioskSidebarWidth: 200,
    kioskPriceBadgeStyle: 'plain',
    kioskServiceLayout: 'split-vertical'
  },
  kraft: {
    id: 'kraft',
    name: 'Atelier Boulanger',
    description: 'Pierre minérale claire, traits 1px sans ombre, encre charbon & bronze pain doré',
    kioskThemePreset: 'kraft',
    kioskPrimaryColor: '#292524',
    kioskBgColor: '#F5F5F3',
    kioskCardBgColor: '#FFFFFF',
    kioskTextColor: '#1C1917',
    kioskSidebarBg: '#EFEFED',
    kioskPriceColor: '#78350F',
    kioskAttractAccentColor: '#78350F',
    kioskHeaderStyle: 'clean',
    kioskHeaderBg: '#FFFFFF',
    kioskHeaderTextColor: '#1C1917',
    kioskDockStyle: 'minimal',
    kioskDockBg: '#FFFFFF',
    kioskDockTextColor: '#1C1917',
    kioskFontFamily: 'Plus Jakarta Sans',
    kioskHeadingWeight: 700,
    kioskCardRadius: 8,
    kioskBtnRadius: 6,
    kioskGridCols: 3,
    kioskCardStyle: 'bordered',
    kioskNavPosition: 'left',
    kioskCatStyle: 'minimal',
    kioskAttractTemplate: 'minimal-brand',
    kioskImgFit: 'contain',
    kioskPhotoHeight: 168,
    kioskGridGap: 12,
    kioskSidebarWidth: 210,
    kioskPriceBadgeStyle: 'plain',
    kioskServiceLayout: 'list-large'
  },
  poke: {
    id: 'poke',
    name: 'New York Market',
    description: 'Rail verre dépoli haut, 2 grandes cartes éditoriales, vert forêt profond & îlot panier obsidienne',
    kioskThemePreset: 'poke',
    kioskPrimaryColor: '#14532D',
    kioskBgColor: '#F5F6F5',
    kioskCardBgColor: '#FFFFFF',
    kioskTextColor: '#111815',
    kioskSidebarBg: '#FFFFFF',
    kioskPriceColor: '#111815',
    kioskAttractAccentColor: '#14532D',
    kioskHeaderStyle: 'clean',
    kioskHeaderBg: '#FFFFFF',
    kioskHeaderTextColor: '#111815',
    kioskDockStyle: 'floating',
    kioskDockBg: '#111815',
    kioskDockTextColor: '#FFFFFF',
    kioskFontFamily: 'Plus Jakarta Sans',
    kioskHeadingWeight: 700,
    kioskCardRadius: 22,
    kioskBtnRadius: 999,
    kioskGridCols: 2,
    kioskCardStyle: 'shadow',
    kioskNavPosition: 'top',
    kioskCatStyle: 'pill-slide',
    kioskAttractTemplate: 'split-promo',
    kioskImgFit: 'cover',
    kioskPhotoHeight: 220,
    kioskGridGap: 22,
    kioskSidebarWidth: 224,
    kioskPriceBadgeStyle: 'plain',
    kioskServiceLayout: 'cards-2col'
  },
  neon: {
    id: 'neon',
    name: 'Cantina Night Urban',
    description: 'Nocturne ardoise profonde, accents ambre brûlé & or désert, angles tendus',
    kioskThemePreset: 'neon',
    kioskPrimaryColor: '#D95B26',
    kioskBgColor: '#0D0E12',
    kioskCardBgColor: '#161820',
    kioskTextColor: '#F4F4F6',
    kioskSidebarBg: '#0A0B0E',
    kioskPriceColor: '#E5B869',
    kioskAttractAccentColor: '#E5B869',
    kioskHeaderStyle: 'dark',
    kioskHeaderBg: '#0A0B0E',
    kioskHeaderTextColor: '#F4F4F6',
    kioskDockStyle: 'full',
    kioskDockBg: '#0A0B0E',
    kioskDockTextColor: '#F4F4F6',
    kioskFontFamily: 'Rubik',
    kioskHeadingWeight: 800,
    kioskCardRadius: 8,
    kioskBtnRadius: 8,
    kioskGridCols: 3,
    kioskCardStyle: 'bordered',
    kioskNavPosition: 'left',
    kioskCatStyle: 'blocks',
    kioskAttractTemplate: 'video-fullscreen',
    kioskImgFit: 'cover',
    kioskPhotoHeight: 176,
    kioskGridGap: 14,
    kioskSidebarWidth: 216,
    kioskPriceBadgeStyle: 'plain',
    kioskServiceLayout: 'cards-2col'
  },
  trattoria: {
    id: 'trattoria',
    name: 'Trattoria Artisan Table',
    description: 'Liste éditoriale horizontale à filets 1px, travertin clair, bordeaux Barolo & volet Ingrédients',
    kioskThemePreset: 'trattoria',
    kioskPrimaryColor: '#8E1B1B',
    kioskBgColor: '#F6F6F4',
    kioskCardBgColor: '#FFFFFF',
    kioskTextColor: '#18181B',
    kioskSidebarBg: '#FFFFFF',
    kioskPriceColor: '#8E1B1B',
    kioskAttractAccentColor: '#8E1B1B',
    kioskHeaderStyle: 'clean',
    kioskHeaderBg: '#FFFFFF',
    kioskHeaderTextColor: '#18181B',
    kioskDockStyle: 'minimal',
    kioskDockBg: '#FFFFFF',
    kioskDockTextColor: '#18181B',
    kioskFontFamily: 'Plus Jakarta Sans',
    kioskHeadingWeight: 800,
    kioskCardRadius: 12,
    kioskBtnRadius: 10,
    kioskGridCols: 2,
    kioskCardStyle: 'bordered',
    kioskNavPosition: 'left',
    kioskCatStyle: 'minimal',
    kioskAttractTemplate: 'split-promo',
    kioskImgFit: 'cover',
    kioskPhotoHeight: 136,
    kioskGridGap: 10,
    kioskSidebarWidth: 216,
    kioskPriceBadgeStyle: 'plain',
    kioskServiceLayout: 'list-large'
  },
  chicken: {
    id: 'chicken',
    name: 'Grab & Go Express',
    description: 'En-tête carmin profond, grille 4 colonnes rythmée & contraste net',
    kioskThemePreset: 'chicken',
    kioskPrimaryColor: '#991B1B',
    kioskBgColor: '#FFFFFF',
    kioskCardBgColor: '#F8F9FA',
    kioskTextColor: '#111827',
    kioskSidebarBg: '#F3F4F6',
    kioskPriceColor: '#991B1B',
    kioskAttractAccentColor: '#111827',
    kioskHeaderStyle: 'primary',
    kioskHeaderBg: '#991B1B',
    kioskHeaderTextColor: '#FFFFFF',
    kioskDockStyle: 'full',
    kioskDockBg: '#FFFFFF',
    kioskDockTextColor: '#111827',
    kioskFontFamily: 'Rubik',
    kioskHeadingWeight: 800,
    kioskCardRadius: 10,
    kioskBtnRadius: 8,
    kioskGridCols: 4,
    kioskCardStyle: 'compact',
    kioskNavPosition: 'left',
    kioskCatStyle: 'blocks',
    kioskAttractTemplate: 'classic',
    kioskImgFit: 'cover',
    kioskPhotoHeight: 142,
    kioskGridGap: 10,
    kioskSidebarWidth: 192,
    kioskPriceBadgeStyle: 'plain',
    kioskServiceLayout: 'cards-2col'
  },
  brasserie: {
    id: 'brasserie',
    name: 'Grande Brasserie',
    description: 'Vert sapin profond, filets laiton satiné & pierre calcaire',
    kioskThemePreset: 'brasserie',
    kioskPrimaryColor: '#122B22',
    kioskBgColor: '#F7F7F5',
    kioskCardBgColor: '#FFFFFF',
    kioskTextColor: '#141917',
    kioskSidebarBg: '#122B22',
    kioskPriceColor: '#8A6B32',
    kioskAttractAccentColor: '#B5945B',
    kioskHeaderStyle: 'primary',
    kioskHeaderBg: '#122B22',
    kioskHeaderTextColor: '#F7F7F5',
    kioskDockStyle: 'minimal',
    kioskDockBg: '#FFFFFF',
    kioskDockTextColor: '#141917',
    kioskFontFamily: 'DM Sans',
    kioskHeadingWeight: 700,
    kioskCardRadius: 8,
    kioskBtnRadius: 6,
    kioskGridCols: 3,
    kioskCardStyle: 'bordered',
    kioskNavPosition: 'left',
    kioskCatStyle: 'minimal',
    kioskAttractTemplate: 'minimal-brand',
    kioskImgFit: 'cover',
    kioskPhotoHeight: 176,
    kioskGridGap: 16,
    kioskSidebarWidth: 224,
    kioskPriceBadgeStyle: 'plain',
    kioskServiceLayout: 'list-large'
  },
  sweet: {
    id: 'sweet',
    name: 'Seoul K-Café Gallery',
    description: 'Galerie portrait 3:4 blanc pur, curseur magnétique bois de rose & dock verre dépoli',
    kioskThemePreset: 'sweet',
    kioskPrimaryColor: '#111113',
    kioskBgColor: '#FFFFFF',
    kioskCardBgColor: '#F4F4F6',
    kioskTextColor: '#111113',
    kioskSidebarBg: '#FFFFFF',
    kioskPriceColor: '#111113',
    kioskAttractAccentColor: '#9D174D',
    kioskHeaderStyle: 'clean',
    kioskHeaderBg: '#FFFFFF',
    kioskHeaderTextColor: '#111113',
    kioskDockStyle: 'floating',
    kioskDockBg: '#FFFFFF',
    kioskDockTextColor: '#111113',
    kioskFontFamily: 'Outfit',
    kioskHeadingWeight: 600,
    kioskCardRadius: 14,
    kioskBtnRadius: 10,
    kioskGridCols: 3,
    kioskCardStyle: 'photo-top',
    kioskNavPosition: 'top',
    kioskCatStyle: 'minimal',
    kioskAttractTemplate: 'split-promo',
    kioskImgFit: 'cover',
    kioskPhotoHeight: 240,
    kioskGridGap: 24,
    kioskSidebarWidth: 220,
    kioskPriceBadgeStyle: 'plain',
    kioskServiceLayout: 'cards-2col'
  }
};

const KIOSK_STUDIO_DEFAULTS_V3 = {
  kioskStudioSchemaVersion: 4,
  kioskDeviceLabel: 'Borne Salle',
  kioskCtaAnim: 'pulse',
  kioskHeaderStyle: 'clean',
  kioskHeaderHeight: 68,
  kioskShowHeaderLogo: true,
  kioskShowHeaderServiceSwitch: true,
  kioskHeaderBg: '#FFFFFF',
  kioskHeaderTextColor: '#0F172A',
  kioskDockStyle: 'full',
  kioskDockBg: '#FFFFFF',
  kioskDockTextColor: '#0F172A',
  kioskShowCartSummary: true,
  kioskCtaStyle: 'solid',
  kioskAttractKenBurnsSpeed: 'normal',
  kioskShowAttractDots: true,
  kioskAttractOverlayDir: 'bottom',
  kioskAttractGalleryJson: '[]',
  kioskServiceLayout: 'cards-2col',
  kioskDineInSub: 'Servi chaud sur plateau en salle',
  kioskTakeawaySub: 'Sac kraft & boîte isotherme express',
  kioskShowServiceIcons: true,
  kioskShowCatThumbs: true,
  kioskHiddenCategories: '',
  kioskChevaletMax: 30,
  kioskHeadingWeight: 800,
  kioskPriceBadgeStyle: 'plain',
  kioskShowCardDesc: true,
  kioskDefaultLang: 'fr'
};

function sanitizeHexOrEmpty(v, fallback = '') {
  const s = String(v ?? '').trim();
  if (!s) return '';
  return /^#[0-9A-Fa-f]{6}$/.test(s) ? s : fallback;
}

function clampInt(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function pickEnum(v, allowed, fallback) {
  const s = String(v ?? '').trim();
  return allowed.includes(s) ? s : fallback;
}

function sanitizeKioskModulesPatch(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const out = { ...raw };

  const hexKeys = [
    'kioskPrimaryColor', 'kioskBgColor', 'kioskCardBgColor', 'kioskTextColor',
    'kioskSidebarBg', 'kioskPriceColor', 'kioskAttractAccentColor',
    'kioskHeaderBg', 'kioskHeaderTextColor', 'kioskDockBg', 'kioskDockTextColor'
  ];
  for (const k of hexKeys) {
    if (k in out) out[k] = sanitizeHexOrEmpty(out[k], '');
  }

  if ('kioskGridCols' in out) out.kioskGridCols = clampInt(out.kioskGridCols, 2, 4, 3);
  if ('kioskGridGap' in out) out.kioskGridGap = clampInt(out.kioskGridGap, 8, 28, 16);
  if ('kioskCardRadius' in out) out.kioskCardRadius = clampInt(out.kioskCardRadius, 0, 36, 20);
  if ('kioskBtnRadius' in out) out.kioskBtnRadius = clampInt(out.kioskBtnRadius, 0, 999, 14);
  if ('kioskSidebarWidth' in out) out.kioskSidebarWidth = clampInt(out.kioskSidebarWidth, 150, 320, 224);
  if ('kioskPhotoHeight' in out) out.kioskPhotoHeight = clampInt(out.kioskPhotoHeight, 110, 280, 176);
  if ('kioskHeaderHeight' in out) out.kioskHeaderHeight = clampInt(out.kioskHeaderHeight, 52, 110, 68);
  if ('kioskAttractOverlayOpacity' in out) out.kioskAttractOverlayOpacity = clampInt(out.kioskAttractOverlayOpacity, 0, 90, 55);
  if ('kioskIdleTimeoutSec' in out) out.kioskIdleTimeoutSec = clampInt(out.kioskIdleTimeoutSec, 20, 600, 90);
  if ('kioskChevaletMax' in out) out.kioskChevaletMax = clampInt(out.kioskChevaletMax, 6, 99, 30);
  if ('kioskHeadingWeight' in out) out.kioskHeadingWeight = pickEnum(String(out.kioskHeadingWeight), ['600', '700', '800', '900'], '800') * 1;

  if ('kioskFontFamily' in out) {
    out.kioskFontFamily = pickEnum(
      out.kioskFontFamily,
      ['Plus Jakarta Sans', 'Rubik', 'DM Sans', 'Fredoka', 'Outfit', 'Montserrat'],
      'Plus Jakarta Sans'
    );
  }
  if ('kioskFontScale' in out) out.kioskFontScale = pickEnum(out.kioskFontScale, ['compact', 'standard', 'large'], 'standard');
  if ('kioskNavPosition' in out) out.kioskNavPosition = pickEnum(out.kioskNavPosition, ['left', 'top'], 'left');
  if ('kioskCatStyle' in out) out.kioskCatStyle = pickEnum(out.kioskCatStyle, ['pill-slide', 'blocks', 'minimal'], 'pill-slide');
  if ('kioskCardStyle' in out) out.kioskCardStyle = pickEnum(out.kioskCardStyle, ['photo-top', 'compact', 'bordered', 'shadow', 'overlay'], 'photo-top');
  if ('kioskImgFit' in out) out.kioskImgFit = pickEnum(out.kioskImgFit, ['cover', 'contain'], 'cover');
  if ('kioskHeaderStyle' in out) out.kioskHeaderStyle = pickEnum(out.kioskHeaderStyle, ['clean', 'primary', 'dark', 'compact'], 'clean');
  if ('kioskDockStyle' in out) out.kioskDockStyle = pickEnum(out.kioskDockStyle, ['full', 'floating', 'pill', 'minimal'], 'full');
  if ('kioskCtaStyle' in out) out.kioskCtaStyle = pickEnum(out.kioskCtaStyle, ['solid', 'outline', 'glass'], 'solid');
  if ('kioskCtaAnim' in out) out.kioskCtaAnim = pickEnum(out.kioskCtaAnim, ['pulse', 'none'], 'pulse');
  if ('kioskAttractTemplate' in out) out.kioskAttractTemplate = pickEnum(out.kioskAttractTemplate, ['split-promo', 'video-fullscreen', 'minimal-brand', 'classic'], 'split-promo');
  if ('kioskAttractKenBurnsSpeed' in out) out.kioskAttractKenBurnsSpeed = pickEnum(out.kioskAttractKenBurnsSpeed, ['slow', 'normal', 'off'], 'normal');
  if ('kioskAttractOverlayDir' in out) out.kioskAttractOverlayDir = pickEnum(out.kioskAttractOverlayDir, ['bottom', 'uniform', 'none'], 'bottom');
  if ('kioskServiceLayout' in out) out.kioskServiceLayout = pickEnum(out.kioskServiceLayout, ['cards-2col', 'split-vertical', 'list-large'], 'cards-2col');
  if ('kioskPriceBadgeStyle' in out) out.kioskPriceBadgeStyle = pickEnum(out.kioskPriceBadgeStyle, ['plain', 'pill', 'corner'], 'plain');
  if ('kioskDefaultLang' in out) out.kioskDefaultLang = pickEnum(out.kioskDefaultLang, ['fr', 'en', 'es', 'it'], 'fr');

  return out;
}

module.exports = {
  KIOSK_STUDIO_PRESETS,
  KIOSK_STUDIO_DEFAULTS_V3,
  sanitizeKioskModulesPatch
};
