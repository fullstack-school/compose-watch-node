import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { message } from './message.js';

const prompt = new URL('./prompts/system.md', import.meta.url);

createServer((req, res) => {
  if (req.url === '/prompt') return res.end(existsSync(prompt) ? readFileSync(prompt) : 'missing');
  res.end(message);
}).listen(3000, () => console.log(`listening ${Date.now()}`));
