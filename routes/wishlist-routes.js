import express from 'express';
import { authenticateUser } from '../middleware/auth-middleware.js';
import { executeQuery } from '../services/mysql-services.js';

const router = express.Router();
router.use(authenticateUser);

router.get('/', async (req, res, next) => {
  try {
    const rows = await executeQuery(
      `SELECT w.id, w.listing_id, l.title, l.price, l.slug
       FROM wishlists w JOIN listings l ON l.id = w.listing_id
       WHERE w.user_id = ? AND l.status = 'approved' AND l.deleted_at IS NULL
       ORDER BY w.id DESC`,
      [req.user.id],
    );
    res.status(200).json({ success: true, message: 'Wishlist fetched successfully.', data: rows });
  } catch (error) { next(error); }
});

router.post('/:listingId', async (req, res, next) => {
  try {
    const listingId = Number(req.params.listingId);
    const listings = await executeQuery(
      `SELECT id FROM listings WHERE id = ? AND status = 'approved' AND deleted_at IS NULL LIMIT 1`,
      [listingId],
    );
    if (!listings.length) return res.status(404).json({ success: false, message: 'Listing not found.' });
    await executeQuery('INSERT IGNORE INTO wishlists (user_id, listing_id) VALUES (?, ?)', [req.user.id, listingId]);
    res.status(201).json({ success: true, message: 'Listing added to wishlist.' });
  } catch (error) { next(error); }
});

router.delete('/:listingId', async (req, res, next) => {
  try {
    await executeQuery('DELETE FROM wishlists WHERE user_id = ? AND listing_id = ?', [req.user.id, Number(req.params.listingId)]);
    res.status(200).json({ success: true, message: 'Listing removed from wishlist.' });
  } catch (error) { next(error); }
});

export default router;
