import { MongoClient } from 'mongodb';

function getSafeErrorDetail(error) {
  const errorName = error?.name ?? 'MongoDBError';
  const errorCode = error?.codeName ?? error?.code;
  const errorMessage = String(error?.message ?? 'No additional details available.')
    .replace(/mongodb(?:\+srv)?:\/\/[^\s]+/gi, '[MongoDB URI hidden]');

  return [errorName, errorCode, errorMessage].filter(Boolean).join(': ');
}

export async function connectDatabase(env) {
  let client;

  try {
    client = new MongoClient(env.mongoUri, {
      serverSelectionTimeoutMS: 10_000,
    });

    await client.connect();

    const database = client.db(env.mongoDbName);
    await database.command({ ping: 1 });

    console.log('MongoDB connection is ready.');
    return { client, database };
  } catch (error) {
    if (client) await client.close().catch(() => {});
    const detail = getSafeErrorDetail(error);
    throw new Error(`MongoDB connection failed: ${detail}. Check credentials and Atlas network access.`);
  }
}
