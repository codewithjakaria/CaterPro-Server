import 'dotenv/config';

function getPort(value) {
  const port = Number(value ?? 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be a number between 1 and 65535.');
  }
  return port;
}

function getFrontendUrl(value) {
  const url = value ?? 'http://localhost:3000';
  try {
    return new URL(url).origin;
  } catch {
    throw new Error('FRONTEND_URL must be a valid website URL.');
  }
}

function getMongoUri(value) {
  const uri = value?.trim();
  if (!uri || !/^mongodb(?:\+srv)?:\/\//.test(uri)) {
    throw new Error('MONGODB_URI must start with mongodb:// or mongodb+srv://.');
  }
  return uri;
}

function getDatabaseName(value) {
  const name = value?.trim();
  if (!name) throw new Error('MONGODB_DB_NAME is required.');
  return name;
}

export function getEnv() {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const port = getPort(process.env.PORT);
  const betterAuthSecret = process.env.BETTER_AUTH_SECRET?.trim();
  const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const sslcommerzIsLiveValue = (process.env.SSLCOMMERZ_IS_LIVE ?? 'false').trim().toLowerCase();

  if (!betterAuthSecret || betterAuthSecret.length < 32) {
    throw new Error('BETTER_AUTH_SECRET must contain at least 32 characters.');
  }
  if (Boolean(googleClientId) !== Boolean(googleClientSecret)) {
    throw new Error('Set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, or leave both empty.');
  }
  if (!['true', 'false'].includes(sslcommerzIsLiveValue)) {
    throw new Error('SSLCOMMERZ_IS_LIVE must be true or false.');
  }

  const defaultAuthUrl = nodeEnv === 'production' ? undefined : `http://localhost:${port}`;
  const betterAuthUrl = process.env.BETTER_AUTH_URL?.trim() || defaultAuthUrl;
  if (!betterAuthUrl) throw new Error('BETTER_AUTH_URL is required in production.');

  let normalizedAuthUrl;
  try {
    const parsedUrl = new URL(betterAuthUrl);
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) throw new Error('Invalid protocol');
    if (nodeEnv === 'production' && parsedUrl.protocol !== 'https:') {
      throw new Error('Production BetterAuth URL must use HTTPS.');
    }
    normalizedAuthUrl = parsedUrl.origin;
  } catch {
    throw new Error('BETTER_AUTH_URL must be a valid HTTP or HTTPS server URL.');
  }

  return {
    port,
    nodeEnv,
    frontendUrl: getFrontendUrl(process.env.FRONTEND_URL),
    mongoUri: getMongoUri(process.env.MONGODB_URI),
    mongoDbName: getDatabaseName(process.env.MONGODB_DB_NAME),
    betterAuthSecret,
    betterAuthUrl: normalizedAuthUrl,
    googleClientId,
    googleClientSecret,
    sslcommerzStoreId: process.env.SSLCOMMERZ_STORE_ID?.trim() || '',
    sslcommerzStorePassword: process.env.SSLCOMMERZ_STORE_PASSWORD?.trim() || '',
    sslcommerzIsLive: sslcommerzIsLiveValue === 'true',
    geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
    geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite',
  };
}
