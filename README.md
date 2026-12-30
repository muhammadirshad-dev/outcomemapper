# OutcomeMapper

**Find the learning outcomes your assessment misses.**

OutcomeMapper helps teachers, course coordinators and quality assurance reviewers map questions or lesson activities to learning outcomes and build an alignment matrix.

## Features

- Suggests links based on shared subject words and shows which words matched
- A reviewer can tick or untick any link
- Flags outcomes with no item or only one, outcomes taking over half the total, and unlinked items
- Exports the item-by-outcome matrix as CSV, or prints the report
- Optional second opinion from an embedding model on your own computer

## Offline and private

The matching runs in your browser with no AI model and no internet. Nothing is uploaded or saved. The page's Content Security Policy allows it to contact only `127.0.0.1:11434` (Ollama on your computer).

## Use it

Open `index.html`, paste your outcomes and items, and press **Map outcomes**.

```
CO1: Explain cell division | mitosis, meiosis
1. Compare mitosis with meiosis. [6]
```

## Optional local AI model

1. Install [Ollama](https://ollama.com) and run `ollama pull embeddinggemma` (needs internet once).
2. To keep everything on your computer, set the environment variable `OLLAMA_NO_CLOUD=1` and restart Ollama.
3. Serve this folder, then open <http://127.0.0.1:8000>:

```
python -m http.server 8000 --bind 127.0.0.1
```

4. In the report, open the local AI section and press **Find my models**.

If you open the page another way, you may need to set `OLLAMA_ORIGINS`; see the [Ollama FAQ](https://docs.ollama.com/faq).

## How matching works

Command verbs and common words are ignored. The remaining words are lightly stemmed and compared using TF-IDF cosine similarity. An item is linked to its best outcome and any scoring at least 80% as much.

## Limits

- Shared words do not prove alignment, and different words for the same idea are missed. Add keywords and check every link.
- The accuracy of the matching and of any model has not been measured.
- English only.
- It does not judge the thinking level an item demands.
- Changed ticks are not saved. Export the matrix when you finish.

## Run the tests

Needs [Node.js](https://nodejs.org) 20 or newer.

```
node --test
```

## Ideas for contributions

- Read Word and spreadsheet files
- Save and reload a mapping
- Outcome-to-programme-outcome mapping

## License

[MIT](LICENSE)
