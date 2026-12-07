const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const http = require('node:http');
const express = require('express');
const { WebSocketServer } = require('ws');

let mainWindow = null;

function startLocalProductionServer() {
  const expressApp = express();
  const distPath = path.join(__dirname, '..', 'dist');
  expressApp.use(express.static(distPath));
  expressApp.get('*', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });

  const server = http.createServer(expressApp);
  new WebSocketServer({ server, path: '/ws' });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

app.whenReady().then(async () => {
  const { port } = await startLocalProductionServer();
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 1024,
    minHeight: 600,
    title: 'BazaarCraft 3D — Supermarket Simulator',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadURL(`http://127.0.0.1:${port}`);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
