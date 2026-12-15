import { buildProductionApplication } from './container.js';
import { loadAppConfig } from './infrastructure/config.js';

async function bootstrap(): Promise<void> {
  const config = loadAppConfig();
  const { app, close } = await buildProductionApplication(config);

  const shutdown = async (signal: string) => {
    console.log(`[kok-backend] Received ${signal}, shutting down...`);
    try {
      await close();
      process.exit(0);
    } catch (err) {
      console.error('[kok-backend] Shutdown error:', err);
      process.exit(1);
    }
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.server.listen({ host: config.host, port: config.port });
  console.log(`[kok-backend] Listening on http://${config.host}:${config.port}`);
}

bootstrap().catch((err) => {
  console.error('[kok-backend] Fatal startup error:', err);
  process.exit(1);
});
