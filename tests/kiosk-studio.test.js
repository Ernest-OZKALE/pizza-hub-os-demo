const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  KIOSK_STUDIO_PRESETS,
  KIOSK_STUDIO_DEFAULTS_V3,
  sanitizeKioskModulesPatch
} = require('../services/kiosk-studio-presets');

describe('Kiosk Visual Studio v3 — Presets & Validation', () => {
  it('exposes 10 complete architectural presets with valid fields', () => {
    const keys = Object.keys(KIOSK_STUDIO_PRESETS);
    assert.equal(keys.length, 10);
    for (const id of keys) {
      const p = KIOSK_STUDIO_PRESETS[id];
      assert.equal(p.id, id);
      assert.match(p.kioskPrimaryColor, /^#[0-9A-Fa-f]{6}$/);
      assert.match(p.kioskBgColor, /^#[0-9A-Fa-f]{6}$/);
      assert.ok(['left', 'top'].includes(p.kioskNavPosition));
      assert.ok(['clean', 'primary', 'dark', 'compact'].includes(p.kioskHeaderStyle));
      assert.ok(['full', 'floating', 'pill', 'minimal'].includes(p.kioskDockStyle));
      assert.ok(['cards-2col', 'split-vertical', 'list-large'].includes(p.kioskServiceLayout));
    }
  });

  it('sanitizes invalid hex colors, clamps numeric bounds, and filters invalid enums', () => {
    const clean = sanitizeKioskModulesPatch({
      kioskPrimaryColor: 'javascript:alert(1)',
      kioskBgColor: '#112233',
      kioskGridCols: 99,
      kioskPhotoHeight: 20,
      kioskBtnRadius: 999,
      kioskHeaderStyle: 'malicious',
      kioskDockStyle: 'pill',
      kioskFontFamily: 'Comic Sans MS'
    });
    assert.equal(clean.kioskPrimaryColor, '');
    assert.equal(clean.kioskBgColor, '#112233');
    assert.equal(clean.kioskGridCols, 4);
    assert.equal(clean.kioskPhotoHeight, 110);
    assert.equal(clean.kioskBtnRadius, 999);
    assert.equal(clean.kioskHeaderStyle, 'clean');
    assert.equal(clean.kioskDockStyle, 'pill');
    assert.equal(clean.kioskFontFamily, 'Plus Jakarta Sans');
  });

  it('provides schema version 4 defaults', () => {
    assert.equal(KIOSK_STUDIO_DEFAULTS_V3.kioskStudioSchemaVersion, 4);
    assert.equal(KIOSK_STUDIO_DEFAULTS_V3.kioskDefaultLang, 'fr');
    assert.equal(KIOSK_STUDIO_DEFAULTS_V3.kioskDeviceLabel, 'Borne Salle');
  });
});
