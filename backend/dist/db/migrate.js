import { createDatabase } from './database.js';
async function main() {
    const db = await createDatabase();
    console.log(`Database migrations applied successfully (${db.dialect}).`);
    await db.close();
}
main().catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
});
//# sourceMappingURL=migrate.js.map