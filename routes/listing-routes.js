
import express from 'express';

import {
  createListingController,
  getMyListingsController,
  getListingByIdController,
  updateListingController,
  deleteListingController,
  submitListingController,
  uploadListingImagesController,
  removeListingImageController,
  setPrimaryListingImageController,
} from '../controllers/listing-controller.js';

import { authenticateUser } from '../middleware/auth-middleware.js';
import { validateListing } from '../validators/listing-validator.js';
import { uploadListingImages } from '../middleware/listing-upload-middleware.js';
import { validateListingImageUpload } from '../middleware/validate-listing-image-upload.js';

const router = express.Router();

router.use(authenticateUser);

// Create listing with optional image files.
router.post(
  '/',
  uploadListingImages,
  validateListing,
  createListingController,
);

router.get('/my', getMyListingsController);
router.get('/mine', getMyListingsController);

// Separate image upload endpoint, retained for future listing edits.
router.post(
  '/:id/images',
  validateListingImageUpload,
  uploadListingImages,
  uploadListingImagesController,
);

router.get('/:id', getListingByIdController);

router.put(
  '/:id',
  validateListing,
  updateListingController,
);

router.delete('/:id', deleteListingController);

router.patch('/:id/submit', submitListingController);
router.post('/:id/submit', submitListingController);

router.delete('/:id/images/:imageId', removeListingImageController);
router.patch('/:id/images/:imageId/primary', setPrimaryListingImageController);

export default router;
