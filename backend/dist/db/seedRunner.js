import { createDatabase } from './database.js';
import { seedDemoData } from './seed.js';
async function main() {
    const db = await createDatabase();
    await seedDemoData(db);
    console.log('Demo seed completed.');
    await db.close();
}
main().catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
});
//# sourceMappingURL=seedRunner.js.map