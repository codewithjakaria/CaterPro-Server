import { ObjectId } from 'mongodb';
import { COLLECTIONS } from '../config/collections.js';

const MAX_LIMIT = 50;
const MAX_PRICE = 10_000_000;

function createHttpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function readTextQuery(value, fieldName, maxLength) {
  if (value === undefined) return null;
  if (typeof value !== 'string') {
    throw createHttpError(400, `${fieldName} must be a single text value.`);
  }

  const text = value.trim();
  if (text.length > maxLength) {
    throw createHttpError(400, `${fieldName} cannot exceed ${maxLength} characters.`);
  }

  return text || null;
}

function readPositiveInteger(value, fieldName, defaultValue, maximum) {
  if (value === undefined) return defaultValue;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw createHttpError(400, `${fieldName} must be a whole number.`);
  }

  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > maximum) {
    throw createHttpError(400, `${fieldName} must be between 1 and ${maximum}.`);
  }

  return number;
}

function readPrice(value, fieldName) {
  if (value === undefined) return null;
  if (typeof value !== 'string' || !/^\d+(\.\d{1,2})?$/.test(value)) {
    throw createHttpError(400, `${fieldName} must be a valid price.`);
  }

  const price = Number(value);
  if (!Number.isFinite(price) || price < 0 || price > MAX_PRICE) {
    throw createHttpError(400, `${fieldName} must be between 0 and ${MAX_PRICE}.`);
  }

  return price;
}

function escapeRegularExpression(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function readSort(value) {
  if (value === undefined) return { createdAt: -1 };
  if (typeof value !== 'string') {
    throw createHttpError(400, 'Sort must be one supported value.');
  }

  const sortOptions = {
    newest: { createdAt: -1 },
    'low-to-high': { pricePerPerson: 1, _id: 1 },
    'high-to-low': { pricePerPerson: -1, _id: 1 },
    'price-asc': { pricePerPerson: 1, _id: 1 },
    'price-desc': { pricePerPerson: -1, _id: 1 },
  };

  const sort = sortOptions[value];
  if (!sort) {
    throw createHttpError(400, 'Sort must be newest, low-to-high, or high-to-low.');
  }

  return sort;
}

function readPackageId(value) {
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) {
    throw createHttpError(400, 'Package ID is invalid.');
  }
  return new ObjectId(value);
}

function emptyPackageList(res, page, limit) {
  return res.status(200).json({
    items: [],
    pagination: { page, limit, total: 0, totalPages: 0 },
  });
}

// Add public kitchen names to cards without fetching a user for every package.
async function addBusinessNames(database, items) {
  const managerIds = [...new Set(items.map((item) => item.managerId).filter(
    (id) => typeof id === 'string' && /^[a-f\d]{24}$/i.test(id),
  ))];
  const managers = managerIds.length ? await database.collection(COLLECTIONS.users)
    .find({ _id: { $in: managerIds.map((id) => new ObjectId(id)) } }, { projection: { name: 1, businessName: 1 } })
    .toArray() : [];
  const businessNames = new Map(managers.map((manager) => [
    manager._id.toString(), manager.businessName || manager.name,
  ]));
  return items.map((item) => ({
    ...item,
    businessName: businessNames.get(item.managerId) || null,
  }));
}

export function listPublicPackages(database) {
  return async function getPackages(req, res) {
    const search = readTextQuery(req.query.search, 'Search', 120);
    const category = readTextQuery(req.query.category, 'Category', 100);
    const minPrice = readPrice(req.query.minPrice, 'Minimum price');
    const maxPrice = readPrice(req.query.maxPrice, 'Maximum price');
    const guests = readPositiveInteger(req.query.guests, 'Guests', null, 100_000);
    const page = readPositiveInteger(req.query.page, 'Page', 1, 1_000_000);
    const limit = readPositiveInteger(req.query.limit, 'Limit', 10, MAX_LIMIT);
    const sort = readSort(req.query.sort);

    if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
      throw createHttpError(400, 'Minimum price cannot be greater than maximum price.');
    }

    const filter = { status: 'published' };

    if (search) {
      const expression = { $regex: escapeRegularExpression(search), $options: 'i' };
      const businesses = await database.collection(COLLECTIONS.users)
        .find({ $or: [{ businessName: expression }, { name: expression }] }, { projection: { _id: 1 } })
        .toArray();
      filter.$or = [
        { name: expression },
        { 'menuItems.name': expression },
        { managerId: { $in: businesses.map((business) => business._id.toString()) } },
      ];
    }

    if (guests !== null) filter.minimumGuests = { $lte: guests };

    if (category) {
      if (/^[a-f\d]{24}$/i.test(category)) {
        filter.categoryId = new ObjectId(category);
      } else {
        const safeCategory = escapeRegularExpression(category);
        const categoryDocument = await database.collection(COLLECTIONS.categories).findOne({
          $or: [
            { slug: category.toLowerCase() },
            { name: { $regex: `^${safeCategory}$`, $options: 'i' } },
          ],
        });

        if (!categoryDocument) return emptyPackageList(res, page, limit);
        filter.categoryId = categoryDocument._id;
      }
    }

    if (minPrice !== null || maxPrice !== null) {
      filter.pricePerPerson = {};
      if (minPrice !== null) filter.pricePerPerson.$gte = minPrice;
      if (maxPrice !== null) filter.pricePerPerson.$lte = maxPrice;
    }

    const packagesCollection = database.collection(COLLECTIONS.packages);
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      packagesCollection.find(filter).sort(sort).skip(skip).limit(limit).toArray(),
      packagesCollection.countDocuments(filter),
    ]);

    const packages = await addBusinessNames(database, items);

    res.status(200).json({
      items: packages,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  };
}

export function getPublicPackage(database) {
  return async function getPackageDetails(req, res) {
    const packageId = readPackageId(req.params.id);
    const packageItem = await database.collection(COLLECTIONS.packages).findOne({
      _id: packageId,
      status: 'published',
    });

    if (!packageItem) throw createHttpError(404, 'Package not found.');

    let business = null;
    if (typeof packageItem.managerId === 'string' && /^[a-f\d]{24}$/i.test(packageItem.managerId)) {
      const manager = await database.collection(COLLECTIONS.users).findOne(
        { _id: new ObjectId(packageItem.managerId), role: 'manager' },
        {
          projection: {
            name: 1,
            image: 1,
            businessName: 1,
            businessDescription: 1,
            businessAddress: 1,
            businessImage: 1,
            phone: 1,
            businessPhone: 1,
            contactNumber: 1,
          },
        },
      );

      if (manager) {
        business = {
          managerId: manager._id.toString(),
          name: manager.businessName || manager.name || 'Catering business',
          businessName: manager.businessName || null,
          description: manager.businessDescription || null,
          address: manager.businessAddress || null,
          phone: manager.phone || manager.businessPhone || manager.contactNumber || null,
          image: manager.businessImage || manager.image || null,
        };
      }
    }

    res.status(200).json({ package: packageItem, business });
  };
}

// The homepage highlights the six newest published packages in active categories.
export function listFeaturedPackages(database) {
  return async function getFeaturedPackages(_req, res) {
    const categories = await database.collection(COLLECTIONS.categories)
      .find({ active: true }, { projection: { _id: 1 } })
      .toArray();
    const categoryIds = categories.map((category) => category._id);

    if (!categoryIds.length) return res.status(200).json({ items: [] });

    const items = await database.collection(COLLECTIONS.packages)
      .find({ status: 'published', categoryId: { $in: categoryIds } })
      .sort({ createdAt: -1, _id: -1 })
      .limit(6)
      .toArray();

    return res.status(200).json({ items: await addBusinessNames(database, items) });
  };
}
