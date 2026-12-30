// Servidor de desenvolvimento sem nuvem: ignora as chaves do Supabase do .env.local,
// então o app abre direto, sem login, com dados só neste navegador.
process.env.VITE_LOCAL_ONLY = '1';
const { createServer } = await import('vite');
const server = await createServer({ server: { port: 5184, strictPort: true } });
await server.listen();
server.printUrls();
