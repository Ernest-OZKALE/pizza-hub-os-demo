#!/usr/bin/env node
'use strict';

/**
 * Pizza Hub OS — Générateur 0-token de carte structurelle (docs/REPO_MAP.md + docs/obsidian-vault/).
 * Exécution : node scripts/generate-repo-map.js (ou `npm run map`)
 * Coût LLM : 0 token (analyse 100 % locale).
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DOCS_DIR = path.join(ROOT, 'docs');
const VAULT_DIR = path.join(DOCS_DIR, 'obsidian-vault');

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function readLines(relPath) {
  const full = path.join(ROOT, relPath);
  const raw = fs.readFileSync(full, 'utf8');
  return { raw, lines: raw.split(/\r?\n/) };
}

function walkRel(relDir, exts, ignoreDirs = ['node_modules', '.git', 'dist', 'backups', 'data', 'demo-images', 'assets/demo-images']) {
  const base = path.join(ROOT, relDir);
  const out = [];
  if (!fs.existsSync(base)) return out;
  for (const ent of fs.readdirSync(base, { withFileTypes: true })) {
    const childRel = path.posix.join(relDir.replace(/\\/g, '/'), ent.name);
    if (ent.isDirectory()) {
      if (ignoreDirs.some((ig) => ent.name === ig || childRel.endsWith('/' + ig))) continue;
      out.push(...walkRel(childRel, exts, ignoreDirs));
    } else if (!exts || exts.some((e) => ent.name.toLowerCase().endsWith(e))) {
      out.push(childRel);
    }
  }
  return out.sort();
}

function extractExpressAndSocket(relPath) {
  const { lines } = readLines(relPath);
  const routes = [];
  const sockets = [];
  const fns = [];

  lines.forEach((line, i) => {
    const ln = i + 1;
    const rm = line.match(/^\s*(?:app|router)\.(get|post|put|patch|delete|use)\(\s*(['"`])([^'"`]+)\2(?:\s*,\s*([^,{]+))?/);
    if (rm) {
      const meth = rm[1].toUpperCase();
      const routePath = rm[3];
      let mw = (rm[4] || '').trim().replace(/\s+/g, ' ').slice(0, 48);
      if (/^\(?\s*(?:async\s+)?\(?\s*req\b/.test(mw)) mw = '';
      routes.push({ ln, meth, routePath, mw });
      return;
    }
    const am = line.match(/^\s*(?:app|router)\.(get|post|put|patch|delete)\(\s*\[([^\]]+)\]/);
    if (am) {
      routes.push({ ln, meth: am[1].toUpperCase(), routePath: `[${am[2].slice(0, 50)}]`, mw: '' });
      return;
    }
    const sm = line.match(/^\s*socket\.on\(\s*['"`]([^'"`]+)['"`]/);
    if (sm) {
      sockets.push({ ln, ev: sm[1] });
      return;
    }
    const fm = line.match(/^(?:async\s+)?function\s+([A-Za-z0-9_$]+)\s*\(/);
    if (fm) {
      fns.push({ ln, name: fm[1] });
    }
  });

  return { lineCount: lines.length, routes, sockets, fns };
}

function extractJsModule(relPath) {
  const { lines } = readLines(relPath);
  const fns = [];
  lines.forEach((line, i) => {
    const ln = i + 1;
    const fm = line.match(/^\s{0,8}(?:async\s+)?function\s+([A-Za-z0-9_$]+)\s*\(/);
    if (fm) {
      fns.push({ ln, name: fm[1] });
    } else {
      const wm = line.match(/^\s{0,8}window\.([A-Za-z0-9_$]+)\s*=\s*(?:async\s+)?function/);
      if (wm) fns.push({ ln, name: `window.${wm[1]}` });
    }
  });
  return { lineCount: lines.length, fns };
}

function extractHtmlScripts(relPath) {
  const { raw, lines } = readLines(relPath);
  const fns = [];
  const fetches = new Set();

  for (const m of raw.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)) {
    const openTag = m[0].slice(0, m[0].indexOf('>'));
    if (/\bsrc\s*=/.test(openTag) || /application\/ld\+json/i.test(openTag)) continue;
    const scriptStartOffset = m.index + m[0].indexOf('>') + 1;
    const baseLine = raw.slice(0, scriptStartOffset).split(/\r?\n/).length;
    const bodyLines = m[1].split(/\r?\n/);

    bodyLines.forEach((line, idx) => {
      const ln = baseLine + idx;
      const fnM = line.match(/^\s{0,8}(?:async\s+)?function\s+([A-Za-z0-9_$]+)\s*\(/);
      if (fnM) {
        fns.push({ ln, name: fnM[1] });
      } else {
        const winM = line.match(/^\s{0,8}window\.([A-Za-z0-9_$]+)\s*=\s*(?:async\s+)?function/);
        if (winM) fns.push({ ln, name: `window.${winM[1]}` });
      }
      for (const fm of line.matchAll(/['"`](\/api\/[A-Za-z0-9_/:.?=-]+)['"`]/g)) {
        fetches.add(fm[1].split('?')[0]);
      }
    });
  }
  return { lineCount: lines.length, fns, apis: Array.from(fetches).slice(0, 14) };
}

function extractPhpFile(relPath) {
  const { lines } = readLines(relPath);
  const hooks = [];
  const fns = [];
  lines.forEach((line, i) => {
    const ln = i + 1;
    const hm = line.match(/add_action\(\s*['"](wp_ajax(?:_nopriv)?_[^'"]+|admin_post_[^'"]+)['"]/);
    if (hm) hooks.push({ ln, hook: hm[1] });
    const rm = line.match(/register_rest_route\(\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]+)['"]/);
    if (rm) hooks.push({ ln, hook: `REST ${rm[1]}${rm[2]}` });
    const fm = line.match(/^\s*function\s+([A-Za-z0-9_]+)\s*\(/);
    if (fm) fns.push({ ln, name: fm[1] });
  });
  return { lineCount: lines.length, hooks, fns };
}

function fmtCompactFns(fns, limit = 18) {
  if (!fns.length) return '_aucune_';
  const shown = fns.slice(0, limit).map((f) => `\`${f.name}\`:L${f.ln}`);
  if (fns.length > limit) shown.push(`_(+${fns.length - limit})_`);
  return shown.join(', ');
}

function buildAll() {
  ensureDir(DOCS_DIR);
  ensureDir(VAULT_DIR);

  const serverInfo = extractExpressAndSocket('server.js');
  const routeFiles = walkRel('routes', ['.js']).map((f) => ({ file: f, ...extractExpressAndSocket(f) }));
  const serviceFiles = [
    ...walkRel('services', ['.js']),
    ...walkRel('db', ['.js']),
    'print-bridge/bridge.js'
  ].map((f) => ({ file: f, ...extractJsModule(f) }));
  const htmlFiles = walkRel('public', ['.html']).map((f) => ({ file: f, ...extractHtmlScripts(f) }));
  const publicJs = walkRel('public', ['.js']).map((f) => ({ file: f, ...extractJsModule(f) }));
  const pluginPhp = walkRel('plugins/pizza-hub-manager', ['.php']).map((f) => ({ file: f, ...extractPhpFile(f) }));
  const themePhp = walkRel('themes/pizza-hub-storefront', ['.php'], ['skins', 'node_modules']).map((f) => ({ file: f, ...extractPhpFile(f) }));
  const themeSkins = walkRel('themes/pizza-hub-storefront/skins', ['.php']);
  const themeJs = walkRel('themes/pizza-hub-storefront/assets/js', ['.js']).map((f) => ({ file: f, ...extractJsModule(f) }));
  const testFiles = walkRel('tests', ['.test.js']).map((f) => ({ file: f, lines: readLines(f).lines.length }));

  const now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

  // --- 1. docs/REPO_MAP.md (Entrée compacte unique pour économiser les tokens) ---
  const mapLines = [
    `# Pizza Hub OS — Carte Technique Automatique (0 token LLM)`,
    ``,
    `> Générée localement le \`${now}\` via \`node scripts/generate-repo-map.js\`. **Règle d'usage IA :** lire d'abord cette carte avant d'ouvrir les gros fichiers (\`server.js\`, \`public/*.html\`, \`api-endpoints.php\`), puis appeler \`read_file\` sur la plage exacte \`[StartLine, EndLine]\`.`,
    ``,
    `## 1. Backend Node — \`server.js\` (${serverInfo.lineCount} lignes)`,
    `- **Fonctions clés :** ${fmtCompactFns(serverInfo.fns, 28)}`,
    `- **Routes HTTP (${serverInfo.routes.length}) :**`,
    ...serverInfo.routes.map((r) => `  - \`${r.meth} ${r.routePath}\` (L${r.ln})${r.mw ? ` — \`${r.mw}\`` : ''}`),
    `- **Événements Socket.IO (${serverInfo.sockets.length}) :** ${serverInfo.sockets.map((s) => `\`${s.ev}\`:L${s.ln}`).join(', ')}`,
    ``,
    `## 2. Routes Modulaires (\`routes/*.js\`)`,
    ...routeFiles.flatMap((rf) => [
      `### \`${rf.file}\` (${rf.lineCount} L)`,
      ...rf.routes.map((r) => `- \`${r.meth} ${r.routePath}\` (L${r.ln})${r.mw ? ` — \`${r.mw}\`` : ''}`)
    ]),
    ``,
    `## 3. Services, SQLite & Print-Bridge`,
    ...serviceFiles.map((sf) => `- **\`${sf.file}\`** (${sf.lineCount} L) : ${fmtCompactFns(sf.fns, 16)}`),
    ``,
    `## 4. Écrans Frontend (\`public/*.html\` & \`public/*.js\`)`,
    ...htmlFiles.map((hf) => `- **\`${hf.file}\`** (${hf.lineCount} L) : ${fmtCompactFns(hf.fns, 16)}${hf.apis.length ? ` | APIs: ${hf.apis.slice(0, 6).map((a) => `\`${a}\``).join(', ')}` : ''}`),
    ...publicJs.map((jf) => `- **\`${jf.file}\`** (${jf.lineCount} L) : ${fmtCompactFns(jf.fns, 12)}`),
    ``,
    `## 5. Extension WordPress (\`plugins/pizza-hub-manager/\`, ${pluginPhp.length} PHP)`,
    ...pluginPhp.map((pf) => {
      const hStr = pf.hooks.length ? ` | Hooks: ${pf.hooks.slice(0, 10).map((h) => `\`${h.hook}\`:L${h.ln}`).join(', ')}${pf.hooks.length > 10 ? ` (+${pf.hooks.length - 10})` : ''}` : '';
      return `- **\`${pf.file}\`** (${pf.lineCount} L) : ${fmtCompactFns(pf.fns, 10)}${hStr}`;
    }),
    ``,
    `## 6. Thème WordPress (\`themes/pizza-hub-storefront/\`, ${themePhp.length} PHP root + ${themeSkins.length} fichiers skins)`,
    ...themePhp.map((tf) => `- **\`${tf.file}\`** (${tf.lineCount} L) : ${fmtCompactFns(tf.fns, 12)}`),
    ...themeJs.map((tj) => `- **\`${tj.file}\`** (${tj.lineCount} L) : ${fmtCompactFns(tj.fns, 14)}`),
    ``,
    `## 7. Tests Automatisés & Audits`,
    `- **Tests (\`node --test\`) :** ${testFiles.map((t) => `\`${t.file}\` (${t.lines}L)`).join(', ')}`,
    `- **Audit live & sécurité :** \`scripts/security-audit-v11.js\`, \`SECURITY_AUDIT_LOG.md\`, \`SECURITY_REDTEAM_MASTER_PROMPT.md\``
  ];

  fs.writeFileSync(path.join(DOCS_DIR, 'REPO_MAP.md'), mapLines.join('\n') + '\n', 'utf8');

  // --- 2. Mini-Coffre Obsidian (docs/obsidian-vault/) ---
  const vaultNotes = {
    '00 - Accueil Pizza Hub OS.md': [
      '# Pizza Hub OS — Carte Architecture (Obsidian)',
      '',
      `> Coffre généré le \`${now}\` sans consommation de tokens via \`node scripts/generate-repo-map.js\`.`,
      '',
      '## Modules du projet',
      '- [[01 - Backend Node & Routes API]] — `server.js` + `routes/*.js` + Socket.IO',
      '- [[02 - Services Métier & SQLite]] — Fiscal SHA-256, SQLite WAL, Revendeurs, TPE, Livraison, Stocks',
      '- [[03 - Écrans HTML & Frontend]] — 13 écrans `public/*.html` (POS, KDS, Borne, Driver, Admin, Reseller)',
      '- [[04 - Extension WordPress]] — `plugins/pizza-hub-manager/` (19 PHP + Auto-Updater SHA-256)',
      '- [[05 - Thème Storefront & Skins]] — `themes/pizza-hub-storefront/` (10 skins + Order Engine JS)',
      '- [[06 - Sécurité & Audits]] — Registre Red-Team Tours 1–3, DRP et tests d\'exploits',
      '',
      '## Raccourci LLM (Économie de tokens)',
      '- Fichier compact unique pour les assistants IA : `../REPO_MAP.md` (`docs/REPO_MAP.md`).'
    ].join('\n'),

    '01 - Backend Node & Routes API.md': [
      '# Backend Node & Routes API',
      'Retour : [[00 - Accueil Pizza Hub OS]] · Voir aussi : [[02 - Services Métier & SQLite]] · [[06 - Sécurité & Audits]]',
      '',
      `## \`server.js\` (${serverInfo.lineCount} lignes)`,
      ...serverInfo.routes.map((r) => `- \`${r.meth} ${r.routePath}\` — **L${r.ln}**${r.mw ? ` (\`${r.mw}\`)` : ''}`),
      '',
      '## Événements Socket.IO',
      ...serverInfo.sockets.map((s) => `- \`${s.ev}\` — **L${s.ln}**`),
      '',
      '## Routes modulaires (`routes/*.js`)',
      ...routeFiles.flatMap((rf) => [
        `### \`${rf.file}\` (${rf.lineCount} L)`,
        ...rf.routes.map((r) => `- \`${r.meth} ${r.routePath}\` — **L${r.ln}**`)
      ])
    ].join('\n'),

    '02 - Services Métier & SQLite.md': [
      '# Services Métier, SQLite WAL & Print-Bridge',
      'Retour : [[00 - Accueil Pizza Hub OS]] · Voir aussi : [[01 - Backend Node & Routes API]]',
      '',
      ...serviceFiles.flatMap((sf) => [
        `## \`${sf.file}\` (${sf.lineCount} L)`,
        ...sf.fns.map((f) => `- \`${f.name}()\` — **L${f.ln}**`),
        ''
      ])
    ].join('\n'),

    '03 - Écrans HTML & Frontend.md': [
      '# Écrans HTML & Frontend (`public/`)',
      'Retour : [[00 - Accueil Pizza Hub OS]] · Voir aussi : [[01 - Backend Node & Routes API]]',
      '',
      ...htmlFiles.flatMap((hf) => [
        `## \`${hf.file}\` (${hf.lineCount} L)`,
        hf.apis.length ? `- APIs appelées : ${hf.apis.map((a) => `\`${a}\``).join(', ')}` : '- APIs : _aucune détectée en fetch direct_',
        ...hf.fns.slice(0, 30).map((f) => `- \`${f.name}()\` — **L${f.ln}**`),
        hf.fns.length > 30 ? `- _(${hf.fns.length - 30} fonctions supplémentaires)_` : '',
        ''
      ])
    ].join('\n'),

    '04 - Extension WordPress.md': [
      '# Extension WordPress (`plugins/pizza-hub-manager/`)',
      'Retour : [[00 - Accueil Pizza Hub OS]] · Voir aussi : [[05 - Thème Storefront & Skins]] · [[06 - Sécurité & Audits]]',
      '',
      ...pluginPhp.flatMap((pf) => [
        `## \`${pf.file}\` (${pf.lineCount} L)`,
        ...pf.hooks.map((h) => `- Hook \`${h.hook}\` — **L${h.ln}**`),
        ...pf.fns.map((f) => `- \`${f.name}()\` — **L${f.ln}**`),
        ''
      ])
    ].join('\n'),

    '05 - Thème Storefront & Skins.md': [
      '# Thème Storefront & 10 Skins (`themes/pizza-hub-storefront/`)',
      'Retour : [[00 - Accueil Pizza Hub OS]] · Voir aussi : [[04 - Extension WordPress]]',
      '',
      '## Templates PHP principaux',
      ...themePhp.map((tf) => `- \`${tf.file}\` (${tf.lineCount} L) : ${fmtCompactFns(tf.fns, 8)}`),
      '',
      '## Scripts JS du thème',
      ...themeJs.map((tj) => `- \`${tj.file}\` (${tj.lineCount} L) : ${fmtCompactFns(tj.fns, 12)}`),
      '',
      `## Skins (${themeSkins.length} fichiers PHP)`,
      ...themeSkins.map((s) => `- \`${s}\``)
    ].join('\n'),

    '06 - Sécurité & Audits.md': [
      '# Sécurité, Tests d\'Exploits & Procédures DRP',
      'Retour : [[00 - Accueil Pizza Hub OS]] · Liens : [[01 - Backend Node & Routes API]] · [[04 - Extension WordPress]]',
      '',
      '- Journal complet des failles (Tours 1–3, `SEC-001` à `SEC-034`) : `../../SECURITY_AUDIT_LOG.md`',
      '- Prompt maître d\'audit Red-Team : `../../SECURITY_REDTEAM_MASTER_PROMPT.md`',
      '- Script audit live 26 vecteurs : `../../scripts/security-audit-v11.js`',
      '',
      '## Suite de tests (`node --test`)',
      ...testFiles.map((t) => `- \`${t.file}\` (${t.lines} L)`)
    ].join('\n')
  };

  for (const [name, content] of Object.entries(vaultNotes)) {
    fs.writeFileSync(path.join(VAULT_DIR, name), content + '\n', 'utf8');
  }

  const repoMapSize = fs.statSync(path.join(DOCS_DIR, 'REPO_MAP.md')).size;
  console.log(`REPO_MAP generated: docs/REPO_MAP.md (${(repoMapSize / 1024).toFixed(1)} KB), ${Object.keys(vaultNotes).length} Obsidian notes in docs/obsidian-vault/`);
}

buildAll();
