if (!process.env.FASTSPRING_API_USERNAME) {
  throw new Error('FASTSPRING_API_USERNAME environment variable is required');
}

if (!process.env.FASTSPRING_API_PASSWORD) {
  throw new Error('FASTSPRING_API_PASSWORD environment variable is required');
}

export const FASTSPRING_CONFIG = {
  apiUsername: process.env.FASTSPRING_API_USERNAME,
  apiPassword: process.env.FASTSPRING_API_PASSWORD,
  webhookSecret: process.env.FASTSPRING_WEBHOOK_SECRET || '',
  apiBaseUrl: 'https://api.fastspring.com',
} as const;

if (!FASTSPRING_CONFIG.webhookSecret) {
  console.warn('[FastSpring] FASTSPRING_WEBHOOK_SECRET not configured');
}

function getAuthHeader(): string {
  const credentials = `${FASTSPRING_CONFIG.apiUsername}:${FASTSPRING_CONFIG.apiPassword}`;
  return `Basic ${Buffer.from(credentials).toString('base64')}`;
}

export async function fastspringFetch<T = unknown>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${FASTSPRING_CONFIG.apiBaseUrl}${endpoint}`;

  const headers = {
    'Authorization': getAuthHeader(),
    'Content-Type': 'application/json',
    ...options.headers,
  };

  try {
    const response = await fetch(url, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[FastSpring API Error]', {
        status: response.status,
        statusText: response.statusText,
        body: errorText,
      });
      throw new Error(
        `FastSpring API error: ${response.status} ${response.statusText}`
      );
    }

    return (await response.json()) as T;
  } catch (error) {
    console.error('[FastSpring Fetch Error]', error);
    throw error;
  }
}

export interface FastSpringAccount {
  id: string;
  contact: {
    email: string;
    first?: string;
    last?: string;
  };
}

export interface FastSpringSession {
  id: string;
  url: string;
}

export async function createOrGetAccount(
  email: string,
  firstName?: string,
  lastName?: string
): Promise<FastSpringAccount> {
  try {
    const account = await fastspringFetch<FastSpringAccount>('/accounts', {
      method: 'POST',
      body: JSON.stringify({
        contact: {
          email,
          first: firstName,
          last: lastName,
        },
      }),
    });

    console.log('[FastSpring] Account created/retrieved:', account.id);
    return account;
  } catch (error) {
    console.error('[FastSpring] Error creating account:', error);
    throw error;
  }
}

export interface CreateSessionParams {
  accountId: string;
  productPath: string;
  quantity?: number;
}

export async function createSession(
  params: CreateSessionParams
): Promise<FastSpringSession> {
  const { accountId, productPath, quantity = 1 } = params;

  try {
    const session = await fastspringFetch<FastSpringSession>('/sessions', {
      method: 'POST',
      body: JSON.stringify({
        account: accountId,
        items: [
          {
            product: productPath,
            quantity,
          },
        ],
      }),
    });

    console.log('[FastSpring] Session created:', session.id);
    return session;
  } catch (error) {
    console.error('[FastSpring] Error creating session:', error);
    throw error;
  }
}
