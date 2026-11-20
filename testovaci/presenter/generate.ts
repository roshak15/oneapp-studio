import fs from 'fs';
import { buildRevealHtml } from './src/export/revealHtml.js';

const deck = JSON.parse(fs.readFileSync('deck.json', 'utf8'));

const html = buildRevealHtml(deck, {
  subjectTheme: 'os',
  colorScheme: 'light'
});

fs.writeFileSync('../filesystem.html', html);
console.log('Vygenerováno.');
