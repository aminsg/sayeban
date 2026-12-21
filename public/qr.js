(function () {
  'use strict';

  // Pure lightweight offline QR Code SVG encoder (Byte mode, ECC Level L, Versions 1..20)
  // Generates crisp ISO/IEC 18004 scannable SVG QR codes for any share link or subscription URL.
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (function initGf() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGenerator(deg) {
    let poly = [1];
    for (let i = 0; i < deg; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecLen) {
    const gen = rsGenerator(ecLen);
    const res = new Uint8Array(data.length + ecLen);
    res.set(data);
    for (let i = 0; i < data.length; i++) {
      const coef = res[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          res[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return res.slice(data.length);
  }

  // [version, totalDataBytes, ecBytesPerBlock, numBlocksGroup1, dataPerBlockG1, numBlocksG2, dataPerBlockG2]
  const VERSIONS_L = [
    null,
    [1, 19, 7, 1, 19, 0, 0],
    [2, 34, 10, 1, 34, 0, 0],
    [3, 55, 15, 1, 55, 0, 0],
    [4, 80, 20, 1, 80, 0, 0],
    [5, 108, 26, 1, 108, 0, 0],
    [6, 136, 18, 2, 68, 0, 0],
    [7, 156, 20, 2, 78, 0, 0],
    [8, 194, 24, 2, 97, 0, 0],
    [9, 232, 30, 2, 116, 0, 0],
    [10, 274, 18, 2, 68, 2, 69],
    [11, 324, 20, 4, 81, 0, 0],
    [12, 370, 24, 2, 92, 2, 93],
    [13, 428, 26, 4, 107, 0, 0],
    [14, 461, 30, 3, 115, 1, 116],
    [15, 523, 22, 5, 87, 1, 88],
    [16, 589, 24, 5, 98, 1, 99],
    [17, 647, 28, 1, 107, 5, 108],
    [18, 721, 30, 5, 120, 1, 121],
    [19, 795, 28, 3, 113, 4, 114],
    [20, 861, 28, 3, 107, 5, 108],
  ];

  const ALIGN_POS = {
    1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34],
    7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50],
    11: [6, 30, 54], 12: [6, 32, 58], 13: [6, 34, 62], 14: [6, 26, 46, 66],
    15: [6, 26, 48, 70], 16: [6, 26, 50, 74], 17: [6, 30, 54, 78],
    18: [6, 30, 56, 82], 19: [6, 30, 58, 86], 20: [6, 34, 62, 90],
  };

  function encodeMatrix(text) {
    const bytes = new TextEncoder().encode(String(text || ''));
    let spec = null;
    for (let v = 1; v < VERSIONS_L.length; v++) {
      const cap = VERSIONS_L[v][1] - (v >= 10 ? 3 : 2);
      if (bytes.length <= cap) { spec = VERSIONS_L[v]; break; }
    }
    if (!spec) return null;

    const [ver, totalData, ecPerBlock, b1, d1, b2, d2] = spec;
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, ver >= 10 ? 16 : 8);
    for (const b of bytes) pushBits(b, 8);
    const maxBits = totalData * 8;
    for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);
    let padToggle = 0;
    while (bits.length < maxBits) {
      pushBits(padToggle % 2 === 0 ? 0xec : 0x11, 8);
      padToggle++;
    }

    const dataBytes = new Uint8Array(totalData);
    for (let i = 0; i < totalData; i++) {
      let byte = 0;
      for (let bit = 0; bit < 8; bit++) byte = (byte << 1) | (bits[i * 8 + bit] || 0);
      dataBytes[i] = byte;
    }

    const blocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let i = 0; i < b1; i++) {
      const blk = dataBytes.slice(offset, offset + d1);
      offset += d1;
      blocks.push(blk);
      ecBlocks.push(rsEncode(blk, ecPerBlock));
    }
    for (let i = 0; i < b2; i++) {
      const blk = dataBytes.slice(offset, offset + d2);
      offset += d2;
      blocks.push(blk);
      ecBlocks.push(rsEncode(blk, ecPerBlock));
    }

    const stream = [];
    const maxD = Math.max(d1, d2);
    for (let i = 0; i < maxD; i++) {
      for (const blk of blocks) if (i < blk.length) stream.push(blk[i]);
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (const ec of ecBlocks) stream.push(ec[i]);
    }

    const size = ver * 4 + 17;
    const mat = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
    const fixed = Array.from({ length: size }, () => new Uint8Array(size));

    const setMod = (r, c, val, isFixed = true) => {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      mat[r][c] = val ? 1 : 0;
      if (isFixed) fixed[r][c] = 1;
    };

    const drawFinder = (r0, c0) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const rr = r0 + r;
          const cc = c0 + c;
          if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
          const inBox = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          const dark = inBox && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
          setMod(rr, cc, dark ? 1 : 0, true);
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    for (let i = 8; i < size - 8; i++) {
      if (!fixed[6][i]) setMod(6, i, i % 2 === 0 ? 1 : 0, true);
      if (!fixed[i][6]) setMod(i, 6, i % 2 === 0 ? 1 : 0, true);
    }
    setMod(size - 8, 8, 1, true);

    const align = ALIGN_POS[ver] || [];
    for (const r of align) {
      for (const c of align) {
        // Only skip alignment patterns overlapping the three 7x7 finder + separator zones.
        // Do NOT check fixed[r][c] — timing patterns pass through row/col 6, and skipping
        // (6, 22) / (22, 6) etc. corrupts every Version >= 7 QR code (all links > 134 bytes).
        if ((r <= 8 && c <= 8) || (r <= 8 && c >= size - 9) || (r >= size - 9 && c <= 8)) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setMod(r + dr, c + dc, dark ? 1 : 0, true);
          }
        }
      }
    }

    // Reserve format info
    for (let i = 0; i < 9; i++) {
      if (!fixed[8][i]) fixed[8][i] = 1;
      if (!fixed[i][8]) fixed[i][8] = 1;
    }
    for (let i = size - 8; i < size; i++) {
      fixed[8][i] = 1;
      fixed[i][8] = 1;
    }
    if (ver >= 7) {
      for (let i = 0; i < 6; i++) {
        for (let j = 0; j < 3; j++) {
          fixed[i][size - 11 + j] = 1;
          fixed[size - 11 + j][i] = 1;
        }
      }
    }

    // Place data bits with mask pattern 0 ((r + c) % 2 === 0)
    const streamBits = [];
    for (const b of stream) {
      for (let i = 7; i >= 0; i--) streamBits.push((b >> i) & 1);
    }
    let bitIdx = 0;
    let up = true;
    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let step = 0; step < size; step++) {
        const r = up ? size - 1 - step : step;
        for (let dc = 0; dc < 2; dc++) {
          const c = col - dc;
          if (!fixed[r][c]) {
            const rawBit = bitIdx < streamBits.length ? streamBits[bitIdx++] : 0;
            const masked = ((r + c) % 2 === 0) ? (rawBit ^ 1) : rawBit;
            mat[r][c] = masked;
          }
        }
      }
      up = !up;
    }

    // Format info for ECC-L (01) + Mask 0 (000) => 0b01000 => precomputed BCH + mask = 0x77c4 (111011111000100)
    const fmt = 0x77c4;
    for (let i = 0; i <= 5; i++) {
      const bit = (fmt >> (14 - i)) & 1;
      mat[8][i] = bit;
      mat[size - 1 - i][8] = bit;
    }
    mat[8][7] = (fmt >> 8) & 1;
    mat[8][8] = (fmt >> 7) & 1;
    mat[7][8] = (fmt >> 6) & 1;
    mat[size - 7][8] = (fmt >> 8) & 1;
    for (let i = 0; i < 8; i++) {
      const bit = (fmt >> i) & 1;
      mat[8][size - 1 - i] = bit;
      if (i < 6) mat[i][8] = bit;
    }
    mat[8][size - 8] = (fmt >> 7) & 1;
    mat[size - 8][8] = 1;

    // Version info for ver >= 7
    if (ver >= 7) {
      let rem = ver << 12;
      const gen = 0x1f25;
      for (let i = 17; i >= 12; i--) {
        if ((rem >> i) & 1) rem ^= gen << (i - 12);
      }
      const vInfo = (ver << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const bit = (vInfo >> i) & 1;
        const r = Math.floor(i / 3);
        const c = size - 11 + (i % 3);
        mat[r][c] = bit;
        mat[c][r] = bit;
      }
    }

    return mat;
  }

  function renderSvg(text, sizePx = 220) {
    const mat = encodeMatrix(text);
    if (!mat) {
      return `<div class="qr-fallback">Link is too long for QR (${String(text || '').length} chars)</div>`;
    }
    const n = mat.length;
    const quiet = 4;
    const total = n + quiet * 2;
    let d = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (mat[r][c] === 1) {
          d += `M${c + quiet},${r + quiet}h1v1h-1z`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges" role="img" aria-label="QR Code" style="background:#ffffff;border-radius:12px;display:block;margin:0 auto"><rect width="${total}" height="${total}" fill="#ffffff"/><path d="${d}" fill="#000000"/></svg>`;
  }

  window.SayebanQR = { renderSvg, encodeMatrix };
})();
