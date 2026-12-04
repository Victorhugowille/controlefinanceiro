export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/health') {
      return Response.json({ ok: true, service: 'meu-controle-financeiro-worker' });
    }
    return Response.json({ error: 'Rota não encontrada.' }, { status: 404 });
  },
};
