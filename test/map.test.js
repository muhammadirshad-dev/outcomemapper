'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { parseItems, parseOutcomes, score, suggest, report, toCsv } = require('../map.js');
const { listModels, closest } = require('../ai.js');

const outcomes = parseOutcomes('CO1: Explain cell division | mitosis, meiosis\nCO2: Describe how enzymes work\nUnderstand photosynthesis');

test('reads outcomes with and without codes', () => {
  assert.deepStrictEqual(outcomes.map((o) => o.id), ['CO1', 'CO2', 'LO3']);
  assert.deepStrictEqual(outcomes[0].keywords, ['mitosis', 'meiosis']);
});

test('reads numbered, wrapped and plain items with marks', () => {
  const numbered = parseItems('Exam paper\n1. Define an enzyme\nand give an example. [2+1]\n2) Add 2.5 to it (4 marks)');
  assert.deepStrictEqual(numbered.map((i) => [i.id, i.marks]), [['1', 3], ['2', 4]]);
  assert.strictEqual(numbered[0].text, 'Define an enzyme and give an example.');
  assert.strictEqual(parseItems('Group work\nQuiz').length, 2);
});

test('links items by subject words, not by command verbs', () => {
  const items = parseItems('1. Compare mitosis and meiosis.\n2. Name one enzyme.\n3. Explain the water cycle.\n4. Draw cells dividing.');
  assert.deepStrictEqual(suggest(items, outcomes), [[0], [1], [], [0]]);
});

test('explains a link with the words as written', () => {
  const [row] = score(parseItems('1. Compare mitosis and meiosis.'), outcomes);
  assert.deepStrictEqual(row[0].shared, ['mitosis', 'meiosis']);
});

test('reports gaps and splits marks between outcomes', () => {
  const items = parseItems('1. A [6]\n2. B [4]\n3. C [2]');
  const { coverage, findings } = report(items, outcomes, [[0, 1], [0], []]);
  assert.deepStrictEqual(coverage.map((c) => c.percent), [58, 25, 0]);
  const all = findings.join('\n');
  for (const expected of [/LO3 is not covered/, /CO2 depends on a single item/, /CO1 takes 58%/, /item 3/]) assert.match(all, expected);
});

test('writes a matrix and blocks spreadsheet formulas', () => {
  const csv = toCsv([{ id: '1', text: '=1+1', marks: 2 }], outcomes, [[1]]);
  assert.strictEqual(csv.split('\r\n')[1], '"1","\'=1+1","2","","1",""');
});

test('uses only local models and finds the closest outcome', async () => {
  const tags = async () => ({ ok: true, json: async () => ({ models: [{ name: 'embed' }, { name: 'x:cloud' }] }) });
  assert.deepStrictEqual(await listModels(tags), ['embed']);

  const embed = (embeddings) => async (url) => {
    assert.strictEqual(url, 'http://127.0.0.1:11434/api/embed');
    return { ok: true, json: async () => ({ embeddings }) };
  };
  const [answer] = await closest('embed', ['item'], ['a', 'b'], embed([[1, 0], [0, 1], [0.1, 0.9]]));
  assert.strictEqual(answer.outcome, 1);
  await assert.rejects(closest('embed', ['item'], ['a'], embed([])), /embeddings/);
});
