
import { getPublicCategoryTree } from '../services/category-service.js';

// Get public product or service categories.
export const getPublicCategories = async (req, res, next) => {
  try {
    const { type } = req.query;

    // Validate category type.
    if (!type || !['product', 'service'].includes(type)) {
      return res.status(400).json({
        success: false,
        message: 'Category type must be either product or service.',
      });
    }

    const categories = await getPublicCategoryTree(type);

    return res.status(200).json({
      success: true,
      message: `${type} categories retrieved successfully.`,
      data: {
        category_type: type,
        categories,
      },
    });
  } catch (error) {
    next(error);
  }
};
