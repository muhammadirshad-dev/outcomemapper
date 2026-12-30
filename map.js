// OutcomeMapper: match questions or lesson activities to learning outcomes by the words they share.
(function (root) {
  'use strict';

  // Marks at the end of a line: (5), [2+3], 5 marks.
  const MARKS = /\s*(?:[([]\s*(\d+(?:\.\d+)?(?:\s*\+\s*\d+(?:\.\d+)?)*)\s*(?:marks?|m)?\s*[)\]]|\b(\d+(?:\.\d+)?)\s*marks?)\s*\.?\s*$/i;
  const NUMBERED = /^\s*(?:q(?:uestion)?\s*\.?\s*)?(\d{1,3}[a-z]?)\s*[.):](?!\d)\s*(.*)$/i;

  // Numbered items may wrap over several lines. Without numbers, each line is one item.
  function parseItems(text) {
    const lines = text.split(/\r?\n/).filter((line) => line.trim());
    const isNumbered = lines.some((line) => NUMBERED.test(line));
    const items = [];
    for (const line of lines) {
      const match = line.match(NUMBERED);
      if (match) items.push({ id: match[1], text: '', marks: null });
      else if (!isNumbered) items.push({ id: String(items.length + 1), text: '', marks: null });
      const item = items[items.length - 1];
      if (!item) continue; // title or instructions before the first number
      let part = match ? match[2] : line;
      const marks = part.match(MARKS);
      if (marks) {
        item.marks = (marks[1] || marks[2]).split('+').reduce((sum, n) => sum + Number(n), item.marks || 0);
        part = part.slice(0, marks.index);
      }
      item.text = `${item.text} ${part.trim()}`.trim();
    }
    return items;
  }

  // One outcome per line: "CO1: Explain how cells divide | mitosis, meiosis". Keywords are optional.
  function parseOutcomes(text) {
    return text
      .split(/\r?\n/)
      .filter((line) => line.trim())
      .map((line, i) => {
        const [main, keywords = ''] = line.split('|');
        const match = main.match(/^\s*([\p{L}]{0,6}\s?\d{1,3}(?:\.\d+)?)\s*[:.)-]\s*(.*)$/u);
        return {
          id: match ? match[1].trim() : `LO${i + 1}`,
          text: (match ? match[2] : main).trim(),
          keywords: keywords.split(',').map((k) => k.trim()).filter(Boolean),
        };
      });
  }

  // Command verbs and filler words say nothing about the subject, so they are ignored.
  const IGNORE = new Set(
    ('a an the and or of to in on for with is are be by as at from that this these those it its their how what why which when ' +
      'who where using use can will should able student students learner define list name state explain describe discuss ' +
      'apply calculate solve analyse analyze compare contrast evaluate justify assess create design develop identify ' +
      'demonstrate understand give write show following between each one two three').split(' '),
  );

  // A very light stemmer, so "cells" matches "cell" and "dividing" matches "divide".
  const stem = (word) =>
    word
      .replace(/ies$/, 'y')
      .replace(/(ss)es$/, '$1')
      .replace(/([^s])s$/, '$1')
      .replace(/(.{4,})(?:ing|ed)$/, '$1')
      .replace(/(.{3,})e$/, '$1');

  const subjectWords = (text) =>
    (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((w) => w.length > 1 && !IGNORE.has(w));
  const words = (text) => subjectWords(text).map(stem);

  // TF-IDF vectors: words that appear in fewer lines count for more. Keywords count twice.
  function score(items, outcomes) {
    const outcomeWords = outcomes.map((o) => words(`${o.text} ${o.keywords.join(' ')} ${o.keywords.join(' ')}`));
    const itemWords = items.map((item) => words(item.text));
    const documents = [...outcomeWords, ...itemWords];
    const seen = new Map();
    for (const list of documents) for (const w of new Set(list)) seen.set(w, (seen.get(w) || 0) + 1);

    const vector = (list) => {
      const v = new Map();
      for (const w of list) v.set(w, (v.get(w) || 0) + Math.log(1 + documents.length / seen.get(w)));
      return v;
    };
    const length = (v) => Math.sqrt([...v.values()].reduce((sum, x) => sum + x * x, 0));
    const vectors = outcomeWords.map(vector);

    return itemWords.map((list, n) => {
      const item = vector(list);
      // Roots such as "mitosi" are only for comparing; show the words as the item wrote them.
      const written = new Map(subjectWords(items[n].text).map((w) => [stem(w), w]));
      return vectors.map((outcome) => {
        const shared = [...item.keys()].filter((w) => outcome.has(w));
        const dot = shared.reduce((sum, w) => sum + item.get(w) * outcome.get(w), 0);
        return { score: dot / (length(item) * length(outcome) || 1), shared: shared.map((w) => written.get(w)) };
      });
    });
  }

  // For each item: the best outcome, plus any that score nearly as well.
  function suggest(items, outcomes, threshold = 0.1) {
    return score(items, outcomes).map((row) => {
      const best = Math.max(0, ...row.map((r) => r.score));
      return row.flatMap((r, i) => (best >= threshold && r.score >= best * 0.8 ? [i] : []));
    });
  }

  // links[i] is the list of outcome positions for item i.
  function report(items, outcomes, links) {
    const totalMarks = items.reduce((sum, item) => sum + (item.marks || 0), 0);
    // Shares use marks when there are any. An item's marks are split between its outcomes.
    const weight = (item) => (totalMarks ? item.marks || 0 : 1);
    const whole = items.reduce((sum, item) => sum + weight(item), 0);

    const coverage = outcomes.map((outcome, o) => {
      let amount = 0;
      const ids = [];
      items.forEach((item, i) => {
        if (!links[i].includes(o)) return;
        ids.push(item.id);
        amount += weight(item) / links[i].length;
      });
      return { id: outcome.id, items: ids, percent: whole ? Math.round((amount / whole) * 100) : 0 };
    });

    const findings = [];
    for (const c of coverage) {
      if (!c.items.length) findings.push(`${c.id} is not covered by any item.`);
      else if (c.items.length === 1) findings.push(`${c.id} depends on a single item (${c.items[0]}).`);
      if (outcomes.length > 2 && c.percent > 50) findings.push(`${c.id} takes ${c.percent}% of the total.`);
    }
    const orphans = items.filter((_, i) => !links[i].length).map((item) => item.id);
    if (orphans.length) findings.push(`Not linked to any outcome: item ${orphans.join(', ')}.`);

    return { coverage, findings, byMarks: totalMarks > 0 };
  }

  // Item-by-outcome matrix. Cells that could run as spreadsheet formulas are quoted as text.
  function toCsv(items, outcomes, links) {
    const cell = (value) => {
      const text = String(value ?? '');
      return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
    };
    const table = [['Item', 'Text', 'Marks', ...outcomes.map((o) => o.id)]];
    items.forEach((item, i) => {
      table.push([item.id, item.text, item.marks, ...outcomes.map((_, o) => (links[i].includes(o) ? 1 : ''))]);
    });
    return table.map((line) => line.map(cell).join(',')).join('\r\n');
  }

  const api = { parseItems, parseOutcomes, score, suggest, report, toCsv };
  if (typeof module !== 'undefined') module.exports = api;
  else root.OutcomeMapper = api;
})(this);
