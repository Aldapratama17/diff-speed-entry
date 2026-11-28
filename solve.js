// Forward Myers search, with exactly the makefun-diff/1 deletion tie-break.
// Positions count consumed lines; -1 denotes an unreachable frontier entry.
const traceBlocks = [];

function search(a, b, aRuns, bRuns) {
  const n = a.length - 1;
  const m = b.length - 1;
  if (n === 0) return m ? [[2, m]] : [];
  if (m === 0) return [[1, n]];

  const limit = n + m;
  let previous = new Int32Array(limit + 3);
  let current = new Int32Array(limit + 3);
  previous[0] = previous[2] = current[0] = -1;
  const trace = [null];
  let blockIndex = 0;
  let arena = traceBlocks[0] ?? (traceBlocks[0] = new Uint8Array(1 << 18));
  let offset = 0;
  let distance = 0;
  let endIndex = 0;
  outer: for (let d = 1; d <= limit; d++) {
    const interior = d < n && d < m;
    current[d + 2] = -1;
    if (offset + d + 1 > arena.length) {
      blockIndex++;
      arena = traceBlocks[blockIndex] ?? (traceBlocks[blockIndex] = new Uint8Array(Math.max(arena.length * 2, d + 1)));
      offset = 0;
    }
    const decisions = arena.subarray(offset, offset + d + 1);
    trace.push(decisions);
    offset += d + 1;
    for (let j = 0; j <= d; j++) {
      const k = 2 * j - d;
      const left = previous[j];
      const right = previous[j + 1];
      const del = interior ? (j && left < n ? left + 1 : -1)
        : (left >= 0 && left < n ? left + 1 : -1);
      const ins = interior ? (j < d && right - k - 1 < m ? right : -1)
        : (right >= 0 && right - k - 1 < m ? right : -1);
      const deletion = del >= ins;
      let x = deletion ? del : ins;
      decisions[j] = deletion ? 1 : 2;
      if (x < 0) {
        current[j + 1] = -1;
        continue;
      }
      let y = x - k;
      while (a[x] === b[y]) {
        const aEnd = aRuns[x];
        const bEnd = bRuns[y];
        const length = Math.min(aEnd - x, bEnd - y);
        x += length;
        y += length;
      }
      current[j + 1] = x;
      if (x === n && y === m) {
        distance = d;
        endIndex = j;
        break outer;
      }
    }
    const swap = previous;
    previous = current;
    current = swap;
  }

  return replay(a, b, trace, distance, endIndex);
}

// Follow the recorded decisions, then replay their snakes. Frontier x
// coordinates are unnecessary in the trace once the exact choice is known.
function replay(a, b, trace, distance, endIndex) {
  const edits = new Uint8Array(distance);
  let j = endIndex;
  for (let d = distance; d > 0; d--) {
    const kind = trace[d][j];
    edits[d - 1] = kind;
    if (kind === 1) j--;
  }
  const runs = [];
  function append(kind, count) {
    if (!count) return;
    const last = runs[runs.length - 1];
    if (last && last[0] === kind) last[1] += count;
    else runs.push([kind, count]);
  }
  let x = 0;
  let y = 0;
  for (const kind of edits) {
    append(kind, 1);
    if (kind === 1) x++;
    else y++;
    const start = x;
    while (a[x] === b[y]) { x++; y++; }
    append(0, x - start);
  }
  return runs;
}

function lines(text) {
  if (text.length === 0) return [];
  const result = text.split('\n');
  const last = result.length - 1;
  // Terminated lines use their split string directly. A synthetic LF marks
  // the final unterminated line, keeping its key distinct without copying all
  // the other lines into concatenated strings.
  if (result[last] === '') result.pop();
  else result[last] += '\n';
  return result;
}

function lineCount(text) {
  if (!text.length) return 0;
  let count = text.charCodeAt(text.length - 1) === 10 ? 0 : 1;
  let at = -1;
  while ((at = text.indexOf('\n', at + 1)) !== -1) count++;
  return count;
}

function header(n, m, h, d, i) {
  return `makefun-diff/1 old=${n} new=${m} hunks=${h} deleted=${d} inserted=${i}\n`;
}

function runEnds(tokens) {
  const result = new Int32Array(tokens.length);
  let end = tokens.length - 1;
  result[end] = end;
  for (let i = end - 1; i >= 0; i--) {
    result[i] = tokens[i] === tokens[i + 1] ? result[i + 1] : i + 1;
  }
  return result;
}

function written(op, line) {
  return line.charCodeAt(line.length - 1) === 10 ? op + line + '%\n' : op + line + '\n';
}

export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const oldText = input.old;
  const newText = input.new;
  if (oldText === newText) {
    const n = lineCount(oldText);
    return header(n, n, 0, 0, 0);
  }
  const a = lines(oldText);
  const b = lines(newText);
  const n = a.length;
  const m = b.length;
  if (n === 0 || m === 0) {
    const tokens = n === 0 ? b : a;
    const op = n === 0 ? '+' : '-';
    const out = [header(n, m, 1, n, m), `@ 1 ${n} 1 ${m}\n`];
    for (const line of tokens) out.push(written(op, line));
    return out.join('');
  }
  let prefix = 0;
  while (prefix < n && prefix < m && a[prefix] === b[prefix]) prefix++;
  let ae = n;
  let be = m;
  while (ae > prefix && be > prefix && a[ae - 1] === b[be - 1]) { ae--; be--; }

  // The unterminated-line marker is part of its key, so it gets a distinct ID.
  // Only the untrimmed middle needs hashing or search storage.
  const ids = new Map();
  let nextId = 1;
  function encode(tokens, end) {
    // Distinct end sentinels terminate snakes without two bounds checks.
    const result = new Int32Array(end - prefix + 1);
    result[end - prefix] = tokens === a ? 0 : -1;
    if (tokens === b) {
      // New-only keys cannot match any old line; their mutual identities do
      // not matter because the search only compares across the two sides.
      for (let i = prefix; i < end; i++) result[i - prefix] = ids.get(tokens[i]) ?? -1;
      return result;
    }
    for (let i = prefix; i < end; i++) {
      const line = tokens[i];
      let id = ids.get(line);
      if (id === undefined) { id = nextId++; ids.set(line, id); }
      result[i - prefix] = id;
    }
    return result;
  }
  const runs = ae === prefix ? [[2, be - prefix]]
    : be === prefix ? [[1, ae - prefix]]
    : (() => {
      const oldIds = encode(a, ae);
      const newIds = encode(b, be);
      return search(oldIds, newIds, runEnds(oldIds), runEnds(newIds));
    })();
  const changes = [];
  let o = prefix;
  let p = prefix;
  let deleted = 0;
  let inserted = 0;
  let change;
  for (const [kind, count] of runs) {
    if (kind === 0) {
      o += count;
      p += count;
      change = undefined;
    } else {
      if (change === undefined) {
        change = { o, p, d: 0, i: 0 };
        changes.push(change);
      }
      if (kind === 1) { change.d += count; o += count; deleted += count; }
      else { change.i += count; p += count; inserted += count; }
    }
  }

  const out = [''];
  let hunks = 0;
  for (let first = 0; first < changes.length;) {
    let end = first + 1;
    while (end < changes.length && changes[end].o - changes[end - 1].o - changes[end - 1].d <= 6) end++;
    const startChange = changes[first];
    const last = changes[end - 1];
    const os = Math.max(0, startChange.o - 3);
    const ns = startChange.p - (startChange.o - os);
    const after = Math.min(3, n - last.o - last.d);
    const oe = last.o + last.d + after;
    const ne = last.p + last.i + after;
    out.push(`@ ${os + 1} ${oe - os} ${ns + 1} ${ne - ns}\n`);
    let at = os;
    for (let c = first; c < end; c++) {
      const change = changes[c];
      for (; at < change.o; at++) out.push(written('=', a[at]));
      for (let i = change.o; i < change.o + change.d; i++) out.push(written('-', a[i]));
      for (let i = change.p; i < change.p + change.i; i++) out.push(written('+', b[i]));
      at = change.o + change.d;
    }
    for (; at < oe; at++) out.push(written('=', a[at]));
    hunks++;
    first = end;
  }
  out[0] = header(n, m, hunks, deleted, inserted);
  return out.join('');
}
