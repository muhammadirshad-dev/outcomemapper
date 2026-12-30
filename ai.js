// Optional second opinion from an embedding model running on this computer through Ollama.
(function (root) {
  'use strict';

  const SERVER = 'http://127.0.0.1:11434';

  // Ollama can also list cloud models, which would send text off this computer. Leave them out.
  const isLocal = (m) => !m.remote_model && !m.remote_host && !/[:-]cloud$/i.test(m.name);

  async function listModels(fetcher = fetch) {
    const response = await fetcher(`${SERVER}/api/tags`);
    if (!response.ok) throw new Error(`Ollama answered with error ${response.status}.`);
    const { models } = await response.json();
    return (models || []).filter((m) => typeof m.name === 'string' && isLocal(m)).map((m) => m.name);
  }

  function cosine(a, b) {
    let dot = 0;
    let aa = 0;
    let bb = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      aa += a[i] * a[i];
      bb += b[i] * b[i];
    }
    return dot / (Math.sqrt(aa * bb) || 1);
  }

  // Returns, for each item text, the outcome text whose meaning is closest.
  async function closest(model, items, outcomes, fetcher = fetch) {
    const response = await fetcher(`${SERVER}/api/embed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, input: [...outcomes, ...items] }),
    });
    if (!response.ok) throw new Error(`Ollama answered with error ${response.status}.`);
    const { embeddings } = await response.json();
    const valid = Array.isArray(embeddings) && embeddings.length === outcomes.length + items.length;
    if (!valid || !embeddings.every(Array.isArray)) throw new Error('The model did not return embeddings.');

    return items.map((_, i) => {
      const scores = outcomes.map((__, o) => cosine(embeddings[outcomes.length + i], embeddings[o]));
      const best = scores.indexOf(Math.max(...scores));
      return { outcome: best, score: scores[best] };
    });
  }

  const api = { listModels, closest };
  if (typeof module !== 'undefined') module.exports = api;
  else root.LocalAI = api;
})(this);
