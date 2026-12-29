import { ObjectId } from 'mongodb';
import { COLLECTIONS } from '../config/collections.js';

function createHttpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function makeSlug(text) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function readCategoryForm(body) {
  const name = String(body?.name ?? '').trim();
  const description = String(body?.description ?? '').trim();
  const slug = makeSlug(String(body?.slug ?? name));
  const imageUrl = String(body?.imageUrl ?? '').trim();
  const icon = String(body?.icon ?? '').trim();

  if (name.length < 2 || name.length > 80) {
    throw createHttpError(400, 'Category name must be 2 to 80 characters.');
  }
  if (!slug || slug.length > 80) {
    throw createHttpError(400, 'Category needs a valid slug using English letters and numbers.');
  }
  if (description.length > 500) {
    throw createHttpError(400, 'Category description cannot exceed 500 characters.');
  }
  if (icon.length > 64) {
    throw createHttpError(400, 'Category icon cannot exceed 64 characters.');
  }

  if (imageUrl) {
    try {
      const parsedUrl = new URL(imageUrl);
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) throw new Error('Invalid protocol');
    } catch {
      throw createHttpError(400, 'Category image must be a valid HTTP or HTTPS URL.');
    }
  }

  return {
    name,
    slug,
    description,
    imageUrl: imageUrl || null,
    icon: icon || null,
  };
}

function readCategoryId(id) {
  if (!ObjectId.isValid(id)) {
    throw createHttpError(400, 'Category ID is invalid.');
  }
  return new ObjectId(id);
}

async function makeSureSlugIsAvailable(categories, slug, currentId = null) {
  const query = { slug };
  if (currentId) query._id = { $ne: currentId };

  const existingCategory = await categories.findOne(query, { projection: { _id: 1 } });
  if (existingCategory) {
    throw createHttpError(409, 'A category with this slug already exists.');
  }
}

function isDuplicateKeyError(error) {
  return error?.code === 11000;
}

export function listPublicCategories(database) {
  return async function getActiveCategories(req, res) {
    if (req.query.sort === 'popular' || req.query.counts === 'true') {
      // Rank active categories by their number of published packages.
      const categories = await database.collection(COLLECTIONS.categories).aggregate([
        { $match: { active: true } },
        {
          $lookup: {
            from: COLLECTIONS.packages,
            let: { categoryId: '$_id' },
            pipeline: [
              { $match: { status: 'published', $expr: { $eq: ['$categoryId', '$$categoryId'] } } },
              { $count: 'count' },
            ],
            as: 'packageTotals',
          },
        },
        { $set: { packageCount: { $ifNull: [{ $first: '$packageTotals.count' }, 0] } } },
        { $project: { packageTotals: 0 } },
        { $sort: req.query.sort === 'popular' ? { packageCount: -1, name: 1 } : { name: 1 } },
        ...(req.query.sort === 'popular' ? [{ $limit: 5 }] : []),
      ]).toArray();
      return res.status(200).json({ items: categories });
    }

    const categories = await database.collection(COLLECTIONS.categories)
      .find({ active: true })
      .sort({ name: 1 })
      .toArray();

    res.status(200).json({ items: categories });
  };
}

export function listAdminCategories(database) {
  return async function getAllCategories(_req, res) {
    const categories = await database.collection(COLLECTIONS.categories)
      .find({})
      .sort({ name: 1 })
      .toArray();

    res.status(200).json({ items: categories });
  };
}

export function createCategory(database) {
  return async function addCategory(req, res) {
    const form = readCategoryForm(req.body);
    const categories = database.collection(COLLECTIONS.categories);
    await makeSureSlugIsAvailable(categories, form.slug);

    const now = new Date();
    const category = {
      ...form,
      active: true,
      createdAt: now,
      updatedAt: now,
    };

    try {
      const result = await categories.insertOne(category);
      res.status(201).json({ category: { ...category, _id: result.insertedId } });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw createHttpError(409, 'A category with this slug already exists.');
      }
      throw error;
    }
  };
}

export function updateCategory(database) {
  return async function editCategory(req, res) {
    const categoryId = readCategoryId(req.params.id);
    const form = readCategoryForm(req.body);
    const categories = database.collection(COLLECTIONS.categories);
    await makeSureSlugIsAvailable(categories, form.slug, categoryId);

    try {
      const result = await categories.updateOne(
        { _id: categoryId },
        { $set: { ...form, updatedAt: new Date() } },
      );

      if (result.matchedCount === 0) {
        throw createHttpError(404, 'Category not found.');
      }

      // Keep current package cards in sync. Booking snapshots are not changed.
      await database.collection(COLLECTIONS.packages).updateMany(
        { categoryId },
        { $set: { categoryName: form.name, updatedAt: new Date() } },
      );

      const updatedCategory = await categories.findOne({ _id: categoryId });
      res.status(200).json({ category: updatedCategory });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw createHttpError(409, 'A category with this slug already exists.');
      }
      throw error;
    }
  };
}

export function deactivateCategory(database) {
  return async function markCategoryInactive(req, res) {
    const categoryId = readCategoryId(req.params.id);
    const result = await database.collection(COLLECTIONS.categories).updateOne(
      { _id: categoryId },
      { $set: { active: false, updatedAt: new Date() } },
    );

    if (result.matchedCount === 0) {
      throw createHttpError(404, 'Category not found.');
    }

    res.status(200).json({ message: 'Category deactivated. Existing packages and bookings are preserved.' });
  };
}

export function activateCategory(database) {
  return async function markCategoryActive(req, res) {
    const categoryId = readCategoryId(req.params.id);
    const result = await database.collection(COLLECTIONS.categories).updateOne(
      { _id: categoryId },
      { $set: { active: true, updatedAt: new Date() } },
    );

    if (result.matchedCount === 0) {
      throw createHttpError(404, 'Category not found.');
    }

    res.status(200).json({ message: 'Category activated.' });
  };
}
