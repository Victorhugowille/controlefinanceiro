import { createRemoteJWKSet, decodeProtectedHeader, jwtVerify } from 'jose';

const jwksCache = new Map();

function getJwksForIssuer(supabaseUrl) {
  const jwksUrl = `${supabaseUrl.replace(/\/$/, '')}/auth/v1/.well-known/jwks.json`;
  if (!jwksCache.has(jwksUrl)) {
    jwksCache.set(jwksUrl, createRemoteJWKSet(new URL(jwksUrl)));
  }
  return jwksCache.get(jwksUrl);
}

export async function verifyAuthorizedUserJwt(request, env, options = {}) {
  const authHeader = request.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Token de autenticação ausente.' };
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return { ok: false, status: 401, error: 'Token de autenticação vazio.' };
  }

  if (!env.SUPABASE_URL || !env.ALLOWED_USER_ID) {
    return { ok: false, status: 500, error: 'Configuração de autenticação incompleta no servidor.' };
  }

  const expectedIssuer = `${env.SUPABASE_URL.replace(/\/$/, '')}/auth/v1`;

  let payload;
  try {
    const header = decodeProtectedHeader(token);
    if (header.alg === 'HS256' && env.SUPABASE_JWT_SECRET) {
      const secretKey = new TextEncoder().encode(env.SUPABASE_JWT_SECRET);
      const verified = await jwtVerify(token, secretKey, {
        issuer: expectedIssuer,
        audience: 'authenticated',
      });
      payload = verified.payload;
    } else {
      const keySet = options.jwks || getJwksForIssuer(env.SUPABASE_URL);
      const verified = await jwtVerify(token, keySet, {
        issuer: expectedIssuer,
        audience: 'authenticated',
      });
      payload = verified.payload;
    }
  } catch {
    return { ok: false, status: 401, error: 'Sessão inválida ou expirada.' };
  }

  if (payload.aal !== 'aal2') {
    return { ok: false, status: 403, error: 'Verificação em duas etapas (MFA/AAL2) obrigatória.' };
  }

  if (payload.sub !== env.ALLOWED_USER_ID) {
    return { ok: false, status: 403, error: 'Usuário não autorizado para este painel.' };
  }

  return { ok: true, userId: payload.sub, token };
}
