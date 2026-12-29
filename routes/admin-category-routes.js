import express from 'express';
import { authenticateAdmin } from '../middleware/admin-auth-middleware.js';
import { requirePermission } from '../middleware/admin-permission-middleware.js';
import {
  createCategory,
  updateCategory,
  deleteCategory,
} from '../controllers/admin-category-controller.js';

const router = express.Router();

router.use(authenticateAdmin);
router.post('/', requirePermission('category.manage'), createCategory);
router.put('/:id', requirePermission('category.manage'), updateCategory);
router.delete('/:id', requirePermission('category.manage'), deleteCategory);

export default router;
