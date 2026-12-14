// Top-10 word frequency, built for raw CPU speed.
//
// Approach: read the whole input once as a Buffer and scan its bytes by
// hand. While scanning a word we fold its letters into a base-37
// polynomial hash (xor-ing each letter value 1..26), so no string is ever
// built per word and there is no split/regex/Map in the counting path.
// Counts live in a custom open-addressing hash table (linear probing)
// stored in one Int32Array with stride 4 per slot:
//   [hash, offset into buffer, length, count]   (count 0 means empty)
// A side list remembers which slots are occupied so the distinct words
// can be walked afterwards without scanning the whole table.
//
// Word identity: a slot matches only when hash and length agree and,
// for words up to 32 letters, every byte matches the stored occurrence.
// That exact check keeps short words correct even when some other hash
// would collide. For words longer than 32 letters we deliberately accept
// hash+length as identity: comparing thousands of shared-prefix bytes on
// every occurrence would dominate the runtime, and a base-37 hash plus
// equal length is a practically safe fingerprint at that size. This is
// the one probabilistic trade-off in the program.
//
// Selection: find the 10th-largest count (the threshold), sort only the
// few words above it, and pick the lexicographically smallest words
// sitting exactly on the threshold with a bounded insertion list that
// compares bytes straight out of the buffer. Strings are materialised
// only for the (at most) ten winners.

const fs = require('fs');

function solve(buf) {
  const n = buf.length;

  // Capacity: a power of two near n/3, clamped. Distinct words cannot
  // outnumber roughly n/2, and the table grows before it gets half full.
  let cap = 8192;
  while (cap < 262144 && cap * 3 < n) cap <<= 1;
  let mask = cap - 1;
  let table = new Int32Array(cap * 4);
  let slots = new Int32Array(8192); // occupied-slot list, doubles as needed
  let distinct = 0;
  let half = cap >> 1; // grow before distinct reaches this

  // Double the table and rehash from the stored hashes; the words
  // themselves are never rescanned.
  function grow() {
    const old = table;
    const newCap = cap << 1;
    const newMask = newCap - 1;
    const next = new Int32Array(newCap * 4);
    for (let s = 0; s < distinct; s++) {
      const ob = slots[s] << 2;
      const h = old[ob];
      let idx = (h ^ (h >>> 13)) & newMask;
      let nb = idx << 2;
      while (next[nb + 3] !== 0) {
        idx = (idx + 1) & newMask;
        nb = idx << 2;
      }
      next[nb] = h;
      next[nb + 1] = old[ob + 1];
      next[nb + 2] = old[ob + 2];
      next[nb + 3] = old[ob + 3];
      slots[s] = idx;
    }
    table = next;
    cap = newCap;
    mask = newMask;
    half = cap >> 1;
  }

  // Single scan: skip anything that is not a lowercase letter, hash each
  // word as its bytes pass by, then probe the table. The unsigned trick
  // ((b - 97) >>> 0) > 25 is the one-comparison form of "not in a-z".
  let i = 0;
  while (i < n) {
    let b = buf[i];
    if (((b - 97) >>> 0) > 25) {
      i++;
      continue;
    }
    const start = i;
    let h = 0;
    while (i < n) {
      b = buf[i];
      if (((b - 97) >>> 0) > 25) break;
      h = Math.imul(h, 37) ^ (b - 96);
      i++;
    }
    const len = i - start;
    i++; // step over the separator that ended the word (or past EOF)

    if (distinct >= half) grow();

    let idx = (h ^ (h >>> 13)) & mask;
    for (;;) {
      const base = idx << 2;
      const c = table[base + 3];
      if (c === 0) {
        table[base] = h;
        table[base + 1] = start;
        table[base + 2] = len;
        table[base + 3] = 1;
        if (distinct === slots.length) {
          const bigger = new Int32Array(slots.length << 1);
          bigger.set(slots);
          slots = bigger;
        }
        slots[distinct++] = idx;
        break;
      }
      if (table[base] === h && table[base + 2] === len) {
        if (len > 32) {
          table[base + 3] = c + 1;
          break;
        }
        const o = table[base + 1];
        let k = 0;
        while (k < len && buf[start + k] === buf[o + k]) k++;
        if (k === len) {
          table[base + 3] = c + 1;
          break;
        }
      }
      idx = (idx + 1) & mask;
    }
  }

  if (distinct === 0) return '';

  // Byte-wise lexicographic compare of two stored words; a word that is
  // a prefix of the other sorts first via the length difference.
  function lexCmp(a, b) {
    const ab = a << 2;
    const bb = b << 2;
    const ao = table[ab + 1];
    const bo = table[bb + 1];
    const al = table[ab + 2];
    const bl = table[bb + 2];
    const m = al < bl ? al : bl;
    for (let k = 0; k < m; k++) {
      const d = buf[ao + k] - buf[bo + k];
      if (d !== 0) return d;
    }
    return al - bl;
  }

  let chosen;
  if (distinct <= 10) {
    chosen = Array.from(slots.subarray(0, distinct));
    chosen.sort((a, b) => table[(b << 2) + 3] - table[(a << 2) + 3] || lexCmp(a, b));
  } else {
    // Threshold = 10th-largest count. Keep the ten largest counts seen;
    // almost every word is rejected by one comparison against the last.
    const top = new Int32Array(10);
    for (let s = 0; s < distinct; s++) {
      const c = table[(slots[s] << 2) + 3];
      if (c > top[9]) {
        let p = 9;
        while (p > 0 && top[p - 1] < c) {
          top[p] = top[p - 1];
          p--;
        }
        top[p] = c;
      }
    }
    const threshold = top[9];

    const greater = [];
    for (let s = 0; s < distinct; s++) {
      if (table[(slots[s] << 2) + 3] > threshold) greater.push(slots[s]);
    }
    greater.sort((a, b) => table[(b << 2) + 3] - table[(a << 2) + 3] || lexCmp(a, b));

    // Fill the remaining places from the threshold tie with the
    // lexicographically smallest words. The kept list never exceeds the
    // number of places left, however large the tie is.
    const need = 10 - greater.length;
    const tied = [];
    for (let s = 0; s < distinct; s++) {
      const slot = slots[s];
      if (table[(slot << 2) + 3] !== threshold) continue;
      if (tied.length === need && lexCmp(slot, tied[need - 1]) >= 0) continue;
      let p = tied.length < need ? tied.length : need - 1;
      while (p > 0 && lexCmp(slot, tied[p - 1]) < 0) {
        tied[p] = tied[p - 1];
        p--;
      }
      tied[p] = slot;
    }
    chosen = greater.concat(tied);
  }

  let out = '';
  for (let s = 0; s < chosen.length; s++) {
    const base = chosen[s] << 2;
    const o = table[base + 1];
    out += buf.toString('latin1', o, o + table[base + 2]) + ' ' + table[base + 3] + '\n';
  }
  return out;
}

// Grading layout: one <id>.in in /input, answer to /output/<id>.out.
// Without /input (local runs) fall back to stdin -> stdout.
let inName = null;
try {
  const entries = fs.readdirSync('/input');
  for (let e = 0; e < entries.length; e++) {
    if (entries[e].endsWith('.in')) {
      inName = entries[e];
      break;
    }
  }
} catch (err) {
  inName = null;
}

if (inName !== null) {
  const answer = solve(fs.readFileSync('/input/' + inName));
  const outPath = '/output/' + inName.slice(0, -3) + '.out';
  try {
    fs.writeFileSync(outPath, answer);
  } catch (err) {
    fs.mkdirSync('/output', { recursive: true });
    fs.writeFileSync(outPath, answer);
  }
} else {
  const answer = solve(fs.readFileSync(0));
  if (answer) process.stdout.write(answer);
}
