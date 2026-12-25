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
  return {
    port: getPort(process.env.PORT),
    nodeEnv: process.env.NODE_ENV ?? 'development',
    frontendUrl: getFrontendUrl(process.env.FRONTEND_URL),
    mongoUri: getMongoUri(process.env.MONGODB_URI),
    mongoDbName: getDatabaseName(process.env.MONGODB_DB_NAME),
  };
}
