const { contextBridge } = require('electron');
const path = require('path');
const fs = require('fs');

// Resolve API URL in priority order:
// 1. CADE_API_URL env var
// 2. cade-config.json next to the executable ({"apiUrl": "https://..."})
// 3. default localhost (dev)
function resolveApiUrl() {
  if (process.env.CADE_API_URL) return process.env.CADE_API_URL;

  try {
    const exeDir = path.dirname(process.execPath);
    const cfgPath = path.join(exeDir, 'cade-config.json');
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
      if (cfg.apiUrl) return cfg.apiUrl;
    }
  } catch {
    // ignore — fall back to default
  }

  return 'http://localhost:3001';
}

contextBridge.exposeInMainWorld('__CADE_API_URL__', resolveApiUrl());
