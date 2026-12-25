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

export function getEnv() {
  return {
    port: getPort(process.env.PORT),
    nodeEnv: process.env.NODE_ENV ?? 'development',
    frontendUrl: getFrontendUrl(process.env.FRONTEND_URL),
  };
}
