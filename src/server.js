const env = require('./config/env');
const app = require('./app');
const { store, engine } = require('./db/store');

async function start() {
  await store.init();
  app.listen(env.port, () => {
    console.log(
      `Copper E-Commerce API listening on http://localhost:${env.port} (${engine})`
    );
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
