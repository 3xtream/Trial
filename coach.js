// Aturan latihan dan generator Gemini
(() => {
  const DAY = 864e5, BIG = ['chest', 'back', 'quads', 'glutes', 'hamstrings'];
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reg = id => (WK.getEx(id)?.regionsP || [])[0];
  const role = (p, it) => it.role || (p.items.find(x => reg(x.id) === reg(it.id)) === it ? 'utama' : 'aksesori');
  const logsOf = p => WK.history().filter(h => h.progId === p.id && h.log && new Date(h.date) >= new Date(p.cycle?.start || 0));

  // Dipanggil saat menyimpan hasil edit program
  window.wkAllow = (old, next) => {
    if (!old.cycle) return true;
    const ids = next.items.map(i => i.id), gone = old.items.filter(i => !ids.includes(i.id));
    if (!gone.length) return true;
    const ended = Date.now() >= new Date(old.cycle.start).getTime() + old.cycle.weeks * 7 * DAY;
    if (ended) {
      if (!logsOf(old).length) { alert('Catat minimal satu sesi (dengan RPE) sebelum mengganti variasi.'); return false; }
      next.cycle = { start: new Date().toISOString(), weeks: old.cycle.weeks, swaps: 0 };
      return true;
    }
    const main = gone.some(i => role(old, i) === 'utama');
    if (main || gone.length + (old.cycle.swaps || 0) > 1) {
      if (!confirm((main ? 'Gerakan utama dikunci sampai siklus selesai.' : 'Maksimal 1 aksesori diganti per siklus.') + '\n\nTekan OK HANYA jika karena plateau atau nyeri sendi.')) return false;
    }
    next.cycle = { ...old.cycle, swaps: (old.cycle.swaps || 0) + gone.length };
    return true;
  };

  // Daftar sebelum Start: jeda 48 jam, RIR, dan substitusi darurat
  window.wkPreview = (box, prog) => {
    const recent = new Set();
    WK.history().filter(h => Date.now() - new Date(h.date) < 2 * DAY).forEach(h => (h.sets || []).forEach(s => recent.add(reg(s.id))));
    const clash = [...new Set(prog.items.map(i => reg(i.id)))].filter(r => BIG.includes(r) && recent.has(r)).map(r => WK.REG[r]);
    const ol = $('ol', box);
    ol.insertAdjacentHTML('beforebegin', `${clash.length ? `<p style="color:#fbbf24;">Belum 48 jam sejak melatih: ${clash.join(', ')}. Sebaiknya istirahat atau pilih pola lain.</p>` : ''}
      <p style="color:var(--muted);">Sisakan 1–3 repetisi cadangan. Hentikan jika nyeri tajam.</p>`);
    let row = 0;
    prog.items.forEach(it => {
      if (!WK.getEx(it.id)) return;
      const li = ol.children[row++], b = document.createElement('button');
      b.type = 'button'; b.className = 'btn btn-secondary btn-sm'; b.textContent = 'Ganti';
      b.onclick = () => {
        const cur = WK.getEx(it.id), used = prog.items.map(i => i.id);
        const alt = WK.EXERCISES.filter(e => e.regionsP[0] === cur.regionsP[0] && e.category === cur.category && e.mode === cur.mode && !used.includes(e.id));
        if (!alt.length) return;
        b.n = ((b.n ?? -1) + 1) % alt.length;
        it.id = alt[b.n].id;
        li.children[2].textContent = alt[b.n].name;
        const img = li.querySelector('img'), slug = window.MK_MEDIA[it.id];
        if (img && slug) img.src = `images/${slug}.webp`;
      };
      li.append(b);
    });
  };

  // Log wajib setelah sesi, lalu progressive overload
  window.wkLog = h => {
    const by = {};
    h.sets.forEach(s => (by[s.id] = by[s.id] || []).push(s));
    const box = document.createElement('div');
    box.className = 'modal-backdrop open';
    box.style.zIndex = 210;
    const num = (n, label, v, min, max) => `<label>${label}<input data-f="${n}" type="number" min="${min}" max="${max}" value="${v}" style="width:100%;min-height:40px;"></label>`;
    box.innerHTML = `<div class="modal-box" style="max-height:90vh;overflow:auto;display:flex;flex-direction:column;gap:12px;"><h3 style="color:#fff;">Log sesi</h3>
      ${Object.entries(by).map(([id, s]) => `<fieldset data-id="${esc(id)}"><legend style="color:#fff;">${esc(WK.getEx(id).name)}</legend>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;">${num('reps', s[0].mode === 'reps' ? 'Repetisi' : 'Detik', Math.min(...s.map(x => x.value)), 0, 999)}${num('kg', 'Beban kg', 0, 0, 500)}${num('rpe', 'RPE', '', 1, 10)}${num('rir', 'RIR', '', 0, 10)}</div>
        <label><input type="checkbox" data-f="ok"> Form konsisten</label> <label><input type="checkbox" data-f="pain"> Nyeri</label></fieldset>`).join('')}
      <button type="button" class="btn btn-primary">Simpan log</button></div>`;
    $('button', box).onclick = () => {
      const log = [...box.querySelectorAll('fieldset')].map(f => {
        const v = n => $(`[data-f="${n}"]`, f);
        return { id: f.dataset.id, mode: by[f.dataset.id][0].mode, reps: +v('reps').value, kg: +v('kg').value, rpe: +v('rpe').value, rir: v('rir').value === '' ? null : +v('rir').value, ok: v('ok').checked, pain: v('pain').checked };
      });
      if (log.some(l => !(l.rpe >= 1 && l.rpe <= 10))) return alert('Isi RPE 1–10 untuk setiap gerakan.');
      h.log = log;
      const p = WK.programs().find(x => x.id === h.progId), tips = [];
      if (p) {
        p.cycle = p.cycle || { start: h.date, weeks: 6, swaps: 0 };
        log.forEach(l => {
          const it = p.items.find(i => i.id === l.id), name = WK.getEx(l.id).name;
          if (l.pain) return tips.push(`${name}: jangan dinaikkan. Hentikan jika nyeri tajam dan ganti polanya.`);
          if (!it || l.mode !== 'reps' || !l.ok || l.reps < it.value || l.rir === null || l.rir < 1) return;
          if (it.value < 12) it.value++;
          else { it.value = 8; tips.push(`${name}: sudah 12 repetisi. Tambah beban atau pakai variasi lebih sulit pada siklus berikutnya.`); }
        });
      }
      WK.save();
      box.remove();
      if (tips.length) alert(tips.join('\n'));
    };
    document.body.append(box);
  };

  window.wkInit = () => {
    const tab = $('#tab-builder'), card = document.createElement('div');
    card.className = 'card';
    card.style.marginBottom = '12px';
    card.innerHTML = `<h3 style="color:#fff;">Susun dengan Gemini</h3>
      <textarea id="ai-q" rows="3" style="width:100%;" placeholder="Mis. pemula, 30 menit, tanpa lompat"></textarea>
      <label>Hari per minggu <select id="ai-d"><option>2</option><option selected>3</option><option>4</option></select></label>
      <label>Siklus (minggu) <select id="ai-w"><option>4</option><option>5</option><option selected>6</option><option>7</option><option>8</option></select></label>
      <label>Model <select id="ai-m"><option>gemini-3.5-flash-lite</option><option>gemini-3.1-flash-lite</option></select></label>
      <input id="ai-k" type="password" placeholder="API key Gemini" style="width:100%;min-height:44px;">
      <button type="button" class="btn btn-sky">Buat program</button><div id="ai-out" role="status"></div>`;
    tab.prepend(card);
    $('#ai-k').value = localStorage.getItem('wk_gemini_key') || '';
    const btn = $('button', card), out = $('#ai-out');
    btn.onclick = async () => {
      const key = $('#ai-k').value.trim(), days = +$('#ai-d').value, weeks = +$('#ai-w').value;
      if (!key) return out.textContent = 'Isi API key dari Google AI Studio dulu.';
      localStorage.setItem('wk_gemini_key', key);
      btn.disabled = true; out.textContent = 'Menyusun...';
      const list = WK.EXERCISES.map(e => `${e.id}|${e.name}|${e.regionsP[0] || '-'}`).join('\n');
      const prompt = `Susun ${days} sesi latihan bodyweight per minggu untuk siklus ${weeks} minggu. Aturan: per kelompok otot dalam satu sesi 1 gerakan utama compound dan 1-2 aksesori; sesi berurutan beda pola (dorong, tarik, kaki); otot besar berjeda 48 jam; total 8-16 set kerja per otot per minggu (set = rounds); mulai 8 repetisi. Pakai HANYA id dari daftar.
Balas JSON: {"programs":[{"name":"","rounds":3,"rest":60,"items":[{"id":"","role":"utama atau aksesori","value":8}]}]}
Permintaan: ${$('#ai-q').value}
Daftar (id|nama|otot):
${list}`;
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${$('#ai-m').value}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json' } }) });
        if (!res.ok) throw new Error(`Gemini menolak permintaan (${res.status}). Cek API key dan kuota.`);
        const data = JSON.parse((await res.json()).candidates[0].content.parts.map(p => p.text || '').join(''));
        const sets = {};
        const progs = data.programs.slice(0, days).map((p, n) => {
          const count = {};
          const rounds = Math.min(5, Math.max(1, Math.round(p.rounds) || 3));
          const items = p.items.filter(i => {
            const e = WK.getEx(i.id);
            if (!e) return false;
            const r = e.regionsP[0] || i.id;
            return (count[r] = (count[r] || 0) + 1) <= 3;
          }).map(i => {
            const e = WK.getEx(i.id), r = reg(i.id);
            if (r) sets[r] = (sets[r] || 0) + rounds;
            return { id: i.id, role: i.role === 'utama' ? 'utama' : 'aksesori', mode: e.mode, value: e.mode === 'reps' ? 8 : 30 };
          });
          return { id: `ai_${Date.now()}_${n}`, name: String(p.name || `Sesi ${n + 1}`).slice(0, 40), rounds, rest: Math.min(180, Math.max(15, +p.rest || 60)), items, cycle: { start: new Date().toISOString(), weeks, swaps: 0 } };
        }).filter(p => p.items.length);
        if (!progs.length) throw new Error('Hasil tidak memuat gerakan yang valid. Coba lagi.');
        const off = Object.keys(WK.REG).filter(r => !(sets[r] >= 8 && sets[r] <= 16)).map(r => `${WK.REG[r]} ${sets[r] || 0}`);
        out.innerHTML = progs.map(p => `<p><b>${esc(p.name)}</b> (${p.rounds} set): ${p.items.map(i => esc(WK.getEx(i.id).name)).join(', ')}</p>`).join('') +
          (off.length ? `<p style="color:#fbbf24;">Di luar 8–16 set per minggu: ${off.join(', ')}</p>` : '') + '<button type="button" class="btn btn-primary">Simpan program</button>';
        $('button', out).onclick = () => { WK.add(progs); out.textContent = 'Tersimpan di menu Latihan.'; };
      } catch (e) { out.textContent = e instanceof TypeError || e instanceof SyntaxError ? 'Gagal membaca jawaban Gemini. Cek koneksi lalu coba lagi.' : e.message; }
      btn.disabled = false;
    };
  };
})();
