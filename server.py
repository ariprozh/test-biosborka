#!/usr/bin/env python3
"""Тестовый сервер радара: отдаёт фронтенд и повторяет ответы /api/v1/radar из fixtures.json.
Запуск: python3 server.py [порт]   (по умолчанию 8080), затем http://localhost:8080/
Зависимостей нет, нужен только Python 3.8+."""
import json, mimetypes, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, parse_qsl, unquote

ROOT = Path(__file__).parent
API = "/api/v1/radar"
FIX = {}
fx = ROOT / "fixtures.json"
if fx.exists():
    FIX = json.loads(fx.read_text(encoding="utf-8"))
    print(f"fixtures.json: {len(FIX)} ответов")
else:
    print("fixtures.json не найден: сначала снимите данные скриптом capture.js (см. README.md)")

def synth_candidates(path):
    """Если список кандидатов не снят, собираем его из выпуска, списка наблюдения и топа по потенциалу."""
    snap = path.split("/candidates")[0]
    pool = {}
    for k, v in FIX.items():
        if k.startswith(snap) and "/candidates" in k and isinstance(v, dict) and isinstance(v.get("items"), list):
            for c in v["items"]: pool[c["id"]] = c
        elif k.startswith(snap) and k.endswith("limit=1") and isinstance(v, dict):
            for c in v.get("release", []) + list(v.get("watchlist", {}).values()): pool[c["id"]] = c
    items = sorted(pool.values(), key=lambda c: -(c.get("priority") or 0))
    return {"total": len(items), "items": items} if items else None

def lookup(path, query):
    if path == "/snapshots" and isinstance(FIX.get("/snapshots"), list):
        have = {k.split("/")[2].split("?")[0] for k in FIX if k.startswith("/snapshots/")}
        return [x for x in FIX["/snapshots"] if x["id"] in have] or FIX["/snapshots"]
    """Точный ключ 'путь?запрос' -> ключ без запроса. Для списков применяем limit/offset/q."""
    keys = [path + ("?" + query if query else ""), path]
    for k in keys:
        if k in FIX:
            data = FIX[k]
            if k == path and isinstance(data, dict) and isinstance(data.get("items"), list):
                p = dict(parse_qsl(query))
                items = data["items"]
                if p.get("q"):
                    q = p["q"].lower()
                    items = [i for i in items if q in json.dumps(i, ensure_ascii=False).lower()]
                off, lim = int(p.get("offset", 0) or 0), int(p.get("limit", len(items)) or len(items))
                data = {**data, "items": items[off:off + lim], "total": len(items)}
            return data
    if path.endswith("/candidates") and path.startswith("/snapshots/"):
        data = synth_candidates(path)
        if data:
            p = dict(parse_qsl(query)); items = data["items"]
            off, lim = int(p.get("offset", 0) or 0), int(p.get("limit", len(items)) or len(items))
            return {**data, "items": items[off:off + lim], "returned": len(items[off:off + lim]), "offset": off}
    return None

class H(BaseHTTPRequestHandler):
    def _send(self, code, body, ctype="application/json; charset=utf-8"):
        b = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(b)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        u = urlsplit(self.path)
        path = unquote(u.path)
        if path.startswith(API):
            data = lookup(path[len(API):], u.query)
            if data is None:
                return self._send(404, {"detail": "Нет в тестовых данных: " + path[len(API):]})
            return self._send(200, data)
        rel = "index.html" if path in ("/", "") else path.lstrip("/")
        f = (ROOT / rel).resolve()
        if ROOT not in f.parents or not f.is_file():
            return self._send(404, {"detail": "not found"})
        ctype = mimetypes.guess_type(f.name)[0] or "application/octet-stream"
        self._send(200, f.read_bytes(), ctype + ("; charset=utf-8" if ctype.startswith("text") or ctype.endswith("javascript") else ""))

    def do_POST(self):
        n = int(self.headers.get("Content-Length") or 0)
        self.rfile.read(n)
        if urlsplit(self.path).path == API + "/feedback":
            return self._send(200, {"ok": True})
        self._send(501, {"detail": "В тестовой копии недоступно: нужен серверный код расчёта (запуск среза, пересчёт, шкала, фармакоэкономика)"})

    def log_message(self, fmt, *a):
        print("%s %s" % (self.command, self.path))

if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    print(f"http://localhost:{port}/")
    ThreadingHTTPServer(("127.0.0.1", port), H).serve_forever()
