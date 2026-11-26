import { createApp } from './app.js';

const PORT = Number(process.env.PORT) || 3000;
const app = createApp();

app.listen(PORT, () => {
  console.log(`DTTL Oraliq Nazorat server running at http://localhost:${PORT}`);
});

