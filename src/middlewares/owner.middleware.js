import { ObjectId } from 'mongodb';

export function requireDocumentOwner(database, collectionName, ownerField) {
  return async function checkDocumentOwner(req, res, next) {
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'The resource ID is invalid.' });
    }

    const resource = await database.collection(collectionName).findOne({
      _id: new ObjectId(req.params.id),
      [ownerField]: req.user.id,
    });

    // Use 404 for both missing and unowned resources so another user's data is not exposed.
    if (!resource) {
      return res.status(404).json({ message: 'The requested resource was not found.' });
    }

    req.resource = resource;
    return next();
  };
}
