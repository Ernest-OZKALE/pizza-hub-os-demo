/**
 * Pizza Hub OS — Pont d'Impression Thermique Silencieux 80mm (ESC/POS)
 * Écoute en local sur http://localhost:9100/print (configurable via BRIDGE_PORT)
 * Envoie les tickets ESC/POS (avec QR Code natif & coupe-papier auto) vers :
 *   - Imprimante réseau TCP (PRINTER_IP:PRINTER_PORT, ex: 192.168.1.200:9100)
 *   - OU Imprimante USB/Partagée (PRINTER_USB_PATH, ex: /dev/usb/lp0 ou \\localhost\POS80)
 *
 * Aucune dépendance externe requise (100 % Node.js natif).
 */

const http = require('http');
const net = require('net');
const os = require('os');
const fs = require('fs');

const BRIDGE_PORT = parseInt(process.env.BRIDGE_PORT || '9100', 10);
const DEFAULT_PRINTER_IP = String(process.env.PRINTER_IP || '192.168.1.200').trim();
const DEFAULT_PRINTER_PORT = parseInt(process.env.PRINTER_PORT || '9100', 10);
const DEFAULT_USB_PATH = String(process.env.PRINTER_USB_PATH || '').trim();
let lastPrintAt = null;
let lastDrawerAt = 0;
let lastDiscoverAt = 0;
let lastDiscoverCache = null;
const DISCOVER_COOLDOWN_MS = 10000;
const printTimestamps = [];
const TRUSTED_NODECORE_HOSTS = new Set([
  'nodecore.dev',
  'pizzahub.nodecore.dev',
  'pizza.nodecore.dev',
  'wp.nodecore.dev',
  'cockpit.nodecore.dev',
  'admin-pizza.nodecore.dev',
  'partenaires.nodecore.dev',
  'revendeur.nodecore.dev',
  'pos.nodecore.dev',
  'kds.nodecore.dev'
]);

function isAllowedOrigin(origin) {
  if (!origin) return true; // Appel local hors navigateur (curl / script système)
  const clean = String(origin).trim();
  if (clean === 'null') return false;
  try {
    const u = new URL(clean);
    if (u.protocol === 'https:' && TRUSTED_NODECORE_HOSTS.has(u.hostname.toLowerCase())) {
      return true;
    }
  } catch (e) {}
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(clean)) return true;
  const extra = String(process.env.BRIDGE_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return extra.includes(clean);
}

function isPrivateLanIpv4(ip) {
  const clean = String(ip || '').trim();
  if (net.isIP(clean) !== 4) return false;
  const [a, b] = clean.split('.').map((n) => parseInt(n, 10));
  if (a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

function resolvePrinterTarget(body = {}) {
  const reqIp = String(body?.printer_ip || '').trim();
  const reqPort = parseInt(body?.printer_port, 10);
  const ip = isPrivateLanIpv4(reqIp) ? reqIp : DEFAULT_PRINTER_IP;
  const port = (Number.isInteger(reqPort) && reqPort >= 9100 && reqPort <= 9109) ? reqPort : DEFAULT_PRINTER_PORT;
  // Sécurité : ignorer tout usb_path issu du payload HTTP pour bloquer toute écriture de fichier arbitraire
  return { usbPath: DEFAULT_USB_PATH, ip, port };
}

function discoverLanPrinters(port = 9100, timeoutMs = 300) {
  const ifaces = os.networkInterfaces();
  const prefixes = new Set();
  Object.values(ifaces).forEach((list) => {
    (list || []).forEach((addr) => {
      if (addr && addr.family === 'IPv4' && !addr.internal) {
        const parts = addr.address.split('.');
        if (parts.length === 4) prefixes.add(parts.slice(0, 3).join('.'));
      }
    });
  });
  const candidates = [];
  prefixes.forEach((p) => {
    for (let i = 1; i <= 254; i++) candidates.push(`${p}.${i}`);
  });
  const probe = (ip) => new Promise((resolve) => {
    const s = new net.Socket();
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      s.destroy();
      resolve(ok ? { ip, port } : null);
    };
    s.setTimeout(timeoutMs);
    s.once('connect', () => finish(true));
    s.once('timeout', () => finish(false));
    s.once('error', () => finish(false));
    s.connect(port, ip);
  });
  return Promise.all(candidates.map(probe)).then((res) => res.filter(Boolean));
}

const ESC = '\x1B';
const GS = '\x1D';

function toEscPosAscii(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/€/g, 'EUR')
    .replace(/[^\x20-\x7E\n]/g, ' ');
}

function buildQrCodeBytes(url) {
  const data = Buffer.from(String(url || ''), 'ascii');
  if (data.length === 0 || data.length > 200) return Buffer.alloc(0);
  const storeLen = data.length + 3;
  const pL = storeLen & 0xff;
  const pH = (storeLen >> 8) & 0xff;
  return Buffer.concat([
    // Model 2
    Buffer.from([0x1d, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00]),
    // Module size 5
    Buffer.from([0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, 0x05]),
    // Error correction level M
    Buffer.from([0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x31]),
    // Store data
    Buffer.from([0x1d, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30]),
    data,
    // Print QR
    Buffer.from([0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30])
  ]);
}

function formatLineLR(left, right, width = 42) {
  const l = toEscPosAscii(left);
  const r = toEscPosAscii(right);
  const gap = Math.max(1, width - l.length - r.length);
  return l.slice(0, Math.max(1, width - r.length - 1)) + ' '.repeat(gap) + r + '\n';
}

function buildEscPosPayload(ticket) {
  const brand = toEscPosAscii(ticket.brand_name || 'NAPOLI CRUST').toUpperCase();
  const address = toEscPosAscii(ticket.address || '');
  const kind = toEscPosAscii(ticket.kind || 'client').toUpperCase();
  const orderId = ticket.order_id ? `#${ticket.order_id}` : '#---';
  const service = toEscPosAscii(ticket.service || 'SUR PLACE').toUpperCase();
  const slot = toEscPosAscii(ticket.scheduled_slot || '');
  const staff = toEscPosAscii(ticket.staff_name || '');
  const customer = toEscPosAscii(ticket.customer || '');
  const payLabel = toEscPosAscii(ticket.payment_label || '');
  const nowStr = new Date().toLocaleString('fr-FR');

  let out = '';
  out += ESC + '@'; // Reset imprimante
  out += ESC + 'a' + '\x01'; // Centrer
  out += ESC + '!' + '\x38'; // Double hauteur + largeur + gras
  out += `${brand}\n`;
  out += ESC + '!' + '\x00';
  if (address) out += `${address}\n`;
  out += kind === 'KDS' ? '*** BON CUISINE 80MM ***\n' : 'TICKET CLIENT\n';
  out += '------------------------------------------\n';
  out += ESC + '!' + '\x38';
  out += `TICKET ${orderId}\n`;
  out += ESC + '!' + '\x00';
  const buzzerNum = toEscPosAscii(ticket.buzzer_number || ticket.bipper_number || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 12);
  if (buzzerNum) {
    out += ESC + '!' + '\x38';
    out += `BIPEUR #${buzzerNum}\n`;
    out += ESC + '!' + '\x00';
  }
  out += `${service}${payLabel ? ` - ${payLabel}` : ''}\n`;
  if (slot) out += ESC + '!' + '\x18' + `PROGRAMMEE : ${slot}\n` + ESC + '!' + '\x00';
  if (customer) out += `Client : ${customer}\n`;
  if (staff) out += `Equipier : ${staff}\n`;
  out += `${nowStr}\n`;
  out += '------------------------------------------\n';
  out += ESC + 'a' + '\x00'; // Aligner à gauche

  const items = Array.isArray(ticket.items) ? ticket.items : [];
  items.forEach((it) => {
    const qty = Number(it.qty || it.quantity || 1);
    const name = toEscPosAscii(it.name || 'Article');
    const priceStr = it.total !== undefined ? `${Number(it.total).toFixed(2)} EUR` : '';
    out += ESC + '!' + '\x10'; // Double hauteur
    out += priceStr ? formatLineLR(`${qty}x ${name}`, priceStr, 42) : `${qty}x ${name}\n`;
    out += ESC + '!' + '\x00';
    (Array.isArray(it.details) ? it.details : []).forEach((d) => {
      out += `   ${toEscPosAscii(d)}\n`;
    });
  });

  if (ticket.discount_label && Number(ticket.discount_amount || 0) > 0) {
    out += '------------------------------------------\n';
    out += formatLineLR(ticket.discount_label, `-${Number(ticket.discount_amount).toFixed(2)} EUR`);
  }

  if (ticket.total !== undefined && kind !== 'KDS') {
    out += '==========================================\n';
    out += ESC + '!' + '\x18';
    out += formatLineLR('TOTAL TTC', `${Number(ticket.total).toFixed(2)} EUR`);
    out += ESC + '!' + '\x00';
  }

  out += '------------------------------------------\n';
  out += ESC + 'a' + '\x01';

  const parts = [Buffer.from(out, 'latin1')];

  if (ticket.track_url && kind !== 'KDS') {
    parts.push(Buffer.from('Suivez votre commande en direct :\n', 'latin1'));
    parts.push(buildQrCodeBytes(ticket.track_url));
    parts.push(Buffer.from('\n', 'latin1'));
  }

  const reviewUrl = String(ticket.google_review_url || '').trim();
  if (reviewUrl && /^https:\/\//i.test(reviewUrl) && kind !== 'KDS') {
    parts.push(Buffer.from('------------------------------------------\n', 'latin1'));
    parts.push(Buffer.from('Vous avez aime votre repas ?\nSoutenez-nous avec 5 etoiles sur Google :\n', 'latin1'));
    parts.push(buildQrCodeBytes(reviewUrl));
    parts.push(Buffer.from('\n', 'latin1'));
  }

  const footer = kind === 'KDS'
    ? '*** BONNE CUISSON ! ***\n\n\n\n'
    : 'Merci pour votre commande !\nA tres bientot !\n\n\n\n';
  parts.push(Buffer.from(footer, 'latin1'));
  parts.push(Buffer.from(GS + 'V' + '\x42' + '\x00', 'latin1')); // Coupe-papier automatique partielle

  return Buffer.concat(parts);
}

function sendToTcpPrinter(ip, port, buffer) {
  return new Promise((resolve, reject) => {
    const client = new net.Socket();
    client.setTimeout(3500);
    client.connect(port, ip, () => {
      client.write(buffer, () => {
        client.end();
        resolve({ transport: 'tcp', target: `${ip}:${port}`, bytes: buffer.length });
      });
    });
    client.on('error', (err) => { client.destroy(); reject(err); });
    client.on('timeout', () => { client.destroy(); reject(new Error(`Timeout imprimante ${ip}:${port}`)); });
  });
}

function sendToUsbPrinter(devicePath, buffer) {
  return new Promise((resolve, reject) => {
    fs.writeFile(devicePath, buffer, (err) => {
      if (err) reject(err);
      else resolve({ transport: 'usb', target: devicePath, bytes: buffer.length });
    });
  });
}

const server = http.createServer((req, res) => {
  const origin = req.headers.origin;
  if (origin !== undefined && !isAllowedOrigin(origin)) {
    res.writeHead(403, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ success: false, error: 'Origine non autorisée sur Print Bridge.' }));
  }
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Requested-With, X-Print-Bridge, Access-Control-Request-Private-Network');
  if (req.headers['access-control-request-private-network']) {
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
  }
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

  if (req.method === 'GET' && (req.url === '/' || req.url === '/health')) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({
      ok: true,
      service: 'pizza-hub-print-bridge',
      version: '5.1.0',
      uptime_sec: Math.round(process.uptime()),
      last_print_at: lastPrintAt,
      default_printer: DEFAULT_USB_PATH || `${DEFAULT_PRINTER_IP}:${DEFAULT_PRINTER_PORT}`
    }));
  }

  if ((req.method === 'GET' || req.method === 'POST') && req.url === '/discover') {
    const secFetchDest = String(req.headers['sec-fetch-dest'] || '').toLowerCase();
    const secFetchMode = String(req.headers['sec-fetch-mode'] || '').toLowerCase();
    const hasAppIntent = Boolean(req.headers['x-requested-with'] || req.headers['x-print-bridge'] || (origin && isAllowedOrigin(origin)));
    if (req.method === 'GET' && (secFetchDest === 'image' || secFetchMode === 'no-cors' || (!hasAppIntent && String(req.headers['sec-fetch-site'] || '').toLowerCase() === 'cross-site'))) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: 'Découverte LAN cross-site non autorisée.' }));
    }
    const now = Date.now();
    if (lastDiscoverCache && (now - lastDiscoverAt) < DISCOVER_COOLDOWN_MS) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ...lastDiscoverCache, cached: true }));
    }
    lastDiscoverAt = now;
    discoverLanPrinters(DEFAULT_PRINTER_PORT).then((printers) => {
      const payload = { ok: true, count: printers.length, printers };
      lastDiscoverCache = payload;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(payload));
    }).catch((err) => {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    });
    return;
  }

  if (req.method === 'POST' && req.url === '/drawer') {
    const now = Date.now();
    if (now - lastDrawerAt < 2000) {
      res.writeHead(429, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: 'Ouverture tiroir limitée (patientez 2s).' }));
    }
    lastDrawerAt = now;
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; if (raw.length > 16384) req.destroy(); });
    req.on('end', async () => {
      try {
        const body = JSON.parse(raw || '{}');
        const pulse = Buffer.from([0x1b, 0x70, 0x00, 0x19, 0xfa]); // ESC p 0 25 250
        const target = resolvePrinterTarget(body);
        const result = target.usbPath ? await sendToUsbPrinter(target.usbPath, pulse) : await sendToTcpPrinter(target.ip, target.port, pulse);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, drawer: 'opened', ...result }));
      } catch (err) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  if (req.method === 'POST' && req.url === '/print') {
    const now = Date.now();
    while (printTimestamps.length && now - printTimestamps[0] > 60000) {
      printTimestamps.shift();
    }
    if (printTimestamps.length >= 30) {
      res.writeHead(429, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: 'Limite d\'impression atteinte (max 30 tickets/min).' }));
    }
    printTimestamps.push(now);
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; if (raw.length > 512000) req.destroy(); });
    req.on('end', async () => {
      try {
        const ticket = JSON.parse(raw || '{}');
        const escposBuffer = buildEscPosPayload(ticket);
        const target = resolvePrinterTarget(ticket);

        let result;
        if (target.usbPath) {
          result = await sendToUsbPrinter(target.usbPath, escposBuffer);
        } else {
          result = await sendToTcpPrinter(target.ip, target.port, escposBuffer);
        }
        lastPrintAt = new Date().toISOString();
        console.log(`[PRINT OK] Ticket #${ticket.order_id || '?'} -> ${result.target} (${result.bytes} octets)`);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, ...result }));
      } catch (err) {
        console.error('[PRINT ERR]', err.message);
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  if (req.method === 'POST' && req.url === '/buzzer/ring') {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; if (raw.length > 8192) req.destroy(); });
    req.on('end', async () => {
      try {
        const body = JSON.parse(raw || '{}');
        const puck = String(body.bipper_number || body.buzzer_number || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 12);
        if (!puck) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ ok: false, error: 'Numéro de bipeur manquant.' }));
        }
        const buzzerHost = String(process.env.BUZZER_HOST || '').trim();
        const buzzerPort = parseInt(process.env.BUZZER_PORT || '4001', 10) || 4001;
        const buzzerDevice = String(process.env.BUZZER_DEVICE || '').trim();
        const cmdBuffer = Buffer.from(`CALL ${puck}\r\n`, 'ascii');

        if (buzzerDevice) {
          await sendToUsbPrinter(buzzerDevice, cmdBuffer);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ ok: true, simulated: false, transport: 'serial', puck }));
        }
        if (buzzerHost && isPrivateLanIpv4(buzzerHost)) {
          await sendToTcpPrinter(buzzerHost, buzzerPort, cmdBuffer);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ ok: true, simulated: false, transport: 'tcp', puck }));
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ ok: true, simulated: true, puck, message: 'Mode base bipeur universelle (clavier comptoir).' }));
      } catch (err) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: err.message }));
      }
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
});

if (require.main === module) {
  server.listen(BRIDGE_PORT, '127.0.0.1', () => {
    console.log('====================================================');
    console.log('  PIZZA HUB OS — PONT D\'IMPRESSION 80MM ESC/POS');
    console.log(`  Écoute locale : http://localhost:${BRIDGE_PORT}/print`);
    console.log(`  Imprimante    : ${DEFAULT_USB_PATH || `${DEFAULT_PRINTER_IP}:${DEFAULT_PRINTER_PORT}`}`);
    console.log('====================================================');
  });
}

module.exports = {
  isAllowedOrigin,
  resolvePrinterTarget,
  buildEscPosPayload,
  buildQrCodeBytes,
  server
};
