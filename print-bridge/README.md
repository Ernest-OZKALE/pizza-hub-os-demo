# Pizza Hub OS — Pont d'Impression Thermique 80mm (v5.0)

Pont local 100 % natif Node.js (zéro dépendance `npm`) pour l'impression ESC/POS directe, l'ouverture du tiroir-caisse (`POST /drawer`) et la découverte automatique des imprimantes réseau (`GET /discover`).

## Installation en 1 clic (démarrage automatique au boot)

- **Windows** : clic droit sur `install-windows.ps1` → *Exécuter avec PowerShell*.
- **macOS** : dans le Terminal, lancez `bash install-macos.sh`.
- **Démarrage manuel rapide** : double-cliquez sur `start-bridge.bat` ou lancez `PRINTER_IP=192.168.1.200 node bridge.js`.

## Points d'accès locaux (`http://127.0.0.1:9100`)

- `GET /health` : état du pont (utilisé par le voyant **Imprimante 80mm** dans la caisse POS).
- `GET /discover` : scan rapide du réseau local pour trouver les imprimantes ESC/POS (port 9100).
- `POST /print` : impression ticket client / bon cuisine avec QR code et coupe-papier automatique.
- `POST /drawer` : impulsion d'ouverture du tiroir-caisse RJ11 (`ESC p`).
