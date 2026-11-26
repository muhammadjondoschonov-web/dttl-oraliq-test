import { spawn } from 'node:child_process';
import { createApp } from './app.js';

const PORT = 3000;
const app = createApp();

app.listen(PORT, () => {
  console.log(`API server listening on http://localhost:${PORT}`);
  const vite = spawn('npx vite', {
    stdio: 'inherit',
    shell: true,
  });
  vite.on('exit', (code) => process.exit(code ?? 0));
});
