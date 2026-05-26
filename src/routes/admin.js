const express = require('express');
const path = require('path');

const router = express.Router();

// Admin SPA entry point: everything under /admin serves the same HTML
// (login + panel). Auth is handled client-side via /api/auth/me.
router.get(['/', '/login', '/news', '/news/new', '/news/edit/:id',
           '/categories', '/admins', '/settings'], (req, res) => {
  res.sendFile(path.join(__dirname, '..', '..', 'admin', 'index.html'));
});

module.exports = router;
