const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const apiRoutes = require('./routes/api');
const adminRoutes = require('./routes/admin');

const PORT = process.env.PORT || 3000;
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;

// Asegurar que existan los directorios necesarios
fs.mkdirSync(path.join(__dirname, 'uploads'), { recursive: true });
fs.mkdirSync(path.join(__dirname, 'data'), { recursive: true });

// Seed playlist.json si no existe
const playlistPath = path.join(__dirname, 'data', 'playlist.json');
if (!fs.existsSync(playlistPath)) {
  fs.writeFileSync(playlistPath, JSON.stringify({ refresh_interval: 300, items: [] }, null, 2));
}

// ── Helpers de persistencia ──────────────────────────────────────────────────

function readPlaylist() {
  try {
    return JSON.parse(fs.readFileSync(playlistPath, 'utf8'));
  } catch {
    return { refresh_interval: 300, items: [] };
  }
}

function writePlaylist(data) {
  fs.writeFileSync(playlistPath, JSON.stringify(data, null, 2));
}

// ── App Express ──────────────────────────────────────────────────────────────

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Archivos estáticos
app.use('/media', express.static(path.join(__dirname, 'uploads')));
app.use('/admin', express.static(path.join(__dirname, 'public', 'admin')));

// Inyectar helpers y config en app.locals para que las rutas los usen
app.locals.readPlaylist = readPlaylist;
app.locals.writePlaylist = writePlaylist;
app.locals.BASE_URL = BASE_URL;
app.locals.uploadsDir = path.join(__dirname, 'uploads');

// Rutas
app.use('/api', apiRoutes);
app.use('/api/admin', adminRoutes);

// Redirect raíz al panel admin
app.get('/', (req, res) => res.redirect('/admin'));

// Error handler global (incluye errores de Multer)
app.use((err, req, res, next) => {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'Archivo demasiado grande (max 500MB)' });
  }
  if (err.message === 'INVALID_FILE_TYPE') {
    return res.status(400).json({ error: 'Tipo de archivo no permitido. Usa: JPG, PNG, GIF, WEBP, MP4, WEBM, MOV' });
  }
  console.error('Error:', err.message);
  res.status(500).json({ error: 'Error interno del servidor' });
});

app.listen(PORT, () => {
  console.log(`Digital Signage Server corriendo en ${BASE_URL}`);
  console.log(`Panel admin: ${BASE_URL}/admin`);
  console.log(`API playlist: ${BASE_URL}/api/playlist`);
});
