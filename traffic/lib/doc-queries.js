/**
 * Extracts every Sessions-search query example from docs/session-replay/*.md
 * (and the demo README) so tests can prove each one is backed by traffic.
 *
 * A "query" is an inline code span or a line of a ```text block that uses
 * search syntax: span(...)/no_span(...)/log(...), or key<op>value.
 */
const fs = require('fs');
const path = require('path');

const DOCS_DIR = path.resolve(__dirname, '../../docs/session-replay');

const QUERY_RE = /(\b(no_)?(span|log)\()|(^|\s)[A-Za-z_][\w.-]*(=|!=|>=|<=|>|<)[^\s=]/;
// Code spans that contain "=" but are config, CLI or URLs, not searches.
const NOT_A_QUERY_RE =
  /^(\?|https?:|GET |POST |npm |npx |node |cd |export |claude |REACT_APP_|SIMULATE_ROUTES|--|toolsets=|writes=|get-keys |search=|key=value|key!=value|privacySetting|productType|\$\{)/;

// Grammar placeholders such as span(A) THEN span(B), key="<name>", url.full=...
const PLACEHOLDER_RE = /\.\.\.|…|<[a-z-]+>|\((A|B)\)|^(no_)?(span|log)\(\)$/;

function normalize(q) {
  return q.replace(/\s+/g, ' ').trim();
}

function extractFromMarkdown(md) {
  const out = [];
  const lines = md.split('\n');
  let inText = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inText = !inText && /^\s*```text\s*$/.test(line);
      continue;
    }
    if (inText) {
      if (line.trim()) out.push(line.trim());
      continue;
    }
    for (const m of line.matchAll(/`([^`]+)`/g)) out.push(m[1]);
  }
  return out
    .map(normalize)
    .filter((q) => QUERY_RE.test(q) && !NOT_A_QUERY_RE.test(q) && !PLACEHOLDER_RE.test(q));
}

function docQueries() {
  const files = fs.readdirSync(DOCS_DIR).filter((f) => f.endsWith('.md'));
  const byQuery = new Map();
  for (const f of files) {
    for (const q of extractFromMarkdown(fs.readFileSync(path.join(DOCS_DIR, f), 'utf8'))) {
      if (!byQuery.has(q)) byQuery.set(q, new Set());
      byQuery.get(q).add(f);
    }
  }
  return byQuery;
}

module.exports = { docQueries, normalize, extractFromMarkdown };
