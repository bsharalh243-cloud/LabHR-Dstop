#!/usr/bin/env python3
"""نقطة تشغيل «نظام شؤون أفراد المعمل» محلياً في المتصفح (دون إنترنت وبدون مكتبات خارجية)."""

from __future__ import annotations

import datetime
import json
import os
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.parse
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent
DATA_DIR = ROOT_DIR / "data"
BACKUPS_DIR = DATA_DIR / "backups"
MIRROR_FILE = DATA_DIR / "LabHR_DB.db.json"
ACCESS_DB_FILE = DATA_DIR / "LabHR_DB.accdb"
MAX_BODY_BYTES = 25 * 1024 * 1024
MAX_BACKUPS_KEEP = 25

MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".htm": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".otf": "font/otf",
    ".txt": "text/plain; charset=utf-8",
    ".xml": "application/xml; charset=utf-8",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".pdf": "application/pdf",
}

_STATE_LOCK = threading.Lock()
_LAST_AUTO_BACKUP_TS = 0.0
_LAST_BACKUP_NAME: str | None = None


def resolve_web_root() -> Path:
    candidates = [
        ROOT_DIR / "windows-offline" / "web-app",
        ROOT_DIR / "dist",
        ROOT_DIR / "web-app",
    ]
    for candidate in candidates:
        if (candidate / "index.html").is_file():
            return candidate.resolve()
    raise FileNotFoundError(
        "لم يتم العثور على windows-offline/web-app/index.html أو dist/index.html."
    )


def ensure_data_dirs() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    BACKUPS_DIR.mkdir(parents=True, exist_ok=True)


def list_disk_backups() -> list[dict[str, Any]]:
    ensure_data_dirs()
    items: list[dict[str, Any]] = []
    for entry in sorted(
        BACKUPS_DIR.iterdir(),
        key=lambda p: p.stat().st_mtime if p.is_file() else 0,
        reverse=True,
    ):
        if not entry.is_file() or entry.suffix.lower() not in {".json", ".accdb"}:
            continue
        st = entry.stat()
        items.append(
            {
                "name": entry.name,
                "kind": "accdb" if entry.suffix.lower() == ".accdb" else "json",
                "sizeKb": round(st.st_size / 1024.0, 1),
                "modifiedAt": datetime.datetime.fromtimestamp(st.st_mtime).strftime(
                    "%Y-%m-%d %H:%M:%S"
                ),
            }
        )
        if len(items) >= 30:
            break
    return items


def create_disk_backup() -> dict[str, Any]:
    global _LAST_BACKUP_NAME, _LAST_AUTO_BACKUP_TS
    ensure_data_dirs()
    if not MIRROR_FILE.is_file():
        return {"ok": False, "file": None, "sizeKb": 0}
    stamp = datetime.datetime.now().strftime("%Y-%m-%d_%H-%M-%S")
    dest = BACKUPS_DIR / f"LabHR_DB_{stamp}.json"
    shutil.copy2(MIRROR_FILE, dest)
    _LAST_BACKUP_NAME = dest.name
    _LAST_AUTO_BACKUP_TS = time.time()

    # Keep only the latest MAX_BACKUPS_KEEP backups
    backups = sorted(
        [p for p in BACKUPS_DIR.iterdir() if p.is_file() and p.suffix.lower() == ".json"],
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    )
    for old in backups[MAX_BACKUPS_KEEP:]:
        try:
            old.unlink()
        except OSError:
            pass

    return {
        "ok": True,
        "file": dest.name,
        "sizeKb": round(dest.stat().st_size / 1024.0, 1),
    }


def maybe_auto_backup() -> None:
    if MIRROR_FILE.is_file() and (time.time() - _LAST_AUTO_BACKUP_TS) >= 600:
        try:
            create_disk_backup()
        except OSError:
            pass


def read_mirror_state() -> dict[str, Any]:
    if not MIRROR_FILE.is_file():
        return {"found": False, "version": 0, "updatedAt": None, "db": None}
    try:
        raw = json.loads(MIRROR_FILE.read_text(encoding="utf-8"))
        if isinstance(raw, dict) and raw.get("db") is not None:
            return {
                "found": True,
                "version": int(raw.get("version") or 1),
                "updatedAt": raw.get("updatedAt"),
                "db": raw.get("db"),
            }
    except (OSError, ValueError, TypeError):
        pass
    return {"found": False, "version": 0, "updatedAt": None, "db": None}


def write_mirror_atomic(payload: dict[str, Any]) -> None:
    ensure_data_dirs()
    tmp_path = DATA_DIR / "LabHR_DB.db.json.tmp"
    content = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    tmp_path.write_text(content, encoding="utf-8")
    os.replace(tmp_path, MIRROR_FILE)


def build_status() -> dict[str, Any]:
    state = read_mirror_state()
    backups = list_disk_backups()
    db_exists = ACCESS_DB_FILE.is_file()
    db_size_kb = round(ACCESS_DB_FILE.stat().st_size / 1024.0, 1) if db_exists else 0
    return {
        "available": True,
        "mode": "file",
        "engine": "Python Local Disk Storage",
        "dbPath": str(ACCESS_DB_FILE),
        "dbExists": db_exists,
        "dbSizeKb": db_size_kb,
        "fileMirrorPath": str(MIRROR_FILE),
        "updatedAt": state["updatedAt"],
        "version": state["version"],
        "tablesCount": 0,
        "queriesCount": 0,
        "lastBackupFile": backups[0]["name"] if backups else _LAST_BACKUP_NAME,
        "backupsCount": len(backups),
        "error": "",
    }


def make_handler(web_root: Path, active_port: int, active_host: str):
    root_prefix = str(web_root) + os.sep

    class LabHRHandler(BaseHTTPRequestHandler):
        def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
            # Keep terminal output clean during normal browsing
            return

        def _send_bytes(
            self,
            status_code: int,
            data: bytes,
            content_type: str,
            cache_control: str = "no-cache",
            extra_headers: dict[str, str] | None = None,
        ) -> None:
            self.send_response(status_code)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", cache_control)
            self.send_header("X-Content-Type-Options", "nosniff")
            if extra_headers:
                for k, v in extra_headers.items():
                    self.send_header(k, v)
            self.end_headers()
            self.wfile.write(data)

        def _send_json(self, status_code: int, obj: dict[str, Any]) -> None:
            raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
            self._send_bytes(
                status_code,
                raw,
                "application/json; charset=utf-8",
                cache_control="no-store",
            )

        def _same_origin_ok(self) -> bool:
            origin = self.headers.get("Origin")
            if not origin:
                return True
            allowed = {
                f"http://127.0.0.1:{active_port}",
                f"http://localhost:{active_port}",
                f"http://{active_host}:{active_port}",
            }
            return origin in allowed

        def _read_json_body(self) -> dict[str, Any]:
            length_str = self.headers.get("Content-Length", "0")
            try:
                length = int(length_str)
            except ValueError:
                raise ValueError("Invalid Content-Length.")
            if length < 0 or length > MAX_BODY_BYTES:
                raise ValueError("Request body exceeds 25 MB limit.")
            raw = self.rfile.read(length) if length > 0 else b"{}"
            parsed = json.loads(raw.decode("utf-8"))
            if not isinstance(parsed, dict):
                raise ValueError("Expected JSON object.")
            return parsed

        def _handle_api(self, route: str, method: str) -> None:
            if not self._same_origin_ok():
                self._send_json(403, {"ok": False, "error": "Origin not allowed."})
                return

            if route == "/api/access/status" and method == "GET":
                self._send_json(200, build_status())
                return

            if route == "/api/access/state" and method == "GET":
                with _STATE_LOCK:
                    state = read_mirror_state()
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "source": "file" if state["found"] else "browser",
                        "found": state["found"],
                        "version": state["version"],
                        "updatedAt": state["updatedAt"],
                        "db": state["db"],
                    },
                )
                return

            if route == "/api/access/state" and method == "POST":
                try:
                    parsed = self._read_json_body()
                except (ValueError, UnicodeDecodeError) as exc:
                    self._send_json(400, {"ok": False, "error": str(exc)})
                    return
                if parsed.get("db") is None:
                    self._send_json(400, {"ok": False, "error": "Missing db payload."})
                    return

                version = int(parsed.get("version") or 1)
                updated_at = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
                backup_file = _LAST_BACKUP_NAME
                with _STATE_LOCK:
                    write_mirror_atomic(
                        {"version": version, "updatedAt": updated_at, "db": parsed["db"]}
                    )
                    if parsed.get("createBackup") is True or (
                        time.time() - _LAST_AUTO_BACKUP_TS >= 600
                    ):
                        bk = create_disk_backup()
                        backup_file = bk.get("file")

                self._send_json(
                    200,
                    {
                        "ok": True,
                        "mode": "file",
                        "dbPath": str(MIRROR_FILE),
                        "updatedAt": updated_at,
                        "version": version,
                        "backupFile": backup_file,
                        "error": "",
                    },
                )
                return

            if route == "/api/access/backup" and method == "POST":
                with _STATE_LOCK:
                    bk = create_disk_backup()
                self._send_json(200, bk)
                return

            if route == "/api/access/backups" and method == "GET":
                self._send_json(200, {"ok": True, "backups": list_disk_backups()})
                return

            if route == "/api/access/open-folder" and method == "POST":
                ensure_data_dirs()
                if sys.platform.startswith("win"):
                    subprocess.Popen(["explorer.exe", str(DATA_DIR)])
                elif sys.platform == "darwin":
                    subprocess.Popen(["open", str(DATA_DIR)])
                else:
                    subprocess.Popen(["xdg-open", str(DATA_DIR)])
                self._send_json(200, {"ok": True})
                return

            if route == "/api/access/download-db" and method == "GET":
                if ACCESS_DB_FILE.is_file():
                    data = ACCESS_DB_FILE.read_bytes()
                    self._send_bytes(
                        200,
                        data,
                        "application/octet-stream",
                        cache_control="no-store",
                        extra_headers={
                            "Content-Disposition": 'attachment; filename="LabHR_DB.accdb"'
                        },
                    )
                    return
                self._send_json(
                    404, {"ok": False, "error": "Database file not created yet."}
                )
                return

            if route == "/api/access/sync-relational" and method == "POST":
                self._send_json(
                    200,
                    {
                        "ok": False,
                        "tablesCreated": 0,
                        "tablesSynced": 0,
                        "rowsInserted": 0,
                        "queriesCreated": 0,
                        "constraintsApplied": 0,
                        "warnings": [],
                        "error": "للمزامنة المباشرة مع ملف LabHR_DB.accdb على Windows شغّل عبر Start-LabHR-Offline.bat.",
                    },
                )
                return

            self._send_json(404, {"ok": False, "error": "Unknown API endpoint."})

        def _serve_static(self, route: str) -> None:
            rel = urllib.parse.unquote(route).lstrip("/")
            if not rel:
                rel = "index.html"
            candidate = Path(os.path.realpath(web_root / rel))
            if not (str(candidate) == str(web_root) or str(candidate).startswith(root_prefix)):
                self._send_bytes(403, b"Forbidden", "text/plain; charset=utf-8")
                return

            if not candidate.is_file():
                if not candidate.suffix:
                    candidate = web_root / "index.html"
                else:
                    self._send_bytes(404, b"Not found", "text/plain; charset=utf-8")
                    return

            ext = candidate.suffix.lower()
            content_type = MIME_TYPES.get(ext, "application/octet-stream")
            self._send_bytes(200, candidate.read_bytes(), content_type)

        def do_GET(self) -> None:  # noqa: N802
            route = urllib.parse.urlsplit(self.path).path
            if route.startswith("/api/access/"):
                self._handle_api(route, "GET")
            else:
                self._serve_static(route)

        def do_POST(self) -> None:  # noqa: N802
            route = urllib.parse.urlsplit(self.path).path
            if route.startswith("/api/access/"):
                self._handle_api(route, "POST")
            else:
                self._send_json(404, {"ok": False, "error": "Not found."})

    return LabHRHandler


def pick_available_port(host: str, preferred: int) -> int:
    for port in [preferred] + [p for p in range(preferred + 1, preferred + 25)]:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                sock.bind((host, port))
                return port
            except OSError:
                continue
    raise RuntimeError(f"لا يوجد منفذ متاح ابتداءً من {preferred}.")


def main() -> None:
    web_root = resolve_web_root()
    ensure_data_dirs()
    maybe_auto_backup()

    host = os.environ.get("HOST", "127.0.0.1")
    preferred_port = int(os.environ.get("PORT", "8000"))
    port = pick_available_port(host, preferred_port)
    display_host = "127.0.0.1" if host in {"0.0.0.0", "::"} else host
    url = f"http://{display_host}:{port}/"

    server = ThreadingHTTPServer((host, port), make_handler(web_root, port, host))
    print("=" * 64)
    print("  نظام شؤون أفراد المعمل — تشغيل محلي في المتصفح (بدون إنترنت)")
    print(f"  الرابط   : {url}")
    print(f"  الملفات  : {web_root}")
    print(f"  البيانات : {MIRROR_FILE}")
    print("  أبقِ هذه النافذة مفتوحة أثناء العمل — للإغلاق اضغط Ctrl+C")
    print("=" * 64)

    if os.environ.get("NO_BROWSER", "0") != "1":
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nتم إيقاف الخادم المحلي بنجاح.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
