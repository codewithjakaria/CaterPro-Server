import { ObjectId } from 'mongodb';
import { COLLECTIONS } from '../config/collections.js';

export function requireAuth(auth, database, env) {
  return async function checkAuthentication(req, res, next) {
    const authorization = req.get('authorization') ?? '';
    const match = authorization.match(/^Bearer\s+(.+)$/i);

    if (!match) {
      return res.status(401).json({ message: 'A Bearer token is required.' });
    }

    let payload;
    try {
      const result = await auth.api.verifyJWT({
        body: {
          token: match[1],
          issuer: env.betterAuthUrl,
        },
      });
      payload = result.payload;
    } catch {
      return res.status(401).json({ message: 'The token is invalid or expired.' });
    }

    if (!payload?.sub) {
      return res.status(401).json({ message: 'The token is invalid or expired.' });
    }

    if (!ObjectId.isValid(payload.sub)) {
      return res.status(401).json({ message: 'The token contains an invalid user ID.' });
    }

    const user = await database.collection(COLLECTIONS.users).findOne(
      { _id: new ObjectId(payload.sub) },
      { projection: { _id: 1, name: 1, email: 1, image: 1, role: 1, isActive: 1 } },
    );

    if (!user || user.isActive === false) {
      return res.status(401).json({ message: 'This account is unavailable.' });
    }

    // Read the role from MongoDB so a recent Admin role change takes effect immediately.
    req.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      image: user.image ?? null,
      role: user.role ?? 'customer',
    };

    return next();
  };
}
