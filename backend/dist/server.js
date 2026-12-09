import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { createDatabase } from './db/database.js';
import { seedDemoData } from './db/seed.js';
async function startServer() {
    const db = await createDatabase();
    await seedDemoData(db);
    const { app, queueHub } = createApp(db);
    const server = http.createServer(app);
    queueHub.attach(server);
    server.listen(env.port, () => {
        console.log(`[Temple Spot Booking API] Listening on http://localhost:${env.port} (DB: ${db.dialect}, WS: /ws)`);
    });
    const shutdown = async () => {
        console.log('Shutting down server...');
        queueHub.close();
        server.close();
        await db.close();
        process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
}
startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
});
//# sourceMappingURL=server.js.map