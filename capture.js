// Снимает ответы API с живого сайта и скачивает fixtures.json.
// Как запустить: откройте сайт радара (https://qurena.vps.webdock.cloud:50043/), F12 -> Console,
// вставьте весь этот файл, нажмите Enter. Дождитесь строки «готово» и загрузки файла fixtures.json.
(async () => {
  const API = "/api/v1/radar";
  // Какие срезы снимать. null = все (долго и тяжело); по умолчанию только версия из вашей ссылки.
  const ONLY = ["radar_2026-11-01_2026-11-29_r2.json"];
  const MAX_CANDIDATES = 800, MAX_EVENTS = 1000, MAX_DOSSIERS = 60; // досье снимаем для выпуска, списка наблюдения и верха каталога
  const out = {};
  const get = async (path, asText) => {
    try {
      const r = await fetch(API + path);
      if (!r.ok) { console.warn(r.status, path); return null; }
      const t = await r.text();
      let v; try { v = JSON.parse(t); } catch { v = { detail: t }; }
      out[path] = v;
      return v;
    } catch (e) { console.warn("ошибка", path, e); return null; }
  };
  const pool = async (tasks, n = 6) => { const q = [...tasks]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await q.shift()(); })); };

  const snaps = await get("/snapshots") || [];
  await get("/methodology"); await get("/case/reference"); await get("/runs");
  const ids = snaps.map((s) => s.id).filter((id) => !ONLY || ONLY.includes(id));
  for (const id of ids) {
    const e = encodeURIComponent(id);
    console.log("срез", id);
    await get(`/snapshots/${e}?limit=1`);
    // сервер отдаёт максимум 100 записей за запрос: листаем по offset и склеиваем
    const all = async (base, cap) => {
      let items = [], total = Infinity, first = null;
      while (items.length < Math.min(total, cap)) {
        const r = await get(`${base}${base.includes("?") ? "&" : "?"}limit=100&offset=${items.length}`);
        if (!r || !r.items || !r.items.length) break;
        first = first || r; total = r.total ?? items.length + r.items.length; items = items.concat(r.items);
        delete out[`${base}${base.includes("?") ? "&" : "?"}limit=100&offset=${items.length - r.items.length}`];
      }
      if (first) out[base] = { ...first, items: items.slice(0, cap), returned: Math.min(items.length, cap), offset: 0 };
      return out[base];
    };
    const cands = await all(`/snapshots/${e}/candidates`, MAX_CANDIDATES);
    await get(`/snapshots/${e}/candidates?sort=potential&limit=8`);
    await all(`/snapshots/${e}/events`, MAX_EVENTS);
    const rel = out[`/snapshots/${e}?limit=1`] || {};
    const extra = [...(rel.release || []), ...Object.values(rel.watchlist || {})];
    const seen = new Set(); const list = [...extra, ...((cands && cands.items) || [])].filter((c) => !seen.has(c.id) && seen.add(c.id)).slice(0, MAX_DOSSIERS);
    await pool(list.flatMap((c) => {
      const cid = encodeURIComponent(c.id);
      return [() => get(`/snapshots/${e}/candidates/${cid}/dossier`), () => get(`/snapshots/${e}/candidates/${cid}/dossier?format=md`)];
    }));
  }
  const blob = new Blob([JSON.stringify(out)], { type: "application/json" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "fixtures.json" });
  document.body.appendChild(a); a.click(); a.remove();
  console.log("готово:", Object.keys(out).length, "ответов");
})();
