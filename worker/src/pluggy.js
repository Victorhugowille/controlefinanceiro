const PLUGGY_BASE_URL = 'https://api.pluggy.ai';
const REQUEST_TIMEOUT_MS = 8000;

export async function authenticatePluggy(env, fetchFn = fetch) {
  if (!env.PLUGGY_CLIENT_ID || !env.PLUGGY_CLIENT_SECRET || !env.PLUGGY_ITEM_ID) {
    throw Object.assign(new Error('Credenciais do Meu Pluggy não configuradas.'), {
      code: 'PLUGGY_NOT_CONFIGURED',
      status: 503,
    });
  }

  const res = await fetchFn(`${PLUGGY_BASE_URL}/auth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clientId: env.PLUGGY_CLIENT_ID,
      clientSecret: env.PLUGGY_CLIENT_SECRET,
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!res.ok) {
    throw Object.assign(new Error('Falha ao autenticar no serviço Meu Pluggy.'), {
      code: 'PLUGGY_AUTH_FAILED',
      status: 502,
    });
  }

  const data = await res.json();
  if (!data?.apiKey) {
    throw Object.assign(new Error('Resposta inválida na autenticação do Meu Pluggy.'), {
      code: 'PLUGGY_AUTH_INVALID',
      status: 502,
    });
  }
  return data.apiKey;
}

export async function fetchPluggyItem(apiKey, itemId, fetchFn = fetch) {
  const res = await fetchFn(`${PLUGGY_BASE_URL}/items/${encodeURIComponent(itemId)}`, {
    headers: { 'X-API-KEY': apiKey },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!res.ok) {
    throw Object.assign(new Error('Não foi possível consultar o status do item no Meu Pluggy.'), {
      code: 'PLUGGY_ITEM_ERROR',
      status: res.status === 429 ? 429 : 502,
    });
  }

  const item = await res.json();
  return {
    id: item.id,
    status: item.status,
    executionStatus: item.executionStatus,
    consentExpiresAt: item.consentExpiresAt || null,
    errorCode: item.error?.code || null,
  };
}

export async function fetchPluggyAccounts(apiKey, itemId, fetchFn = fetch) {
  const res = await fetchFn(
    `${PLUGGY_BASE_URL}/accounts?itemId=${encodeURIComponent(itemId)}`,
    {
      headers: { 'X-API-KEY': apiKey },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    }
  );

  if (!res.ok) {
    throw Object.assign(new Error('Erro ao listar contas no Meu Pluggy.'), {
      code: 'PLUGGY_ACCOUNTS_ERROR',
      status: res.status === 429 ? 429 : 502,
    });
  }

  const data = await res.json();
  return Array.isArray(data?.results) ? data.results : [];
}

/**
 * Busca transações via endpoint atual GET /v2/transactions com paginação por cursor (`next`).
 * Limita páginas por invocação para respeitar o teto de 50 subrequests do Cloudflare Workers Free.
 */
export async function fetchPluggyTransactionsCursor(
  apiKey,
  accountId,
  options = {},
  fetchFn = fetch
) {
  const maxPages = options.maxPages ?? 10;
  const results = [];
  let nextQuery = `?accountId=${encodeURIComponent(accountId)}`;
  if (options.from) {
    nextQuery += `&from=${encodeURIComponent(options.from)}`;
  }

  let pagesFetched = 0;
  let truncated = false;

  while (nextQuery) {
    if (pagesFetched >= maxPages) {
      truncated = true;
      break;
    }

    const url = nextQuery.startsWith('http')
      ? nextQuery
      : `${PLUGGY_BASE_URL}/v2/transactions${nextQuery.startsWith('?') ? nextQuery : `?${nextQuery}`}`;

    const res = await fetchFn(url, {
      headers: { 'X-API-KEY': apiKey },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (res.status === 429) {
      throw Object.assign(new Error('Limite de requisições do Meu Pluggy atingido.'), {
        code: 'PLUGGY_RATE_LIMIT',
        status: 429,
      });
    }

    if (!res.ok) {
      throw Object.assign(new Error('Erro ao buscar movimentações no Meu Pluggy.'), {
        code: 'PLUGGY_TX_ERROR',
        status: 502,
      });
    }

    const page = await res.json();
    if (Array.isArray(page?.results)) {
      results.push(...page.results);
    }

    nextQuery = page?.next || null;
    pagesFetched += 1;
  }

  return { results, truncated, pagesFetched };
}
