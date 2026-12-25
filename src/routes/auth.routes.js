import { toNodeHandler } from 'better-auth/node';

export function mountAuthRoutes(app, auth) {
  // Mount before express.json() so BetterAuth can read the original request body.
  app.all('/api/auth/{*authPath}', toNodeHandler(auth));
}
