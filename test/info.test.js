const test = require('node:test');
const assert = require('node:assert');
const info = require('../info.js');

const dat = (field, v) => `clrmamepro (\n\tname "x"\n)\n\ngame (\n\tcomment "Star Pilot 2 (USA)"\n\t${field} ${v}\n\trom ( crc 05FBB855 )\n)\n`;
test('joins the files and finds a game by its title', () => {
  const index = {};
  info.parse(dat('genre', '"Shooter"'), 'genre', 'genre', index);
  info.parse(dat('users', '2'), 'users', 'players', index);
  info.parse('game (\n\tcomment "Star Pilot 2 (Europe)"\n\treleaseyear "1993"\n)', 'releaseyear', 'year', index);
  assert.deepEqual(info.finder(index)('Star Pilot II'), { name: 'Star Pilot 2', genre: 'Shooter', players: '2', year: '1993' });
  assert.equal(info.finder(index)('Another Thing'), null);
});
test('only uses an article with the same name', async () => {
  const get = (title) => async () => ({ ok: true, json: async () => ({ query: { pages: { 1: { index: 1, title, extract: 'Es un videojuego.', fullurl: 'https://es.wikipedia.org/x' } } } }) });
  assert.equal((await info.describe(get('Star Pilot 2'), 'Star Pilot 2', 'es')).text, 'Es un videojuego.');
  assert.equal(await info.describe(get('Star Pilot (serie)'), 'Star Pilot 2', 'es'), null);
});
