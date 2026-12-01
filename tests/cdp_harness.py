"""Headless Microsoft Edge CDP harness + resilient opaque-box UI driver for Trivial."""

from __future__ import annotations

import asyncio
import atexit
import ctypes
from ctypes import wintypes
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import tempfile
import threading
import time
from typing import Any
import urllib.request

from tornado.websocket import websocket_connect

from course_loader import (
    WORKSPACE_ROOT,
    resolve_card_text,
    resolve_localized,
)

EDGE_EXE = Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")
CDN_HOSTS = ("cdn.jsdelivr.net", "unpkg.com", "cdn.tailwindcss.com")


class PreflightError(RuntimeError):
    """Raised when environment prerequisites (Edge binary or CDN DNS) are unavailable."""


class _QuietHTTPHandler(SimpleHTTPRequestHandler):
    def _maybe_empty_favicon(self) -> bool:
        if self.path.split("?", 1)[0] == "/favicon.ico":
            fav = Path(self.directory) / "favicon.ico"
            if not fav.exists():
                self.send_response(204)
                self.end_headers()
                return True
        return False

    def do_GET(self) -> None:
        if self._maybe_empty_favicon():
            return
        super().do_GET()

    def do_HEAD(self) -> None:
        if self._maybe_empty_favicon():
            return
        super().do_HEAD()

    def log_message(self, format: str, *args: Any) -> None:
        pass


class _QuietThreadingHTTPServer(ThreadingHTTPServer):
    daemon_threads = True

    def handle_error(self, request: Any, client_address: Any) -> None:
        # Ignore benign client disconnects (ConnectionResetError / BrokenPipeError) when Edge navigates/closes
        exc = sys_exc_info()
        if exc is not None and isinstance(exc[1], (ConnectionResetError, BrokenPipeError, ConnectionAbortedError)):
            return
        super().handle_error(request, client_address)


def sys_exc_info() -> Any:
    import sys
    return sys.exc_info()


# --- Win32 Job Object helpers (ensure zero zombie child processes) ---
_JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE = 0x2000
_JOB_OBJECT_EXTENDED_LIMIT_INFO = 9


class _IO_COUNTERS(ctypes.Structure):
    _fields_ = [
        ("ReadOperationCount", ctypes.c_uint64),
        ("WriteOperationCount", ctypes.c_uint64),
        ("OtherOperationCount", ctypes.c_uint64),
        ("ReadTransferCount", ctypes.c_uint64),
        ("WriteTransferCount", ctypes.c_uint64),
        ("OtherTransferCount", ctypes.c_uint64),
    ]


class _JOBOBJECT_BASIC_LIMIT_INFORMATION(ctypes.Structure):
    _fields_ = [
        ("PerProcessUserTimeLimit", ctypes.c_int64),
        ("PerJobUserTimeLimit", ctypes.c_int64),
        ("LimitFlags", wintypes.DWORD),
        ("MinimumWorkingSetSize", ctypes.c_size_t),
        ("MaximumWorkingSetSize", ctypes.c_size_t),
        ("ActiveProcessLimit", wintypes.DWORD),
        ("Affinity", ctypes.c_size_t),
        ("PriorityClass", wintypes.DWORD),
        ("SchedulingClass", wintypes.DWORD),
    ]


class _JOBOBJECT_EXTENDED_LIMIT_INFORMATION(ctypes.Structure):
    _fields_ = [
        ("BasicLimitInformation", _JOBOBJECT_BASIC_LIMIT_INFORMATION),
        ("IoInfo", _IO_COUNTERS),
        ("ProcessMemoryLimit", ctypes.c_size_t),
        ("JobMemoryLimit", ctypes.c_size_t),
        ("PeakProcessMemoryUsed", ctypes.c_size_t),
        ("PeakJobMemoryUsed", ctypes.c_size_t),
    ]


def _create_kill_on_close_job(pid: int) -> int | None:
    if os.name != "nt":
        return None
    try:
        kernel32 = ctypes.windll.kernel32
        job = kernel32.CreateJobObjectW(None, None)
        if not job:
            return None
        info = _JOBOBJECT_EXTENDED_LIMIT_INFORMATION()
        info.BasicLimitInformation.LimitFlags = _JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        ok = kernel32.SetInformationJobObject(
            job,
            _JOB_OBJECT_EXTENDED_LIMIT_INFO,
            ctypes.byref(info),
            ctypes.sizeof(info),
        )
        if not ok:
            kernel32.CloseHandle(job)
            return None
        PROCESS_SET_QUOTA = 0x0100
        PROCESS_TERMINATE = 0x0001
        h_proc = kernel32.OpenProcess(PROCESS_SET_QUOTA | PROCESS_TERMINATE, False, pid)
        if not h_proc:
            kernel32.CloseHandle(job)
            return None
        try:
            assigned = kernel32.AssignProcessToJobObject(job, h_proc)
            if not assigned:
                kernel32.CloseHandle(job)
                return None
        finally:
            kernel32.CloseHandle(h_proc)
        return int(job)
    except Exception:
        return None


def _close_handle(handle: int | None) -> None:
    if handle and os.name == "nt":
        try:
            ctypes.windll.kernel32.CloseHandle(wintypes.HANDLE(handle))
        except Exception:
            pass


def preflight_check() -> None:
    """Verify Edge executable and CDN DNS resolution before spawning browser."""
    if not EDGE_EXE.exists():
        raise PreflightError(f"Microsoft Edge executable not found at {EDGE_EXE}")
    for host in CDN_HOSTS:
        try:
            socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
        except OSError as exc:
            raise PreflightError(
                f"DNS preflight failed for CDN host '{host}': {exc}. "
                "If running in a network-blocked sandbox, re-run with BypassSandbox / network access."
            ) from exc


def _normalize_plain(text: str) -> str:
    """Normalize plain text for resilient matching when math markers differ."""
    s = re.sub(r"\$\$|\$", "", text or "")
    s = re.sub(r"\\[A-Za-z]+", "", s)
    s = re.sub(r"[{}\s]+", "", s)
    return s.lower()


class EdgeBrowserSession:
    """Synchronous wrapper over headless Microsoft Edge + tornado.websocket CDP."""

    def __init__(self, workspace_root: Path = WORKSPACE_ROOT) -> None:
        self.workspace_root = Path(workspace_root)
        self._httpd: ThreadingHTTPServer | None = None
        self._http_thread: threading.Thread | None = None
        self._http_port: int | None = None
        self._tmp_dir: str | None = None
        self._proc: subprocess.Popen[bytes] | None = None
        self._job_handle: int | None = None
        self._loop: asyncio.AbstractEventLoop | None = None
        self._ws: Any = None
        self._msg_id = 0
        self.console_errors: list[str] = []
        self.console_warnings: list[str] = []
        self.exceptions: list[str] = []
        self.failed_requests: list[dict[str, Any]] = []
        self._closed = False

    def __enter__(self) -> "EdgeBrowserSession":
        self.start()
        return self

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        self.close()

    @property
    def base_url(self) -> str:
        if not self._http_port:
            raise RuntimeError("HTTP server not started")
        return f"http://127.0.0.1:{self._http_port}/index.html"

    def start(self) -> None:
        preflight_check()

        handler = partial(_QuietHTTPHandler, directory=str(self.workspace_root))
        self._httpd = _QuietThreadingHTTPServer(("127.0.0.1", 0), handler)
        self._http_port = int(self._httpd.server_address[1])
        self._http_thread = threading.Thread(target=self._httpd.serve_forever, daemon=True)
        self._http_thread.start()

        self._tmp_dir = tempfile.mkdtemp(prefix="trivial_e2e_edge_")
        cmd = [
            str(EDGE_EXE),
            "--headless=new",
            "--no-sandbox",
            "--disable-gpu",
            "--disable-extensions",
            "--disable-background-networking",
            "--no-first-run",
            "--no-default-browser-check",
            "--remote-debugging-port=0",
            f"--user-data-dir={self._tmp_dir}",
            "about:blank",
        ]
        try:
            self._proc = subprocess.Popen(
                cmd,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            self._job_handle = _create_kill_on_close_job(self._proc.pid)
            atexit.register(self.close)

            cdp_port = self._wait_for_devtools_port(timeout=12.0)
            ws_url = self._get_page_ws_url(cdp_port, timeout=10.0)

            self._loop = asyncio.new_event_loop()
            self._loop.run_until_complete(self._connect_ws(ws_url))
            self.send_cdp("Runtime.enable")
            self.send_cdp("Page.enable")
            self.send_cdp("Network.enable")
            self.send_cdp("Log.enable")
        except Exception:
            self.close()
            raise

    def _wait_for_devtools_port(self, timeout: float = 12.0) -> int:
        assert self._tmp_dir is not None
        assert self._proc is not None
        port_file = Path(self._tmp_dir) / "DevToolsActivePort"
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            if self._proc.poll() is not None:
                raise RuntimeError(f"Edge exited prematurely with code {self._proc.returncode}")
            if port_file.exists():
                try:
                    content = port_file.read_text(encoding="utf-8", errors="ignore").strip()
                    lines = [ln.strip() for ln in content.splitlines() if ln.strip()]
                    if lines and lines[0].isdigit():
                        return int(lines[0])
                except OSError:
                    pass
            time.sleep(0.05)
        raise TimeoutError("Timed out waiting for Edge DevToolsActivePort")

    def _get_page_ws_url(self, cdp_port: int, timeout: float = 10.0) -> str:
        deadline = time.monotonic() + timeout
        last_err: Exception | None = None
        while time.monotonic() < deadline:
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{cdp_port}/json/list", timeout=2.0) as resp:
                    targets = json.loads(resp.read().decode("utf-8"))
                for t in targets:
                    if t.get("type") == "page" and t.get("webSocketDebuggerUrl"):
                        return str(t["webSocketDebuggerUrl"])
            except Exception as exc:
                last_err = exc
            time.sleep(0.05)
        raise TimeoutError(f"Timed out waiting for CDP page target: {last_err}")

    async def _connect_ws(self, ws_url: str) -> None:
        self._ws = await websocket_connect(ws_url, max_message_size=50 * 1024 * 1024)

    def _handle_cdp_event(self, msg: dict[str, Any]) -> None:
        method = msg.get("method", "")
        params = msg.get("params", {})
        if method == "Runtime.consoleAPICalled":
            ctype = params.get("type")
            args = params.get("args", [])
            parts = []
            for a in args:
                if "value" in a:
                    parts.append(str(a["value"]))
                elif "description" in a:
                    parts.append(str(a["description"]))
                else:
                    parts.append(str(a.get("type", "")))
            text = " ".join(parts)
            if ctype == "error":
                self.console_errors.append(text)
            elif ctype == "warning":
                self.console_warnings.append(text)
        elif method == "Runtime.exceptionThrown":
            details = params.get("exceptionDetails", {})
            exc_obj = details.get("exception", {})
            desc = exc_obj.get("description") or details.get("text") or json.dumps(details)
            self.exceptions.append(str(desc))
        elif method == "Log.entryAdded":
            entry = params.get("entry", {})
            if entry.get("level") == "error":
                text = entry.get("text") or ""
                url = entry.get("url") or ""
                self.console_errors.append(f"[Log] {text} ({url})" if url else f"[Log] {text}")
        elif method == "Network.responseReceived":
            resp = params.get("response", {})
            status = resp.get("status", 200)
            if isinstance(status, int) and status >= 400:
                self.failed_requests.append({
                    "requestId": params.get("requestId"),
                    "type": params.get("type"),
                    "status": status,
                    "url": resp.get("url"),
                })
        elif method == "Network.loadingFailed":
            if not params.get("canceled", False):
                self.failed_requests.append({
                    "requestId": params.get("requestId"),
                    "type": params.get("type"),
                    "errorText": params.get("errorText"),
                })

    async def _send_cdp_async(self, method: str, params: dict[str, Any] | None = None, timeout: float = 20.0) -> dict[str, Any]:
        if self._ws is None:
            raise RuntimeError("CDP WebSocket is not connected")
        self._msg_id += 1
        req_id = self._msg_id
        await self._ws.write_message(json.dumps({"id": req_id, "method": method, "params": params or {}}))
        deadline = time.monotonic() + timeout
        while True:
            rem = deadline - time.monotonic()
            if rem <= 0:
                raise TimeoutError(f"CDP timeout waiting for {method} (id={req_id})")
            raw = await asyncio.wait_for(self._ws.read_message(), timeout=rem)
            if raw is None:
                raise RuntimeError(f"CDP WebSocket closed while waiting for {method}")
            msg = json.loads(raw)
            if "method" in msg:
                self._handle_cdp_event(msg)
                continue
            if msg.get("id") == req_id:
                if "error" in msg:
                    raise RuntimeError(f"CDP error on {method}: {msg['error']}")
                return msg.get("result", {})

    def send_cdp(self, method: str, params: dict[str, Any] | None = None, timeout: float = 20.0) -> dict[str, Any]:
        assert self._loop is not None
        return self._loop.run_until_complete(self._send_cdp_async(method, params, timeout=timeout))

    def drain_events(self, wait_s: float = 0.05) -> None:
        """Pump any queued CDP notifications without failing on idle timeout."""
        if self._ws is None or self._loop is None:
            return

        async def _drain() -> None:
            deadline = time.monotonic() + wait_s
            while True:
                rem = deadline - time.monotonic()
                if rem <= 0:
                    break
                try:
                    raw = await asyncio.wait_for(self._ws.read_message(), timeout=rem)
                except asyncio.TimeoutError:
                    break
                if raw is None:
                    break
                msg = json.loads(raw)
                if "method" in msg:
                    self._handle_cdp_event(msg)

        self._loop.run_until_complete(_drain())

    def eval_js(self, expr: str, timeout: float = 15.0) -> Any:
        res = self.send_cdp(
            "Runtime.evaluate",
            {
                "expression": f"(() => {{ {expr} }})()",
                "returnByValue": True,
                "awaitPromise": True,
            },
            timeout=timeout,
        )
        if "exceptionDetails" in res:
            details = res["exceptionDetails"]
            desc = details.get("exception", {}).get("description") or details.get("text") or str(details)
            raise RuntimeError(f"JS evaluation error: {desc}")
        return res.get("result", {}).get("value")

    def wait_until(self, js_expr: str, timeout: float = 15.0, desc: str = "predicate") -> Any:
        deadline = time.monotonic() + timeout
        last_val = None
        while time.monotonic() < deadline:
            last_val = self.eval_js(js_expr)
            if last_val:
                return last_val
            time.sleep(0.05)
        raise TimeoutError(f"Timed out after {timeout:.1f}s waiting for {desc} (last={last_val!r})")

    def clear_captured_errors(self) -> None:
        self.console_errors.clear()
        self.console_warnings.clear()
        self.exceptions.clear()
        self.failed_requests.clear()

    def wait_for_app_ready(self, timeout: float = 25.0) -> dict[str, Any]:
        self.wait_until(
            """
            const root = document.getElementById('root');
            return Boolean(
              document.readyState === 'complete' &&
              root && root.children.length > 0 &&
              typeof window.React !== 'undefined' &&
              typeof window.ReactDOM !== 'undefined' &&
              typeof window.Babel !== 'undefined' &&
              typeof window.katex !== 'undefined' &&
              document.querySelectorAll('.math-card').length > 0
            );
            """,
            timeout=timeout,
            desc="Trivial app mount & KaTeX render",
        )
        return self.eval_js(
            """
            const root = document.getElementById('root');
            return {
              readyState: document.readyState,
              rootChildren: root ? root.children.length : 0,
              katexCount: document.querySelectorAll('.katex').length,
              katexErrorCount: document.querySelectorAll('.katex-error').length,
              katexFallbackCount: document.querySelectorAll('code.font-mono.text-amber-300').length,
              mathCards: document.querySelectorAll('.math-card').length,
              hasReact: typeof window.React !== 'undefined',
              hasReactDOM: typeof window.ReactDOM !== 'undefined',
              babelVersion: window.Babel ? window.Babel.version : null,
              hasKatex: typeof window.katex !== 'undefined',
              title: document.title
            };
            """
        )

    def new_clean_session(self, timeout: float = 25.0) -> dict[str, Any]:
        """Reset browser storage cleanly and load index.html fresh."""
        self.clear_captured_errors()
        # Navigate first if currently at about:blank (localStorage requires http origin)
        cur_href = self.eval_js("return window.location.href;")
        if not isinstance(cur_href, str) or not cur_href.startswith("http://127.0.0.1:"):
            self.send_cdp("Page.navigate", {"url": self.base_url})
            self.wait_for_app_ready(timeout=timeout)
        self.eval_js("localStorage.clear();")
        self.clear_captured_errors()
        self.send_cdp("Page.navigate", {"url": self.base_url})
        info = self.wait_for_app_ready(timeout=timeout)
        self.drain_events(0.05)
        return info

    def reload_keeping_storage(self, timeout: float = 25.0) -> dict[str, Any]:
        self.send_cdp("Page.reload", {"ignoreCache": False})
        info = self.wait_for_app_ready(timeout=timeout)
        self.drain_events(0.05)
        return info

    def get_local_storage_state(self, course_id: str) -> dict[str, Any]:
        return self.eval_js(
            f"""
            const cid = {json.dumps(course_id)};
            const raw = localStorage.getItem(cid);
            return {{
              activeCourse: localStorage.getItem('trivial_active_course'),
              progress: raw ? JSON.parse(raw) : null
            }};
            """
        )

    def assert_katex_clean(self, context: str = "") -> dict[str, int]:
        stats = self.eval_js(
            """
            return {
              katex: document.querySelectorAll('.katex').length,
              katexError: document.querySelectorAll('.katex-error').length,
              fallbackCode: document.querySelectorAll('code.font-mono.text-amber-300').length
            };
            """
        )
        prefix = f"[{context}] " if context else ""
        if stats["katex"] <= 0:
            raise AssertionError(f"{prefix}Expected .katex elements > 0, got {stats}")
        if stats["katexError"] != 0:
            raise AssertionError(f"{prefix}Found {stats['katexError']} .katex-error nodes")
        if stats["fallbackCode"] != 0:
            raise AssertionError(f"{prefix}KaTeX fallback code elements rendered: {stats['fallbackCode']}")
        return stats

    def assert_runtime_clean(self, context: str = "") -> None:
        self.drain_events(0.05)
        prefix = f"[{context}] " if context else ""
        if self.console_errors:
            raise AssertionError(f"{prefix}Console errors: {self.console_errors}")
        if self.exceptions:
            raise AssertionError(f"{prefix}Uncaught exceptions: {self.exceptions}")
        if self.failed_requests:
            raise AssertionError(f"{prefix}Failed network requests: {self.failed_requests}")

    # --- Opaque-box UI interaction helpers ---

    def set_locale(self, loc: str) -> None:
        clicked = self.eval_js(
            f"""
            const target = {json.dumps(loc.lower())};
            const btns = Array.from(document.querySelectorAll('header button'));
            const btn = btns.find(b => b.textContent.trim().toLowerCase() === target);
            if (!btn) return false;
            btn.click();
            return true;
            """
        )
        if not clicked:
            raise AssertionError(f"Could not find header locale button '{loc}'")
        self.wait_until(
            f"""
            const target = {json.dumps(loc.lower())};
            const btns = Array.from(document.querySelectorAll('header button'));
            const btn = btns.find(b => b.textContent.trim().toLowerCase() === target);
            return Boolean(btn && btn.className.includes('bg-slate-700'));
            """,
            timeout=5.0,
            desc=f"locale '{loc}' active",
        )

    def select_course(self, course_obj: dict[str, Any], current_locale: str) -> None:
        label = resolve_localized(course_obj["shortLabel"], current_locale)
        course_id = course_obj["courseId"]
        clicked = self.eval_js(
            f"""
            const label = {json.dumps(label)};
            const btns = Array.from(document.querySelectorAll('header button'));
            const btn = btns.find(b => b.textContent.trim() === label);
            if (!btn) return false;
            btn.click();
            return true;
            """
        )
        if not clicked:
            raise AssertionError(f"Could not find header course button '{label}'")
        self.wait_until(
            f"return localStorage.getItem('trivial_active_course') === {json.dumps(course_id)};",
            timeout=5.0,
            desc=f"active course == {course_id}",
        )

    def open_tab(self, tab: str, ui_text: dict[str, Any], locale: str) -> None:
        key = "atelierTab" if tab == "atelier" else "bossesTab"
        label = ui_text[locale][key]
        clicked = self.eval_js(
            f"""
            const label = {json.dumps(label)};
            const btns = Array.from(document.querySelectorAll('header button'));
            const btn = btns.find(b => b.textContent.includes(label));
            if (!btn) return false;
            btn.click();
            return true;
            """
        )
        if not clicked:
            raise AssertionError(f"Could not find header tab '{label}'")
        if tab == "bosses":
            boss_roster_marker = ui_text[locale]["bossesDefeated"]
            self.wait_until(
                f"return document.body.innerText.includes({json.dumps(boss_roster_marker)});",
                timeout=5.0,
                desc="bosses view",
            )
        else:
            ph = ui_text[locale]["searchPlaceholder"]
            self.wait_until(
                f"return Array.from(document.querySelectorAll('input')).some(i => i.placeholder === {json.dumps(ph)});",
                timeout=5.0,
                desc="atelier view",
            )

    def set_sandbox_mode(self, enabled: bool, ui_text: dict[str, Any], locale: str, course_id: str) -> None:
        label = ui_text[locale]["freeMode" if enabled else "campaignMode"]
        clicked = self.eval_js(
            f"""
            const label = {json.dumps(label)};
            const btns = Array.from(document.querySelectorAll('button'));
            const btn = btns.find(b => b.textContent.includes(label));
            if (!btn) return false;
            btn.click();
            return true;
            """
        )
        if not clicked:
            raise AssertionError(f"Could not find mode button '{label}'")
        expected_js = "true" if enabled else "false"
        self.wait_until(
            f"""
            const raw = localStorage.getItem({json.dumps(course_id)});
            if (!raw) return false;
            return Boolean(JSON.parse(raw).sandboxMode) === {expected_js};
            """,
            timeout=5.0,
            desc=f"sandboxMode={enabled}",
        )

    def set_react_input(self, placeholder: str, value: str) -> None:
        ok = self.eval_js(
            f"""
            const ph = {json.dumps(placeholder)};
            const val = {json.dumps(value)};
            const el = Array.from(document.querySelectorAll('input')).find(i => i.placeholder === ph);
            if (!el) return false;
            const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
            setter.call(el, val);
            el.dispatchEvent(new Event('input', {{ bubbles: true }}));
            return true;
            """
        )
        if not ok:
            raise AssertionError(f"Input with placeholder {placeholder!r} not found")

    def clear_react_input_if_present(self, placeholder: str) -> None:
        self.eval_js(
            f"""
            const ph = {json.dumps(placeholder)};
            const el = Array.from(document.querySelectorAll('input')).find(i => i.placeholder === ph);
            if (!el) return;
            const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
            setter.call(el, '');
            el.dispatchEvent(new Event('input', {{ bubbles: true }}));
            """
        )

    def select_stage_filter(self, stage_short_title: str | None, ui_text: dict[str, Any], locale: str, sandbox_mode: bool) -> None:
        if stage_short_title is None:
            needle = ui_text[locale]["allChapters" if sandbox_mode else "allUnlockedChapters"]
        else:
            needle = stage_short_title
        clicked = self.eval_js(
            f"""
            const needle = {json.dumps(needle)};
            const btns = Array.from(document.querySelectorAll('button'));
            const btn = btns.find(b => !b.disabled && b.textContent.includes(needle));
            if (!btn) return false;
            btn.click();
            return true;
            """
        )
        if not clicked:
            raise AssertionError(f"Stage filter button '{needle}' not found or disabled")

    def select_category_filter(self, category: str, ui_text: dict[str, Any], locale: str) -> None:
        key_map = {
            "ALL": "allCategories",
            "axiom": "catAxiom",
            "catalyst": "catCatalyst",
            "theorem": "catTheorem",
        }
        label = ui_text[locale][key_map[category]]
        clicked = self.eval_js(
            f"""
            const label = {json.dumps(label)};
            const btns = Array.from(document.querySelectorAll('button'));
            const btn = btns.find(b => b.textContent.trim().endsWith(label));
            if (!btn) return false;
            btn.click();
            return true;
            """
        )
        if not clicked:
            raise AssertionError(f"Category button '{label}' not found")

    def _find_and_act_on_card(
        self,
        card_obj: dict[str, Any],
        ui_text: dict[str, Any],
        locale: str,
        action: str = "click",
    ) -> None:
        txt = resolve_card_text(card_obj, locale)
        title = txt["title"]
        norm_title = _normalize_plain(title)
        chapter_ref = card_obj["chapterRef"]
        search_ph = ui_text[locale]["searchPlaceholder"]
        inspect_label = ui_text[locale]["inspectBtn"]

        self.set_react_input(search_ph, title)
        self.wait_until(
            f"""
            const ref = {json.dumps(chapter_ref)};
            const cards = Array.from(document.querySelectorAll('.math-card'));
            return cards.some(c => {{
              const badge = c.querySelector('span');
              return badge && badge.textContent.includes(ref);
            }});
            """,
            timeout=5.0,
            desc=f"card {card_obj['id']} ({chapter_ref}) visible in search",
        )

        acted = self.eval_js(
            f"""
            const ref = {json.dumps(chapter_ref)};
            const normTarget = {json.dumps(norm_title)};
            const action = {json.dumps(action)};
            const inspectLabel = {json.dumps(inspect_label)};

            function stripMathmlText(node) {{
              if (!node) return '';
              const clone = node.cloneNode(true);
              clone.querySelectorAll('.katex-mathml').forEach(n => n.remove());
              return clone.textContent || '';
            }}

            function norm(s) {{
              return (s || '').replace(/\\$\\$|\\$/g, '').replace(/\\\\[A-Za-z]+/g, '').replace(/[{{}}\\s]+/g, '').toLowerCase();
            }}

            const cards = Array.from(document.querySelectorAll('.math-card'));
            const refMatches = cards.filter(c => {{
              const badge = c.querySelector('span');
              if (!badge) return false;
              const btxt = badge.textContent.trim();
              return btxt === ref || btxt.endsWith(ref) || btxt.includes(' ' + ref);
            }});
            let target = refMatches[0] || null;
            if (refMatches.length > 1) {{
              target = refMatches.find(c => {{
                const titleEl = c.querySelector('div.text-sm');
                return norm(stripMathmlText(titleEl)).includes(normTarget) || normTarget.includes(norm(stripMathmlText(titleEl)));
              }}) || refMatches[0];
            }}
            if (!target) return false;
            if (action === 'inspect') {{
              const btn = target.querySelector('button[aria-label=' + JSON.stringify(inspectLabel) + ']');
              if (!btn) return false;
              btn.click();
              return true;
            }}
            target.click();
            return true;
            """
        )
        self.clear_react_input_if_present(search_ph)
        if not acted:
            raise AssertionError(f"Failed to {action} card {card_obj['id']} ({chapter_ref})")

    def click_card(self, card_obj: dict[str, Any], ui_text: dict[str, Any], locale: str) -> None:
        self._find_and_act_on_card(card_obj, ui_text, locale, action="click")

    def inspect_card(self, card_obj: dict[str, Any], ui_text: dict[str, Any], locale: str) -> dict[str, Any]:
        self._find_and_act_on_card(card_obj, ui_text, locale, action="inspect")
        self.wait_until(
            "return Boolean(document.querySelector('div.fixed.inset-0.z-50'));",
            timeout=5.0,
            desc="DiscoveryDrawer open",
        )
        return self.eval_js(
            """
            const d = document.querySelector('div.fixed.inset-0.z-50');
            let cleanText = '';
            if (d) {
              const clone = d.cloneNode(true);
              clone.querySelectorAll('.katex-mathml').forEach(n => n.remove());
              cleanText = clone.textContent || '';
            }
            return {
              text: d ? d.innerText : '',
              cleanText,
              katexCount: d ? d.querySelectorAll('.katex').length : 0,
              katexErrorCount: d ? d.querySelectorAll('.katex-error').length : 0
            };
            """
        )

    def close_drawer(self, ui_text: dict[str, Any], locale: str) -> None:
        close_label = ui_text[locale]["close"]
        self.eval_js(
            f"""
            const d = document.querySelector('div.fixed.inset-0.z-50');
            if (!d) return;
            const btn = d.querySelector('button[aria-label=' + {json.dumps(close_label)} + ']');
            if (btn) btn.click();
            """
        )
        self.wait_until(
            "return !document.querySelector('div.fixed.inset-0.z-50');",
            timeout=5.0,
            desc="DiscoveryDrawer closed",
        )

    def clear_slots_if_needed(self, ui_text: dict[str, Any], locale: str) -> None:
        clear_label = ui_text[locale]["clearSlots"]
        self.eval_js(
            f"""
            const clearLabel = {json.dumps(clear_label)};
            const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === clearLabel);
            if (btn) btn.click();
            """
        )

    def synthesize_pair(
        self,
        card_a: dict[str, Any],
        card_b: dict[str, Any],
        ui_text: dict[str, Any],
        locale: str,
        close_drawer_if_opened: bool = True,
    ) -> dict[str, Any]:
        """Tap-to-Slot synthesis of two cards and structured banner/drawer inspection."""
        self.clear_slots_if_needed(ui_text, locale)
        self.click_card(card_a, ui_text, locale)
        self.click_card(card_b, ui_text, locale)

        t = ui_text[locale]
        markers = {
            "new_discovery": t["newDiscovery"],
            "already_known": t["alreadyKnown"],
            "chapter_locked_recipe": t["chapterLockedRecipeTitle"],
            "near_miss": t["reactionFizzled"],
            "no_reaction": t["noReaction"],
            "self_combine": t["selfCombineError"],
        }
        self.wait_until(
            f"""
            const body = document.body.innerText.toLowerCase();
            const markers = {json.dumps([v.lower() for v in markers.values()])};
            return markers.some(m => body.includes(m));
            """,
            timeout=5.0,
            desc="synthesis feedback banner",
        )
        info = self.eval_js(
            f"""
            const markers = {json.dumps(markers)};
            const section = document.querySelector('main section');
            const secText = section ? section.innerText : document.body.innerText;
            const secLower = secText.toLowerCase();
            let kind = 'unknown';
            for (const [k, v] of Object.entries(markers)) {{
              if (secLower.includes(v.toLowerCase())) {{ kind = k; break; }}
            }}
            const drawer = document.querySelector('div.fixed.inset-0.z-50');
            return {{
              kind,
              bannerText: secText,
              hasPop: Boolean(section && section.querySelector('.animate-pop')),
              hasShake: Boolean(section && section.querySelector('.animate-shake')),
              bannerKatexCount: section ? section.querySelectorAll('.katex').length : 0,
              drawerOpened: Boolean(drawer),
              drawerText: drawer ? drawer.innerText : '',
              drawerKatexCount: drawer ? drawer.querySelectorAll('.katex').length : 0,
              drawerKatexErrors: drawer ? drawer.querySelectorAll('.katex-error').length : 0
            }};
            """
        )
        if info["drawerOpened"] and close_drawer_if_opened:
            self.close_drawer(ui_text, locale)
        return info

    def unlock_targets_via_ui(
        self,
        course_obj: dict[str, Any],
        target_ids: list[str] | set[str],
        ui_text: dict[str, Any],
        locale: str,
    ) -> list[str]:
        """Synthesize any missing prerequisite theorems via Tap-to-Slot to unlock target_ids."""
        from course_loader import minimal_recipe_chain

        card_map = {c["id"]: c for c in course_obj["cards"]}
        ls = self.get_local_storage_state(course_obj["courseId"])
        unlocked = set(ls["progress"]["unlockedIds"]) if ls["progress"] else {
            c["id"] for c in course_obj["cards"] if c.get("isStarter")
        }
        chain = minimal_recipe_chain(course_obj, target_ids, unlocked)
        synthesized: list[str] = []
        for rec in chain:
            res = self.synthesize_pair(
                card_map[rec["inputs"][0]],
                card_map[rec["inputs"][1]],
                ui_text,
                locale,
                close_drawer_if_opened=True,
            )
            assert res["kind"] in ("new_discovery", "already_known"), (
                f"Failed unlocking {rec['outputCardId']}: {res}"
            )
            synthesized.append(rec["outputCardId"])
        return synthesized

    def click_hint(self, ui_text: dict[str, Any], locale: str) -> dict[str, Any]:
        hint_btn = ui_text[locale]["hintBtn"]
        clicked = self.eval_js(
            f"""
            const btn = document.querySelector('header button[title=' + {json.dumps(hint_btn)} + ']');
            if (!btn) return false;
            btn.click();
            return true;
            """
        )
        if not clicked:
            raise AssertionError(f"Hint button '{hint_btn}' not found")
        self.wait_until(
            f"""
            const body = document.body.innerText;
            return Boolean(document.querySelector('.hint-glow')) || body.includes({json.dumps(ui_text[locale]['allDiscovered'])});
            """,
            timeout=5.0,
            desc="hint glow or allDiscovered banner",
        )
        return self.eval_js(
            """
            return {
              hintGlowCount: document.querySelectorAll('.hint-glow').length,
              sectionText: (document.querySelector('main section') || document.body).innerText
            };
            """
        )

    def reset_progress(self, ui_text: dict[str, Any], locale: str, confirm: bool = True) -> None:
        t = ui_text[locale]
        clicked = self.eval_js(
            f"""
            const btn = document.querySelector('header button[aria-label=' + {json.dumps(t['resetBtn'])} + ']');
            if (!btn) return false;
            btn.click();
            return true;
            """
        )
        if not clicked:
            raise AssertionError("Reset header button not found")
        self.wait_until(
            f"return document.body.innerText.includes({json.dumps(t['resetConfirmTitle'])});",
            timeout=5.0,
            desc="reset confirmation modal",
        )
        btn_text = t["confirmReset"] if confirm else t["cancel"]
        self.eval_js(
            f"""
            const label = {json.dumps(btn_text)};
            const modal = document.querySelector('div.fixed.inset-0.z-50');
            const btn = Array.from(modal.querySelectorAll('button')).find(b => b.textContent.trim() === label);
            if (!btn) throw new Error('Reset modal button not found: ' + label);
            btn.click();
            """
        )
        self.wait_until(
            "return !document.querySelector('div.fixed.inset-0.z-50');",
            timeout=5.0,
            desc="reset modal closed",
        )

    def enter_boss_arena(self, boss_obj: dict[str, Any], ui_text: dict[str, Any], locale: str) -> None:
        t = ui_text[locale]
        self.open_tab("bosses", ui_text, locale)
        boss_title = resolve_localized(boss_obj["title"], locale)
        norm_target = _normalize_plain(boss_title)
        enter_lbl = t["enterArena"]
        replay_lbl = t["replayBoss"]
        review_lbl = t["reviewVictory"]

        entered = self.eval_js(
            f"""
            const normTarget = {json.dumps(norm_target)};
            const enterLbl = {json.dumps(enter_lbl)};
            const reviewLbl = {json.dumps(review_lbl)};
            function stripMathml(el) {{
              const cl = el.cloneNode(true);
              cl.querySelectorAll('.katex-mathml').forEach(n => n.remove());
              return cl.textContent || '';
            }}
            function norm(s) {{
              return (s || '').replace(/\\$\\$|\\$/g, '').replace(/\\\\[A-Za-z]+/g, '').replace(/[{{}}\\s]+/g, '').toLowerCase();
            }}
            const cards = Array.from(document.querySelectorAll('main div.rounded-2xl'));
            const card = cards.find(c => {{
              const h2 = c.querySelector('h2');
              if (!h2) return false;
              const nt = norm(stripMathml(h2));
              return nt.includes(normTarget) || normTarget.includes(nt);
            }});
            if (!card) return 'not_found';
            const btn = card.querySelector('button');
            if (!btn || btn.disabled) return 'locked';
            btn.click();
            return 'clicked';
            """
        )
        if entered != "clicked":
            raise AssertionError(f"Could not enter boss '{boss_obj['id']}' arena: {entered}")
        self.wait_until(
            f"return document.body.innerText.includes({json.dumps(t['backToBosses'])});",
            timeout=5.0,
            desc=f"BossArena {boss_obj['id']} mounted",
        )
        # If already defeated and opened at Phase 4, click Replay Boss if needed
        replayed = self.eval_js(
            f"""
            const replayLbl = {json.dumps(replay_lbl)};
            const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes(replayLbl));
            if (btn) {{ btn.click(); return true; }}
            return false;
            """
        )
        if replayed:
            self.wait_until(
                f"return document.body.innerText.includes({json.dumps(t['clickToExtract'])});",
                timeout=5.0,
                desc="boss replay phase 1",
            )

    def solve_boss(self, boss_obj: dict[str, Any], course_obj: dict[str, Any], ui_text: dict[str, Any], locale: str) -> dict[str, Any]:
        """Play through BossArena Phases 1 -> 2 -> 3 -> 4 and return to Bosses roster."""
        t = ui_text[locale]
        card_map = {c["id"]: c for c in course_obj["cards"]}
        hyp_ids = [h["cardId"] for h in boss_obj["phase1Hypotheses"]]

        self.enter_boss_arena(boss_obj, ui_text, locale)

        # Phase 1: Extract all hypotheses
        extract_lbl = t["clickToExtract"]
        for _ in range(len(hyp_ids)):
            clicked = self.eval_js(
                f"""
                const lbl = {json.dumps(extract_lbl)};
                const btn = Array.from(document.querySelectorAll('button')).find(b => !b.disabled && b.textContent.includes(lbl));
                if (!btn) return false;
                btn.click();
                return true;
                """
            )
            if not clicked:
                raise AssertionError("Expected hypothesis extract button in Boss Phase 1")
        self.wait_until(
            f"return document.body.innerText.includes({json.dumps(t['phase2Instruction'])});",
            timeout=5.0,
            desc="Boss Phase 2 active",
        )

        # Phase 2: Combine extracted hypothesis (H1/H2/...) + deck card
        p2_a, p2_b = boss_obj["phase2Target"]["inputs"]
        hyp_id = p2_a if p2_a in hyp_ids else p2_b
        deck_id = p2_b if hyp_id == p2_a else p2_a
        h_ref = f"H{hyp_ids.index(hyp_id) + 1}"

        clicked_hyp = self.eval_js(
            f"""
            const href = {json.dumps(h_ref)};
            const cards = Array.from(document.querySelectorAll('.math-card'));
            const c = cards.find(el => {{
              const badge = el.querySelector('span');
              return badge && (badge.textContent.trim().endsWith(href) || badge.textContent.includes(' ' + href));
            }});
            if (!c) return false;
            c.click();
            return true;
            """
        )
        if not clicked_hyp:
            raise AssertionError(f"Could not click Boss Hand hypothesis '{h_ref}'")

        self.click_card(card_map[deck_id], ui_text, locale)
        self.wait_until(
            f"return document.body.innerText.includes({json.dumps(t['phase2Success'])});",
            timeout=5.0,
            desc="Boss Phase 3 reached",
        )

        # Phase 3: slotA is auto-populated with auxiliaryCardId; click target theorem
        p3_a, p3_b = boss_obj["phase3Strike"]["inputs"]
        aux_id = boss_obj["phase2Target"]["auxiliaryCardId"]
        strike_thm_id = p3_b if p3_a == aux_id else p3_a
        self.click_card(card_map[strike_thm_id], ui_text, locale)

        self.wait_until(
            f"return document.body.innerText.includes({json.dumps(t['bossVictoryTitle'])});",
            timeout=5.0,
            desc="Boss Phase 4 Victory",
        )
        katex_stats = self.assert_katex_clean(f"boss_{boss_obj['id']}_victory")

        # Return to Bosses roster
        back_lbl = t["backToBosses"]
        self.eval_js(
            f"""
            const lbl = {json.dumps(back_lbl)};
            const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes(lbl));
            if (btn) btn.click();
            """
        )
        self.wait_until(
            f"return document.body.innerText.includes({json.dumps(t['bossesDefeated'])});",
            timeout=5.0,
            desc="back to bosses roster",
        )
        return katex_stats

    def close(self) -> None:
        if self._closed:
            return
        self._closed = True
        try:
            if self._ws is not None:
                self._ws.close()
        except Exception:
            pass
        if self._loop is not None:
            try:
                self._loop.close()
            except Exception:
                pass
            self._loop = None
        if self._proc is not None:
            pid = self._proc.pid
            try:
                if self._proc.poll() is None:
                    if os.name == "nt":
                        subprocess.run(
                            ["taskkill", "/F", "/T", "/PID", str(pid)],
                            stdin=subprocess.DEVNULL,
                            stdout=subprocess.DEVNULL,
                            stderr=subprocess.DEVNULL,
                            check=False,
                        )
                    else:
                        self._proc.kill()
                    self._proc.wait(timeout=5)
            except Exception:
                pass
            self._proc = None
        _close_handle(self._job_handle)
        self._job_handle = None
        if self._tmp_dir:
            shutil.rmtree(self._tmp_dir, ignore_errors=True)
            self._tmp_dir = None
        if self._httpd is not None:
            try:
                self._httpd.shutdown()
                self._httpd.server_close()
            except Exception:
                pass
            self._httpd = None
