const express = require('express');
const router = express.Router();

// GET /api/playlist — formato exacto para la app Android
router.get('/playlist', (req, res) => {
  const { readPlaylist, BASE_URL } = req.app.locals;
  const data = readPlaylist();

  const items = data.items
    .sort((a, b) => a.order - b.order)
    .map(({ id, type, filename, duration, order }) => ({
      id,
      type,
      url: `${BASE_URL}/media/${filename}`,
      duration,
      order,
    }));

  res.json({
    refresh_interval: data.refresh_interval,
    items,
  });
});

module.exports = router;
