const express = require('express');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');

const router = express.Router();

// ── Multer config ────────────────────────────────────────────────────────────

const ALLOWED_MIMES = [
  'image/jpeg', 'image/png', 'image/gif', 'image/webp',
  'video/mp4', 'video/webm', 'video/quicktime',
];

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, req.app.locals.uploadsDir),
  filename: (req, file, cb) => {
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}_${safe}`);
  },
});

const fileFilter = (req, file, cb) => {
  if (ALLOWED_MIMES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('INVALID_FILE_TYPE'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 500 * 1024 * 1024 }, // 500MB
});

// ── GET items (para el panel admin) ──────────────────────────────────────────

router.get('/items', (req, res) => {
  const { readPlaylist, BASE_URL } = req.app.locals;
  const data = readPlaylist();

  const items = data.items
    .sort((a, b) => a.order - b.order)
    .map(item => ({
      ...item,
      url: `${BASE_URL}/media/${item.filename}`,
    }));

  res.json({ refresh_interval: data.refresh_interval, items });
});

// ── POST upload ──────────────────────────────────────────────────────────────

router.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No se recibio ningun archivo' });
  }

  const { readPlaylist, writePlaylist, BASE_URL } = req.app.locals;
  const data = readPlaylist();

  const isVideo = req.file.mimetype.startsWith('video/');
  const maxOrder = data.items.reduce((max, i) => Math.max(max, i.order), 0);

  const newItem = {
    id: uuidv4(),
    type: isVideo ? 'video' : 'image',
    filename: req.file.filename,
    duration: isVideo ? 0 : 10,
    order: maxOrder + 1,
  };

  data.items.push(newItem);
  writePlaylist(data);

  res.status(201).json({
    ...newItem,
    url: `${BASE_URL}/media/${newItem.filename}`,
  });
});

// ── DELETE item ──────────────────────────────────────────────────────────────

router.delete('/items/:id', (req, res) => {
  const { readPlaylist, writePlaylist, uploadsDir } = req.app.locals;
  const data = readPlaylist();
  const idx = data.items.findIndex(i => i.id === req.params.id);

  if (idx === -1) return res.status(404).json({ error: 'Item no encontrado' });

  const [removed] = data.items.splice(idx, 1);

  // Eliminar archivo fisico (silencioso si ya no existe)
  try {
    fs.unlinkSync(path.join(uploadsDir, removed.filename));
  } catch { /* ignorar */ }

  // Re-numerar orden
  data.items
    .sort((a, b) => a.order - b.order)
    .forEach((item, i) => { item.order = i + 1; });

  writePlaylist(data);
  res.json({ ok: true });
});

// ── PATCH item (actualizar duracion) ─────────────────────────────────────────

router.patch('/items/:id', (req, res) => {
  const { readPlaylist, writePlaylist } = req.app.locals;
  const data = readPlaylist();
  const item = data.items.find(i => i.id === req.params.id);

  if (!item) return res.status(404).json({ error: 'Item no encontrado' });

  const { duration } = req.body;
  if (duration !== undefined) {
    const d = parseInt(duration, 10);
    if (isNaN(d) || d < 0) {
      return res.status(400).json({ error: 'Duracion debe ser un numero >= 0' });
    }
    item.duration = d;
  }

  writePlaylist(data);
  res.json(item);
});

// ── PUT reorder ──────────────────────────────────────────────────────────────

router.put('/reorder', (req, res) => {
  const { readPlaylist, writePlaylist } = req.app.locals;
  const data = readPlaylist();
  const { orderedIds } = req.body;

  if (!Array.isArray(orderedIds)) {
    return res.status(400).json({ error: 'Se requiere orderedIds como array' });
  }

  const currentIds = new Set(data.items.map(i => i.id));
  const newIds = new Set(orderedIds);

  if (currentIds.size !== newIds.size || ![...currentIds].every(id => newIds.has(id))) {
    return res.status(400).json({ error: 'Los IDs no coinciden con la playlist actual' });
  }

  orderedIds.forEach((id, idx) => {
    const item = data.items.find(i => i.id === id);
    if (item) item.order = idx + 1;
  });

  writePlaylist(data);
  res.json({ ok: true });
});

// ── PATCH settings ───────────────────────────────────────────────────────────

router.patch('/settings', (req, res) => {
  const { readPlaylist, writePlaylist } = req.app.locals;
  const data = readPlaylist();
  const { refresh_interval } = req.body;

  if (refresh_interval !== undefined) {
    const ri = parseInt(refresh_interval, 10);
    if (isNaN(ri) || ri < 10) {
      return res.status(400).json({ error: 'refresh_interval debe ser >= 10 segundos' });
    }
    data.refresh_interval = ri;
  }

  writePlaylist(data);
  res.json({ refresh_interval: data.refresh_interval });
});

module.exports = router;
