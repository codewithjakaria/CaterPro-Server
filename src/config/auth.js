import { mongodbAdapter } from '@better-auth/mongo-adapter';
import { betterAuth } from 'better-auth';
import { jwt } from 'better-auth/plugins';

export function createAuth(database, env) {
  const socialProviders = {};

  if (env.googleClientId && env.googleClientSecret) {
    socialProviders.google = {
      clientId: env.googleClientId,
      clientSecret: env.googleClientSecret,
    };
  } else {
    console.warn('Google sign-in is disabled. Set both Google OAuth variables to enable it.');
  }

  return betterAuth({
    appName: 'CaterPro',
    baseURL: env.betterAuthUrl,
    secret: env.betterAuthSecret,
    trustedOrigins: [env.frontendUrl],
    database: mongodbAdapter(database),
    emailAndPassword: {
      enabled: true,
    },
    socialProviders,
    user: {
      additionalFields: {
        role: {
          type: 'string',
          required: true,
          defaultValue: 'customer',
          input: false,
        },
      },
    },
    advanced: {
      defaultCookieAttributes: {
        sameSite: env.nodeEnv === 'production' ? 'none' : 'lax',
        secure: env.nodeEnv === 'production',
        httpOnly: true,
      },
    },
    plugins: [
      jwt({
        jwt: {
          issuer: env.betterAuthUrl,
          audience: 'caterpro-api',
          expirationTime: '15m',
        },
      }),
    ],
  });
}
