import { ObjectId } from 'mongodb';
import { fromNodeHeaders } from 'better-auth/node';
import { COLLECTIONS } from '../config/collections.js';

export function requireAuth(auth, database, env) {
  return async function checkAuthentication(req, res, next) {
    let userId = null;

    // 1. BetterAuth cookie session দিয়ে চেক (Google OAuth ও ব্রাউজার সেশনের জন্য)
    try {
      const sessionResult = await auth.api.getSession({
        headers: fromNodeHeaders(req.headers),
      });
      userId = sessionResult?.user?.id ?? null;
    } catch {
      userId = null;
    }

    // 2. Cookie session না পেলে Bearer JWT fallback
    if (!userId) {
      const authorization = req.get('authorization') ?? '';
      const match = authorization.match(/^Bearer\s+(.+)$/i);

      if (!match) {
        return res.status(401).json({ message: 'A Bearer token is required.' });
      }

      try {
        const result = await auth.api.verifyJWT({
          body: {
            token: match[1],
            issuer: env.betterAuthUrl,
          },
        });
        userId = result?.payload?.sub ?? null;
      } catch {
        return res
          .status(401)
          .json({ message: 'The token is invalid or expired.' });
      }
    }

    if (!userId || !ObjectId.isValid(userId)) {
      return res
        .status(401)
        .json({ message: 'The token contains an invalid user ID.' });
    }

    const user = await database
      .collection(COLLECTIONS.users)
      .findOne(
        { _id: new ObjectId(userId) },
        {
          projection: {
            _id: 1,
            name: 1,
            email: 1,
            image: 1,
            role: 1,
            isActive: 1,
          },
        },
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
