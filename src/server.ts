import 'dotenv/config';
import { pool } from './db/pool';
import { createApp } from './app';

const PORT = process.env.PORT ?? 3000;
const app = createApp(pool);

app.listen(PORT, () => {
  console.log(`VEH planning service listening on port ${PORT}`);
});
