import { mongodbAdapter } from '@better-auth/mongo-adapter';
import { betterAuth } from 'better-auth';
import { jwt } from 'better-auth/plugins';

function trimTrailingSlash(url = '') {
  return url.replace(/\/+$/, '');
}

export function createAuth(database, env) {
  const frontendURL = trimTrailingSlash(env.frontendUrl);
  const rawBaseURL = trimTrailingSlash(env.betterAuthUrl);
  const baseURL =
    env.nodeEnv === 'production' && frontendURL ? frontendURL : rawBaseURL;

  const isHttps = baseURL.startsWith('https://');
  const isProd = env.nodeEnv === 'production' && isHttps;

  const trustedOrigins = Array.from(
    new Set(
      [
        frontendURL,
        rawBaseURL,
        'http://localhost:3000',
        ...(env.extraTrustedOrigins ? env.extraTrustedOrigins.split(',') : []),
      ]
        .map(u => trimTrailingSlash(u.trim()))
        .filter(Boolean),
    ),
  );

  const socialProviders = {};

  if (env.googleClientId && env.googleClientSecret) {
    socialProviders.google = {
      clientId: env.googleClientId,
      clientSecret: env.googleClientSecret,
      redirectURI: `${baseURL}/api/auth/callback/google`,
    };
  } else {
    console.warn(
      'Google sign-in is disabled. Set both Google OAuth variables to enable it.',
    );
  }

  return betterAuth({
    appName: 'CaterPro',
    baseURL,
    secret: env.betterAuthSecret,
    trustedOrigins,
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
        sameSite: 'lax',
        secure: isProd,
        httpOnly: true,
      },
    },
    plugins: [
      jwt({
        jwt: {
          issuer: baseURL,
          audience: 'caterpro-api',
          expirationTime: '15m',
        },
      }),
    ],
  });
}
