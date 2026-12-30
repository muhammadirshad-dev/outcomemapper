'use strict';

const $ = (id) => document.getElementById(id);

let items = [];
let outcomes = [];
let links = [];
let reasons = [];
let opinions = [];
let version = 0; // changes on every new mapping, so late model answers are ignored

const EXAMPLE_OUTCOMES = `CO1: Describe the structure of plant and animal cells | nucleus, membrane, organelle
CO2: Explain cell division | mitosis, meiosis, chromosome
CO3: Explain how enzymes control reactions | substrate, active site
CO4: Investigate factors that affect photosynthesis | light, chlorophyll
CO5: Apply the principles of inheritance | gene, allele, DNA`;
const EXAMPLE_ITEMS = `1. Name two organelles found only in plant cells. [2]
2. Compare mitosis with meiosis. [6]
3. Explain how temperature changes the active site of an enzyme. [5]
4. Design an experiment to test how light intensity affects photosynthesis. [8]
5. Draw and label an animal cell membrane. [4]
6. Discuss the ethics of zoos. [5]`;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text; // never innerHTML: pasted text stays text
  if (className) node.className = className;
  return node;
}

function renderSummary() {
  const result = OutcomeMapper.report(items, outcomes, links);
  const findings = result.findings.length ? result.findings : ['No gaps found by these checks.'];
  $('findings').replaceChildren(...findings.map((f) => element('li', f)));
  $('share').textContent = result.byMarks ? 'Share of marks' : 'Share of items';
  $('coverage').replaceChildren(...result.coverage.map((c, o) => {
    const tr = element('tr');
    const name = element('td', c.id);
    name.title = outcomes[o].text;
    tr.append(name, element('td', c.items.join(', ') || 'none'), element('td', `${c.percent}%`));
    return tr;
  }));
}

function renderLinks() {
  $('links').replaceChildren(...items.map((item, i) => {
    const li = element('li');
    li.append(element('p', `Item ${item.id}: ${item.text}${item.marks === null ? '' : ` [${item.marks}]`}`));
    const boxes = element('fieldset');
    boxes.append(element('legend', 'Outcomes'));
    outcomes.forEach((outcome, o) => {
      const label = element('label');
      label.title = outcome.text;
      const box = element('input');
      box.type = 'checkbox';
      box.checked = links[i].includes(o);
      box.addEventListener('change', () => {
        links[i] = box.checked ? [...links[i], o] : links[i].filter((x) => x !== o);
        renderSummary(); // the checkbox keeps keyboard focus because this list is not rebuilt
      });
      label.append(box, ` ${outcome.id}`);
      boxes.append(label);
    });
    li.append(boxes, element('p', reasons[i], 'why'));
    if (opinions[i]) li.append(element('p', opinions[i], 'opinion'));
    return li;
  }));
}

function run() {
  version += 1;
  items = OutcomeMapper.parseItems($('items').value);
  outcomes = OutcomeMapper.parseOutcomes($('outcomes').value);
  const ready = items.length > 0 && outcomes.length > 0;
  $('report').hidden = !ready;
  $('status').textContent = ready
    ? `Mapped ${items.length} items to ${outcomes.length} outcomes. The report is below.`
    : 'Add at least one outcome and one question or activity.';
  if (!ready) return;

  const threshold = Number($('strictness').value);
  links = OutcomeMapper.suggest(items, outcomes, threshold);
  const scores = OutcomeMapper.score(items, outcomes);
  reasons = links.map((list, i) =>
    list.length
      ? list.map((o) => `${outcomes[o].id}: shares "${scores[i][o].shared.join('", "')}"`).join('; ')
      : 'No clear word match. Tick an outcome if one applies.');
  opinions = [];
  renderSummary();
  renderLinks();
}

$('map').addEventListener('click', run);
$('example').addEventListener('click', () => {
  $('outcomes').value = EXAMPLE_OUTCOMES;
  $('items').value = EXAMPLE_ITEMS;
  run();
});

// Edited text or strictness makes the old report wrong, so hide it until it is mapped again.
for (const id of ['outcomes', 'items', 'strictness']) {
  $(id).addEventListener('input', () => {
    version += 1;
    $('report').hidden = true;
    $('status').textContent = 'Press "Map outcomes" to update. Ticks you changed will be replaced.';
  });
}

$('csv').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob(['\ufeff', OutcomeMapper.toCsv(items, outcomes, links)], { type: 'text/csv' }));
  const link = element('a');
  link.href = url;
  link.download = 'outcome-matrix.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$('print').addEventListener('click', () => window.print());

$('connect').addEventListener('click', async () => {
  $('ai-status').textContent = 'Looking for Ollama…';
  try {
    const models = await LocalAI.listModels();
    $('model').replaceChildren(...models.map((name) => new Option(name, name)));
    $('model').disabled = $('ask').disabled = !models.length;
    $('ai-status').textContent = models.length ? `Found ${models.length} local model(s). Choose an embedding model.` : 'Ollama is running but has no local model.';
  } catch {
    $('ai-status').textContent = 'Could not reach Ollama. Check that it is running and that this page is allowed to connect (see the README).';
  }
});

$('ask').addEventListener('click', async () => {
  const asked = version;
  $('ask').disabled = true;
  $('ai-status').textContent = 'Comparing…';
  try {
    const answers = await LocalAI.closest(
      $('model').value,
      items.map((item) => item.text),
      outcomes.map((o) => `${o.text} ${o.keywords.join(', ')}`),
    );
    if (asked === version) {
      opinions = answers.map((a) => `Local model's closest: ${outcomes[a.outcome].id} (similarity ${a.score.toFixed(2)})`);
      renderLinks();
      $('ai-status').textContent = 'Done. It always names a closest outcome, even when none fits. You decide.';
    }
  } catch {
    $('ai-status').textContent = 'The request failed. Check that the model you chose is an embedding model.';
  }
  $('ask').disabled = false;
});
