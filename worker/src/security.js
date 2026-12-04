const rateLimitBuckets = new Map();

export function parseAllowedOrigins(env) {
  return String(env.ALLOWED_ORIGIN || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}

export function buildCorsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowed = parseAllowedOrigins(env);
  const headers = new Headers({
    Vary: 'Origin',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  });

  if (origin && allowed.includes(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    headers.set('Access-Control-Max-Age', '600');
  }

  return { headers, originAllowed: !origin || allowed.includes(origin) };
}

export function checkRateLimit(key, env, nowMs = Date.now()) {
  const maxRequests = Number(env.RATE_LIMIT_MAX_REQUESTS || 30);
  const windowMs = Number(env.RATE_LIMIT_WINDOW_SECONDS || 60) * 1000;

  const entry = rateLimitBuckets.get(key);
  if (!entry || nowMs - entry.windowStart >= windowMs) {
    rateLimitBuckets.set(key, { windowStart: nowMs, count: 1 });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (entry.count >= maxRequests) {
    const retryAfterSeconds = Math.max(1, Math.ceil((entry.windowStart + windowMs - nowMs) / 1000));
    return { allowed: false, retryAfterSeconds };
  }

  entry.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

export function resetRateLimitsForTest() {
  rateLimitBuckets.clear();
}

export function jsonResponse(body, status = 200, corsHeaders = new Headers()) {
  const headers = new Headers(corsHeaders);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(body), { status, headers });
}
