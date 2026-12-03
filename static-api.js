// Статический режим: вместо сервера читает fixtures.json (работает на GitHub Pages).
// Подключается до app.js и перехватывает запросы к /api/v1/radar.
(() => {
  const API = "/api/v1/radar";
  const realFetch = window.fetch.bind(window);
  let fixP = null;
  const base = document.currentScript.src.replace(/static\/static-api\.js.*$/, "");
  const load = () => fixP || (fixP = realFetch(base + "fixtures.json").then((r) => { if (!r.ok) throw new Error("fixtures.json не найден"); return r.json(); }));
  const resp = (code, body) => new Response(JSON.stringify(body), { status: code, headers: { "Content-Type": "application/json" } });
  const page = (data, query) => {
    const p = new URLSearchParams(query); let items = data.items;
    if (p.get("q")) { const q = p.get("q").toLowerCase(); items = items.filter((i) => JSON.stringify(i).toLowerCase().includes(q)); }
    const off = Number(p.get("offset") || 0), lim = Number(p.get("limit") || items.length);
    return { ...data, items: items.slice(off, off + lim), total: items.length, returned: items.slice(off, off + lim).length, offset: off };
  };
  const synth = (FIX, path) => {
    const snap = path.split("/candidates")[0], pool = {};
    for (const [k, v] of Object.entries(FIX)) {
      if (!k.startsWith(snap)) continue;
      if (k.includes("/candidates") && v && Array.isArray(v.items)) v.items.forEach((c) => { pool[c.id] = c; });
      else if (k.endsWith("limit=1") && v) [...(v.release || []), ...Object.values(v.watchlist || {})].forEach((c) => { pool[c.id] = c; });
    }
    const items = Object.values(pool).sort((a, b) => (b.priority || 0) - (a.priority || 0));
    return items.length ? { total: items.length, items } : null;
  };
  window.fetch = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input.url;
    if (!url.startsWith(API)) return realFetch(input, init);
    const FIX = await load();
    const [path, query = ""] = url.slice(API.length).split("?");
    if ((init.method || "GET") !== "GET")
      return path === "/feedback" ? resp(200, { ok: true }) : resp(501, { detail: "В тестовой копии недоступно: нужен серверный код расчёта" });
    if (path === "/snapshots" && Array.isArray(FIX["/snapshots"])) {
      const have = new Set(Object.keys(FIX).filter((k) => k.startsWith("/snapshots/")).map((k) => k.split("/")[2].split("?")[0]));
      return resp(200, FIX["/snapshots"].filter((x) => have.has(x.id)).length ? FIX["/snapshots"].filter((x) => have.has(x.id)) : FIX["/snapshots"]);
    }
    const exact = path + (query ? "?" + query : "");
    if (exact in FIX) return resp(200, FIX[exact]);
    if (path in FIX) { const d = FIX[path]; return resp(200, d && Array.isArray(d.items) ? page(d, query) : d); }
    if (path.endsWith("/candidates") && path.startsWith("/snapshots/")) { const d = synth(FIX, path); if (d) return resp(200, page(d, query)); }
    return resp(404, { detail: "Нет в тестовых данных: " + path });
  };
})();
