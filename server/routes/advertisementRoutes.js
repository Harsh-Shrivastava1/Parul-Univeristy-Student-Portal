const { Router } = require('express');
const advertisementController = require('../controllers/advertisementController');
const { optionalAuth } = require('../middleware/auth');

const router = Router();

// Read-only (TEC-owned data). PUBLIC since Dec 2026: anyone can browse the
// openings and read an advert without an account; applying still needs a
// student login (TEC POST /api/applications). Visitors get the advert without
// the Internship Cell contact person and email (see the controller).
router.get('/', optionalAuth, advertisementController.list);
router.get('/:id', optionalAuth, advertisementController.getOne);

module.exports = router;
