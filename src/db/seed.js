const { store, engine } = require('./store');

async function main() {
  if (typeof store.resetAndSeed === 'function') {
    await store.resetAndSeed();
    console.log(`Seeded Copper E-Commerce store (${engine}) successfully.`);
  } else {
    await store.init();
    console.log(`Initialized Copper E-Commerce store (${engine}) successfully.`);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('Failed to seed database:', err);
  process.exit(1);
});
