import { ObjectId } from 'mongodb';
import { COLLECTIONS } from '../config/collections.js';

function createHttpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function checkWebUrl(value, fieldName, required = false) {
  if (!value && !required) return null;
  if (!value) throw createHttpError(400, `${fieldName} is required.`);

  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Invalid protocol');
    return url.toString();
  } catch {
    throw createHttpError(400, `${fieldName} must be a valid HTTP or HTTPS URL.`);
  }
}

function readMenuItems(menuItems) {
  if (!Array.isArray(menuItems) || menuItems.length === 0 || menuItems.length > 60) {
    throw createHttpError(400, 'Add between 1 and 60 menu items.');
  }

  return menuItems.map((item, index) => {
    const name = String(item?.name ?? '').trim();
    const description = String(item?.description ?? '').trim();
    const category = String(item?.category ?? '').trim();
    const imageUrl = String(item?.imageUrl ?? '').trim();

    if (name.length < 2 || name.length > 100) {
      throw createHttpError(400, `Menu item ${index + 1} name must be 2 to 100 characters.`);
    }
    if (description.length < 5 || description.length > 500) {
      throw createHttpError(400, `Menu item ${index + 1} description must be 5 to 500 characters.`);
    }
    if (category.length < 2 || category.length > 50) {
      throw createHttpError(400, `Menu item ${index + 1} category must be 2 to 50 characters.`);
    }

    return {
      name,
      description,
      category,
      imageUrl: checkWebUrl(imageUrl, `Menu item ${index + 1} image`),
    };
  });
}

function readPackageForm(body) {
  const name = String(body?.name ?? '').trim();
  const description = String(body?.description ?? '').trim();
  const categoryIdValue = String(body?.categoryId ?? '').trim();
  const pricePerPerson = Number(body?.pricePerPerson);
  const minimumGuests = Number(body?.minimumGuests);
  const additionalInfo = String(body?.additionalInfo ?? '').trim();
  const imageUrl = String(body?.imageUrl ?? '').trim();

  if (name.length < 3 || name.length > 120) {
    throw createHttpError(400, 'Package name must be 3 to 120 characters.');
  }
  if (description.length < 10 || description.length > 3000) {
    throw createHttpError(400, 'Package description must be 10 to 3000 characters.');
  }
  if (!ObjectId.isValid(categoryIdValue)) {
    throw createHttpError(400, 'Select a valid catering category.');
  }
  if (!Number.isFinite(pricePerPerson) || pricePerPerson <= 0 || pricePerPerson > 10_000_000) {
    throw createHttpError(400, 'Price per person must be greater than zero and no more than 10000000.');
  }
  if (!Number.isInteger(minimumGuests) || minimumGuests < 1 || minimumGuests > 10000) {
    throw createHttpError(400, 'Minimum guests must be an integer between 1 and 10000.');
  }
  if (additionalInfo.length > 2000) {
    throw createHttpError(400, 'Additional information cannot exceed 2000 characters.');
  }

  return {
    name,
    description,
    categoryId: new ObjectId(categoryIdValue),
    imageUrl: checkWebUrl(imageUrl, 'Package image', true),
    pricePerPerson,
    minimumGuests,
    menuItems: readMenuItems(body?.menuItems),
    additionalInfo,
  };
}

async function findActiveCategory(database, categoryId) {
  const category = await database.collection(COLLECTIONS.categories).findOne({
    _id: categoryId,
    active: true,
  });

  if (!category) {
    throw createHttpError(400, 'Choose an active catering category.');
  }

  return category;
}

function readPackageId(id) {
  if (!ObjectId.isValid(id)) throw createHttpError(400, 'Package ID is invalid.');
  return new ObjectId(id);
}

export function listManagerPackages(database) {
  return async function getMyPackages(req, res) {
    const packages = await database.collection(COLLECTIONS.packages)
      .find({ managerId: req.user.id })
      .sort({ createdAt: -1 })
      .toArray();

    res.status(200).json({ items: packages });
  };
}

export function getManagerPackage(database) {
  return async function getMyPackage(req, res) {
    const packageId = readPackageId(req.params.id);
    const packageItem = await database.collection(COLLECTIONS.packages).findOne({
      _id: packageId,
      managerId: req.user.id,
    });

    if (!packageItem) throw createHttpError(404, 'Package not found.');
    res.status(200).json({ package: packageItem });
  };
}

export function createManagerPackage(database) {
  return async function addPackage(req, res) {
    const form = readPackageForm(req.body);
    const category = await findActiveCategory(database, form.categoryId);
    const now = new Date();

    const packageItem = {
      ...form,
      categoryName: category.name,
      managerId: req.user.id,
      status: 'published',
      createdAt: now,
      updatedAt: now,
    };

    const result = await database.collection(COLLECTIONS.packages).insertOne(packageItem);
    res.status(201).json({ package: { ...packageItem, _id: result.insertedId } });
  };
}

export function updateManagerPackage(database) {
  return async function editMyPackage(req, res) {
    const packageId = readPackageId(req.params.id);
    const form = readPackageForm(req.body);
    const category = await findActiveCategory(database, form.categoryId);

    const result = await database.collection(COLLECTIONS.packages).updateOne(
      { _id: packageId, managerId: req.user.id, status: { $ne: 'archived' } },
      { $set: { ...form, categoryName: category.name, updatedAt: new Date() } },
    );

    if (result.matchedCount === 0) throw createHttpError(404, 'Package not found.');

    const updatedPackage = await database.collection(COLLECTIONS.packages).findOne({ _id: packageId });
    res.status(200).json({ package: updatedPackage });
  };
}

export function archiveManagerPackage(database) {
  return async function archiveMyPackage(req, res) {
    const packageId = readPackageId(req.params.id);
    const result = await database.collection(COLLECTIONS.packages).updateOne(
      { _id: packageId, managerId: req.user.id, status: { $ne: 'archived' } },
      { $set: { status: 'archived', updatedAt: new Date() } },
    );

    if (result.matchedCount === 0) throw createHttpError(404, 'Package not found.');

    res.status(200).json({ message: 'Package archived. Existing bookings are preserved.' });
  };
}
