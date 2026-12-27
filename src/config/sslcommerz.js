function createHttpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function getBaseUrl(env) {
  return env.sslcommerzIsLive
    ? 'https://securepay.sslcommerz.com'
    : 'https://sandbox.sslcommerz.com';
}

function requireCredentials(env) {
  if (!env.sslcommerzStoreId || !env.sslcommerzStorePassword) {
    throw createHttpError(503, 'SSLCommerz is not configured. Add its store credentials to the server environment.');
  }
}

async function readJsonResponse(response) {
  let data;
  try {
    data = await response.json();
  } catch {
    throw createHttpError(502, 'SSLCommerz returned an invalid response.');
  }

  if (!response.ok) {
    throw createHttpError(502, 'SSLCommerz could not process the request.');
  }
  return data;
}

async function sendRequest(url, options) {
  try {
    const response = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(15000),
    });
    return await readJsonResponse(response);
  } catch (error) {
    if (error.status) throw error;
    throw createHttpError(502, 'Could not reach SSLCommerz. Try again later.');
  }
}

export async function createSslCommerzSession(env, paymentData) {
  requireCredentials(env);

  const endpoint = new URL('/gwprocess/v4/api.php', getBaseUrl(env));
  const form = new URLSearchParams({
    store_id: env.sslcommerzStoreId,
    store_passwd: env.sslcommerzStorePassword,
    ...paymentData,
  });

  const data = await sendRequest(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form,
  });

  if (data.status !== 'SUCCESS' || typeof data.GatewayPageURL !== 'string') {
    throw createHttpError(502, 'SSLCommerz did not create a payment session.');
  }

  let gatewayUrl;
  try {
    gatewayUrl = new URL(data.GatewayPageURL);
  } catch {
    throw createHttpError(502, 'SSLCommerz returned an invalid payment URL.');
  }

  const expectedHost = env.sslcommerzIsLive ? 'securepay.sslcommerz.com' : 'sandbox.sslcommerz.com';
  if (gatewayUrl.protocol !== 'https:' || gatewayUrl.hostname !== expectedHost) {
    throw createHttpError(502, 'SSLCommerz returned an unexpected payment URL.');
  }

  return {
    gatewayPageURL: gatewayUrl.toString(),
    sessionKey: typeof data.sessionkey === 'string' ? data.sessionkey : null,
  };
}

export async function validateSslCommerzPayment(env, validationId) {
  requireCredentials(env);

  const endpoint = new URL('/validator/api/validationserverAPI.php', getBaseUrl(env));
  endpoint.search = new URLSearchParams({
    val_id: validationId,
    store_id: env.sslcommerzStoreId,
    store_passwd: env.sslcommerzStorePassword,
    v: '1',
    format: 'json',
  });

  return sendRequest(endpoint, { method: 'GET' });
}

export async function querySslCommerzTransaction(env, transactionId) {
  requireCredentials(env);

  const endpoint = new URL('/validator/api/merchantTransIDvalidationAPI.php', getBaseUrl(env));
  endpoint.search = new URLSearchParams({
    tran_id: transactionId,
    store_id: env.sslcommerzStoreId,
    store_passwd: env.sslcommerzStorePassword,
    v: '1',
    format: 'json',
  });

  return sendRequest(endpoint, { method: 'GET' });
}
