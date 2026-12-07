# BazaarCraft 3D — Windows PC Build & Run Instructions

## 1. Environment Note
This repository runs live on Node.js + Express + WebSockets (`tsx server.ts`) on port `3000`, and includes an Electron desktop wrapper (`electron/main.cjs` + `electron-builder.json`) to produce a standalone Windows x64 `.exe` and NSIS installer. Because the cloud build sandbox runs Linux without Windows/Wine/NSIS binaries, build the `.exe` installer on a Windows 10/11 PC (or GitHub Actions Windows runner) using the steps below.

## 2. Run Locally (Web + LAN / Online Multiplayer Server)
```bash
npm install
npm run test       # Run deterministic economy & checkout unit tests
npm run build      # Build production Vite client bundle
npm run start      # Start server on http://localhost:3000
```

## 3. Build Runnable Windows `.exe` & NSIS Installer
On a Windows 10/11 PC with Node.js 20+:
```powershell
npm install
npm install --save-dev electron electron-builder
npm run build
npx electron-builder --config electron-builder.json --win
```
Outputs are created inside `release/`:
- `BazaarCraft 3D Supermarket Simulator Setup x.x.x.exe` (NSIS Windows Installer)
- `BazaarCraft 3D Supermarket Simulator x.x.x.exe` (Standalone Portable Windows EXE)

For online cooperative multiplayer from the Windows desktop build, either connect to the hosted Node/WebSocket server URL or run `npm run start` on the host PC and share the generated Room Code (e.g. `MKT-XXXX`).
