/* MATRIXLAB V3.0 — semua operasi sampai 100 × 100 */

const MAX_DIM = 100;      // batas ukuran semua operasi (100 × 100)
const MAX_SOLVE = 100;    // batas operasi eliminasi (RREF, invers, det, LU)
const PREVIEW = 10;       // jumlah baris/kolom yang ditampilkan di tabel
const STEP_CELLS = 64;    // langkah hanya dicatat untuk matriks kecil
const STEP_LIMIT = 150;
const EPS = 1e-10;
const LARGE = new Set(["add", "sub", "mul", "mulBA", "trA", "trB"]);

const $ = id => document.getElementById(id);
const zeros = (r, c) => Array.from({ length: r }, () => new Float64Array(c));
const clone = M => M.map(r => Float64Array.from(r));

const store = { A: zeros(2, 2), B: zeros(2, 2) };
let steps = [], skipped = 0;

/* ---------- Format ---------- */
function fmt(x) {
    if (Math.abs(x) < EPS) return "0";
    return String(parseFloat(x.toFixed(4)));
}
function scalar(x) {
    if (Math.abs(x) < EPS) return "0";
    return (Math.abs(x) >= 1e9 || Math.abs(x) < 1e-4) ? x.toExponential(6) : fmt(x);
}
function table(M, lim = PREVIEW) {
    const r = M.length, c = M[0].length;
    const pr = Math.min(r, lim), pc = Math.min(c, lim);
    let h = '<div class="tscroll"><table class="mt">';
    for (let i = 0; i < pr; i++) {
        h += "<tr>";
        for (let j = 0; j < pc; j++) h += `<td>${fmt(M[i][j])}</td>`;
        if (pc < c) h += "<td>…</td>";
        h += "</tr>";
    }
    if (pr < r) h += `<tr><td colspan="${pc + (pc < c ? 1 : 0)}">⋮ ukuran penuh ${r} × ${c}</td></tr>`;
    return h + "</table></div>";
}

/* Tabel hasil: pratinjau + tombol untuk menampilkan seluruh isi matriks */
const fullResults = [];
function resultTable(M) {
    const k = fullResults.push(M) - 1;
    const cut = M.length > PREVIEW || M[0].length > PREVIEW;
    return `<div class="tblock" data-k="${k}">${table(M)}` +
        (cut ? `<button type="button" class="show-all">Tampilkan semua (${M.length} × ${M[0].length})</button>` : "") + "</div>";
}
function toggleFull(btn) {
    const blk = btn.closest(".tblock"), M = fullResults[+blk.dataset.k];
    const open = btn.dataset.open === "1";
    blk.querySelector(".tscroll").outerHTML = table(M, open ? PREVIEW : Infinity);
    btn.dataset.open = open ? "0" : "1";
    btn.textContent = open ? `Tampilkan semua (${M.length} × ${M[0].length})` : "Ringkas";
}

/* ---------- Input matriks ---------- */
function clampDim(el) {
    let v = Math.round(+el.value) || 1;
    v = Math.min(MAX_DIM, Math.max(1, v));
    el.value = v;
    return v;
}

function render(n) {
    const M = store[n], r = M.length, c = M[0].length, box = $("grid" + n);
    $("dim" + n).textContent = r + " × " + c;
    box.className = "mgrid";
    box.style.gridTemplateColumns = `repeat(${c}, 58px)`;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < r; i++) {
        for (let j = 0; j < c; j++) {
            const inp = document.createElement("input");
            inp.value = String(M[i][j]);
            inp.inputMode = "decimal";
            inp.dataset.i = i;
            inp.dataset.j = j;
            inp.setAttribute("aria-label", `${n}[${i + 1},${j + 1}]`);
            frag.appendChild(inp);
        }
    }
    box.replaceChildren(frag);
}

/* Tempel data dari Excel / Google Sheets / teks: dipisah Tab, spasi, atau titik koma */
function parseNum(s) {
    const v = parseFloat(s.replace(",", "."));
    return Number.isFinite(v) ? v : 0;
}
function pasteInto(n, e) {
    const t = e.target;
    if (t.dataset.i === undefined) return;
    const text = (e.clipboardData || window.clipboardData).getData("text").trim();
    if (!/[\t\n;\s]/.test(text)) return;                 // satu nilai saja: biarkan perilaku bawaan
    e.preventDefault();
    const rows = text.split(/\r?\n/).map(line => line.trim().split(/[\t;\s]+/)
        .flatMap(tok => tok.split(",").length > 2 ? tok.split(",") : [tok]).map(parseNum));
    const i0 = +t.dataset.i, j0 = +t.dataset.j;
    let M = store[n];
    const needR = Math.min(MAX_DIM, i0 + rows.length);
    const needC = Math.min(MAX_DIM, j0 + rows.reduce((m, x) => Math.max(m, x.length), 0));
    if (needR > M.length || needC > M[0].length) {            // perbesar matriks agar muat
        const R = zeros(Math.max(M.length, needR), Math.max(M[0].length, needC));
        for (let i = 0; i < M.length; i++) for (let j = 0; j < M[0].length; j++) R[i][j] = M[i][j];
        store[n] = M = R;
        $(n + "r").value = R.length;
        $(n + "c").value = R[0].length;
        render(n);
    }
    const box = $("grid" + n), cols = M[0].length;
    for (let k = 0; k < rows.length && i0 + k < M.length; k++)
        for (let l = 0; l < rows[k].length && j0 + l < cols; l++) {
            M[i0 + k][j0 + l] = rows[k][l];
            box.children[(i0 + k) * cols + (j0 + l)].value = String(rows[k][l]);
        }
}

function resize(n) {
    const r = clampDim($(n + "r")), c = clampDim($(n + "c"));
    const old = store[n], M = zeros(r, c);
    for (let i = 0; i < Math.min(r, old.length); i++)
        for (let j = 0; j < Math.min(c, old[0].length); j++) M[i][j] = old[i][j];
    store[n] = M;
    render(n);
}

function setMatrix(n, rows) {
    store[n] = rows.map(r => Float64Array.from(r));
    $(n + "r").value = rows.length;
    $(n + "c").value = rows[0].length;
    render(n);
}

function fill(n, kind) {
    const M = store[n];
    for (let i = 0; i < M.length; i++)
        for (let j = 0; j < M[0].length; j++)
            M[i][j] = kind === "rand" ? Math.floor(Math.random() * 19) - 9
                    : kind === "id" ? (i === j ? 1 : 0) : 0;
    render(n);
}

/* ---------- Operasi dasar ---------- */
function mul(X, Y) {
    const n = X.length, k = Y.length, m = Y[0].length, R = zeros(n, m);
    for (let i = 0; i < n; i++) {
        const Ri = R[i], Xi = X[i];
        for (let p = 0; p < k; p++) {
            const x = Xi[p];
            if (x === 0) continue;
            const Yp = Y[p];
            for (let j = 0; j < m; j++) Ri[j] += x * Yp[j];
        }
    }
    return R;
}

function addSub(X, Y, sign) {
    const R = zeros(X.length, X[0].length);
    for (let i = 0; i < X.length; i++)
        for (let j = 0; j < X[0].length; j++) R[i][j] = X[i][j] + sign * Y[i][j];
    return R;
}

function transpose(X) {
    const R = zeros(X[0].length, X.length);
    for (let i = 0; i < X.length; i++)
        for (let j = 0; j < X[0].length; j++) R[j][i] = X[i][j];
    return R;
}

/* ---------- Eliminasi Gauss-Jordan ---------- */
/* aug = jumlah kolom paling kanan yang hanya ikut dioperasikan (matriks augmented) */
function rref(M, log, aug = 0) {
    const R = clone(M), n = R.length, m = R[0].length, cols = m - aug;
    let r = 0, det = 1;
    const pivots = [];
    const note = t => {
        if (!log) return;
        if (steps.length >= STEP_LIMIT || n * m > STEP_CELLS) { skipped++; return; }
        steps.push([t, table(R)]);
    };
    note("Matriks awal");
    for (let c = 0; c < cols && r < n; c++) {
        let p = r;
        for (let i = r + 1; i < n; i++) if (Math.abs(R[i][c]) > Math.abs(R[p][c])) p = i;
        if (Math.abs(R[p][c]) < EPS) continue;
        if (p !== r) {
            [R[p], R[r]] = [R[r], R[p]];
            det = -det;
            note(`Tukar baris R${r + 1} ↔ R${p + 1}`);
        }
        const d = R[r][c];
        det *= d;
        if (Math.abs(d - 1) > EPS) {
            for (let j = 0; j < m; j++) R[r][j] /= d;
            note(`R${r + 1} ← R${r + 1} / ${fmt(d)}`);
        }
        for (let i = 0; i < n; i++) {
            if (i === r) continue;
            const f = R[i][c];
            if (Math.abs(f) < EPS) continue;
            for (let j = 0; j < m; j++) R[i][j] -= f * R[r][j];
            R[i][c] = 0;
            note(`R${i + 1} ← R${i + 1} − (${fmt(f)}) × R${r + 1}`);
        }
        pivots.push(c);
        r++;
    }
    return { R, rank: r, pivots, det: r === n && n === cols ? det : 0 };
}

/* ---------- Dekomposisi LU: PA = LU ---------- */
function luDecomp(A) {
    const n = A.length, U = clone(A), L = zeros(n, n), P = zeros(n, n);
    const perm = Array.from({ length: n }, (_, i) => i);
    for (let k = 0; k < n; k++) {
        let p = k;
        for (let i = k + 1; i < n; i++) if (Math.abs(U[i][k]) > Math.abs(U[p][k])) p = i;
        if (Math.abs(U[p][k]) < EPS) throw new Error("Matriks singular: dekomposisi LU tidak dapat dibentuk.");
        if (p !== k) {
            [U[p], U[k]] = [U[k], U[p]];
            [L[p], L[k]] = [L[k], L[p]];
            [perm[p], perm[k]] = [perm[k], perm[p]];
        }
        for (let i = k + 1; i < n; i++) {
            const f = U[i][k] / U[k][k];
            L[i][k] = f;
            for (let j = k; j < n; j++) U[i][j] -= f * U[k][j];
            U[i][k] = 0;
        }
    }
    for (let i = 0; i < n; i++) { L[i][i] = 1; P[i][perm[i]] = 1; }
    return { P, L, U };
}

/* ---------- Jalankan operasi ---------- */
function needSquare(M, nama) {
    if (M.length !== M[0].length) throw new Error(`Matriks ${nama} harus persegi (baris = kolom).`);
}

function compute(op) {
    const A = store.A, B = store.B;
    const dimA = `${A.length} × ${A[0].length}`, dimB = `${B.length} × ${B[0].length}`;
    steps = []; skipped = 0;

    if (!LARGE.has(op)) {
        const nm = op.endsWith("B") ? "B" : "A", m = store[nm];
        if (m.length > MAX_SOLVE || m[0].length > MAX_SOLVE)
            throw new Error(`Operasi ini dibatasi sampai ${MAX_SOLVE} × ${MAX_SOLVE}. Matriks ${nm} berukuran ${m.length} × ${m[0].length}.`);
    }

    switch (op) {
        case "add":
        case "sub":
            if (A.length !== B.length || A[0].length !== B[0].length)
                throw new Error(`Ukuran harus sama. A = ${dimA}, B = ${dimB}.`);
            return [{ t: op === "add" ? "A + B" : "A − B", M: addSub(A, B, op === "add" ? 1 : -1) }];
        case "mul":
            if (A[0].length !== B.length)
                throw new Error(`Kolom A harus sama dengan baris B. A = ${dimA}, B = ${dimB}.`);
            return [{ t: `A × B (${A.length} × ${B[0].length})`, M: mul(A, B) }];
        case "mulBA":
            if (B[0].length !== A.length)
                throw new Error(`Kolom B harus sama dengan baris A. B = ${dimB}, A = ${dimA}.`);
            return [{ t: `B × A (${B.length} × ${A[0].length})`, M: mul(B, A) }];
        case "trA": return [{ t: "Aᵀ", M: transpose(A) }];
        case "trB": return [{ t: "Bᵀ", M: transpose(B) }];
    }

    const nm = op.endsWith("B") ? "B" : "A", X = store[nm];

    if (op.startsWith("det")) {
        needSquare(X, nm);
        return [{ t: `det(${nm})`, v: scalar(rref(X, false).det) }];
    }
    if (op.startsWith("inv")) {
        needSquare(X, nm);
        const n = X.length, aug = zeros(n, 2 * n);
        for (let i = 0; i < n; i++) { aug[i].set(X[i]); aug[i][n + i] = 1; }
        const res = rref(aug, true, n);
        if (res.rank < n) throw new Error(`Matriks ${nm} singular (determinan = 0), sehingga tidak punya invers.`);
        const inv = zeros(n, n);
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) inv[i][j] = res.R[i][n + j];
        return [{ t: `${nm}⁻¹`, M: inv }];
    }
    if (op.startsWith("rref") || op.startsWith("gj")) {
        const res = rref(X, op.startsWith("gj"));
        return [
            { t: `RREF(${nm})`, M: res.R },
            { t: "Rank", v: String(res.rank) },
            { t: "Kolom pivot", p: res.pivots.length ? res.pivots.map(c => c + 1).join(", ") : "tidak ada" }
        ];
    }
    if (op === "luA") {
        needSquare(A, "A");
        const { P, L, U } = luDecomp(A);
        return [{ t: "P (permutasi)", M: P }, { t: "L (segitiga bawah)", M: L }, { t: "U (segitiga atas)", M: U }];
    }
    throw new Error("Operasi tidak dikenal.");
}

function showResult(items, ms) {
    $("result").hidden = false;
    const st = $("status");
    st.className = "result-status";
    st.textContent = `selesai dalam ${ms < 1000 ? Math.round(ms) + " ms" : (ms / 1000).toFixed(2) + " s"}`;
    fullResults.length = 0;
    $("resultContent").innerHTML = items.map(it =>
        `<div class="res-block"><h3>${it.t}</h3>` +
        (it.M ? resultTable(it.M) : it.v !== undefined ? `<div class="scalar">${it.v}</div>` : `<p>${it.p}</p>`) +
        "</div>").join("");

    const box = $("stepsBox");
    box.hidden = steps.length === 0;
    $("stepCount").textContent = steps.length + (skipped ? ` dari ${steps.length + skipped}` : "");
    $("stepsContent").innerHTML = steps.map(([t, h]) => `<div class="step"><h4>${t}</h4>${h}</div>`).join("") +
        (skipped ? `<p class="step">${skipped} langkah tidak ditampilkan (batas ukuran atau jumlah langkah).</p>` : "");
}

function showError(msg) {
    $("result").hidden = false;
    $("status").className = "result-status err";
    $("status").textContent = "gagal";
    $("resultContent").innerHTML = `<p class="err-msg">${msg}</p>`;
    $("stepsBox").hidden = true;
}

function run() {
    const btn = $("calc"), op = $("op").value;
    btn.disabled = true;
    $("result").hidden = false;
    $("status").className = "result-status";
    $("status").textContent = "menghitung…";
    setTimeout(() => {
        const t0 = performance.now();
        try { showResult(compute(op), performance.now() - t0); }
        catch (e) { showError(e.message); }
        btn.disabled = false;
        $("result").scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 30);
}

/* ---------- Event ---------- */
["A", "B"].forEach(n => {
    $("grid" + n).addEventListener("input", e => {
        const t = e.target;
        if (t.dataset.i === undefined) return;
        const v = parseFloat(t.value.replace(",", "."));
        store[n][+t.dataset.i][+t.dataset.j] = Number.isFinite(v) ? v : 0;
    });
    $("grid" + n).addEventListener("paste", e => pasteInto(n, e));
    $("grid" + n).addEventListener("keydown", e => {          // Enter / ↓ = baris berikut, ↑ = baris sebelumnya
        const t = e.target;
        if (t.dataset.i === undefined) return;
        const di = (e.key === "Enter" || e.key === "ArrowDown") ? 1 : e.key === "ArrowUp" ? -1 : 0;
        if (!di) return;
        const nx = $("grid" + n).children[(+t.dataset.i + di) * store[n][0].length + +t.dataset.j];
        if (nx) { e.preventDefault(); nx.focus(); nx.select(); }
    });
    $(n + "r").addEventListener("change", () => resize(n));
    $(n + "c").addEventListener("change", () => resize(n));
});

document.addEventListener("click", e => {
    const all = e.target.closest(".show-all");
    if (all) { toggleFull(all); return; }
    const b = e.target.closest("[data-fill]");
    if (b) { const [n, k] = b.dataset.fill.split(":"); fill(n, k); }
});

$("calc").addEventListener("click", run);

$("sampleBtn").addEventListener("click", () => {
    setMatrix("A", [[4, -1, 0], [-1, 4, -1], [0, -1, 4]]);   // matriks kekakuan sederhana
    setMatrix("B", [[2, 1, 0], [1, 3, 1], [0, 1, 2]]);
    $("op").value = "invA";
    run();
});


/* ---------- Latar teknik mesin + kode (digambar lewat JS) ---------- */
function buildMachineBg() {
    const svg = $("algBg"); if (!svg) return;
    const M = 10, f = n => +n.toFixed(1), rad = d => d * Math.PI / 180;
    const line = (x1, y1, x2, y2, cls, extra = "") =>
        `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" class="${cls}" ${extra}/>`;
    const circ = (x, y, r, cls) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" class="${cls}"/>`;
    const txt = (x, y, cls, t) => `<text x="${f(x)}" y="${f(y)}" class="${cls}">${t}</text>`;
    const dimH = (x1, x2, y, ref, t) =>                       // garis dimensi horizontal
        line(x1, ref, x1, y + 8, "ht") + line(x2, ref, x2, y + 8, "ht") +
        line(x1, y, x2, y, "dm", 'marker-start="url(#arD)" marker-end="url(#arD)"') + txt((x1 + x2) / 2, y - 8, "lb c", t);

    // roda gigi: pusat (cx,cy), z gigi, fase awal ph (rad), durasi putar T detik, rev = arah berlawanan
    const gear = (cx, cy, z, ph, T, rev) => {
        const rp = M * z / 2, ro = rp + .55 * M, rr = rp - .65 * M, st = 2 * Math.PI / z, pts = [];
        for (let i = 0; i < z; i++)
            for (const [k, r] of [[0, rr], [.2, ro], [.5, ro], [.7, rr]]) {
                const a = (i + k) * st;
                pts.push(f(r * Math.cos(a)) + "," + f(r * Math.sin(a)));
            }
        let b = `<polygon points="${pts.join(" ")}" class="gr"/>` + circ(0, 0, rr * .8, "gl") + circ(0, 0, rr * .22, "gl") + circ(0, 0, rr * .1, "gl");
        for (let i = 0; i < 6; i++) {                          // jari-jari
            const a = rad(i * 60);
            b += line(rr * .22 * Math.cos(a), rr * .22 * Math.sin(a), rr * .8 * Math.cos(a), rr * .8 * Math.sin(a), "gl");
        }
        return `<g transform="translate(${f(cx)},${f(cy)}) rotate(${f(ph * 180 / Math.PI)})">` +
            `<g class="spin" style="animation-duration:${f(T)}s;${rev ? "animation-direction:reverse" : ""}">${b}</g></g>` +
            circ(cx, cy, rp, "gp") + line(cx - ro - 18, cy, cx + ro + 18, cy, "cl") + line(cx, cy - ro - 18, cx, cy + ro + 18, "cl");
    };
    // sepasang roda gigi yang saling bertaut (arah garis pusat = th derajat)
    const pair = (x1, y1, z1, z2, th, T) => {
        const t = rad(th), d = M * (z1 + z2) / 2, s1 = 2 * Math.PI / z1, s2 = 2 * Math.PI / z2;
        const x2 = x1 + d * Math.cos(t), y2 = y1 + d * Math.sin(t);
        return gear(x1, y1, z1, t - .35 * s1, T, false) + gear(x2, y2, z2, t + Math.PI - .85 * s2, T * z2 / z1, true);
    };

    let g = `<defs>
      <marker id="arD" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,1 L10,5 L0,9 z" fill="rgba(182,255,208,.7)"/></marker>
      <pattern id="gS" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M25 0H0V25" fill="none" stroke="rgba(57,255,136,.05)" stroke-width="1"/></pattern>
      <pattern id="gL" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" fill="none" stroke="rgba(57,255,136,.12)" stroke-width="1"/></pattern>
      <pattern id="ht45" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" stroke="rgba(57,255,136,.35)" stroke-width="1"/></pattern></defs>`;
    g += `<rect width="1600" height="900" fill="url(#gS)"/><rect width="1600" height="900" fill="url(#gL)"/>`;   // kertas milimeter

    for (let i = 1; i <= 36; i++) g += txt(8, 14 + (i - 1) * 25, "ln", String(i).padStart(2, "0"));            // nomor baris kode

    // roda gigi bertaut (modul m = 10 mm)
    g += pair(240, 270, 24, 14, -150, 90);
    g += txt(240, 134, "lb c", "z=24  m=10") + txt(62, 276, "lb c", "z=14");
    g += dimH(120, 360, 440, 270, "Ø240 (jarak bagi)");
    g += pair(1440, 770, 40, 16, -110, 150);
    g += txt(1440, 548, "lb c", "z=40  m=10") + txt(1344, 404, "lb c", "z=16");

    // bantalan bola 6205
    const bx = 1300, by = 170;
    g += circ(bx, by, 80, "gl") + circ(bx, by, 70, "gl") + circ(bx, by, 44, "gl") + circ(bx, by, 36, "gl") + circ(bx, by, 57, "gp");
    let balls = ""; for (let i = 0; i < 10; i++) balls += circ(57 * Math.cos(rad(i * 36)), 57 * Math.sin(rad(i * 36)), 9, "ball");
    g += `<g transform="translate(${bx},${by})"><g class="spin" style="animation-duration:40s">${balls}</g></g>`;
    g += line(bx - 98, by, bx + 98, by, "cl") + line(bx, by - 98, bx, by + 98, "cl") + txt(bx, by + 104, "lb c", "6205-2RS");

    // poros bertingkat (tampak samping, diarsir) + dimensi
    const CY = 800;
    for (const [x1, x2, h] of [[60, 140, 28], [140, 300, 44], [300, 420, 34], [420, 520, 24]]) {
        g += `<rect x="${x1}" y="${CY - h}" width="${x2 - x1}" height="${2 * h}" fill="url(#ht45)" class="gl"/>` + txt((x1 + x2) / 2, CY - h - 8, "lb c", "Ø" + 2 * h);
    }
    g += line(36, CY, 548, CY, "cl") + dimH(60, 520, 868, 836, "L = 460");

    // blok judul gambar
    g += `<rect x="640" y="822" width="380" height="54" class="tb"/>` + line(640, 849, 1020, 849, "gl") + line(830, 849, 830, 876, "gl") +
        txt(830, 842, "lb c big", "MATRIXLAB · DWG-01") + txt(735, 868, "lb c", "SKALA 1:1") + txt(925, 868, "lb c", "SATUAN: mm");
    svg.innerHTML = g;
}

/* ---------- Mulai ---------- */
buildMachineBg();
setMatrix("A", [[1, 2], [3, 4]]);
setMatrix("B", [[5, 6], [7, 8]]);
