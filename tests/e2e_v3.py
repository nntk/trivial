"""Headless Microsoft Edge CDP E2E verification suite for Trivial v3 (Vite single-file index.html)."""

from __future__ import annotations

import asyncio
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request

from tornado.websocket import websocket_connect

WORKSPACE_ROOT = Path(__file__).resolve().parent.parent


def _resolve_browser_exe() -> Path:
    env_override = os.environ.get("EDGE_EXE") or os.environ.get("TRIVIAL_BROWSER_EXE")
    if env_override:
        return Path(env_override)
    for name in ("msedge", "chromium", "google-chrome", "chrome"):
        found = shutil.which(name)
        if found:
            return Path(found)
    return Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")


EDGE_EXE = _resolve_browser_exe()


class _QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args: object) -> None:
        pass


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


class CdpClient:
    def __init__(self, ws_url: str) -> None:
        self.ws_url = ws_url
        self._msg_id = 0
        self.console_errors: list[str] = []
        self.page_errors: list[str] = []

    async def connect(self) -> None:
        self.ws = await websocket_connect(self.ws_url, max_message_size=16 * 1024 * 1024)
        await self.send("Runtime.enable")
        await self.send("Page.enable")
        await self.send("Log.enable")

    async def send(self, method: str, params: dict | None = None, timeout: float = 20.0) -> dict:
        self._msg_id += 1
        req_id = self._msg_id
        payload = {"id": req_id, "method": method, "params": params or {}}
        await self.ws.write_message(json.dumps(payload))
        deadline = time.monotonic() + timeout
        while True:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise TimeoutError(f"CDP call {method} timed out after {timeout:.1f}s")
            raw = await asyncio.wait_for(self.ws.read_message(), timeout=remaining)
            if raw is None:
                raise RuntimeError("CDP WebSocket closed unexpectedly")
            msg = json.loads(raw)
            if msg.get("id") == req_id:
                if "error" in msg:
                    raise RuntimeError(f"CDP error in {method}: {msg['error']}")
                return msg.get("result", {})
            # Collect runtime/console errors
            m = msg.get("method")
            if m == "Runtime.exceptionThrown":
                desc = msg.get("params", {}).get("exceptionDetails", {}).get("text", "exception")
                self.page_errors.append(str(desc))
            elif m == "Runtime.consoleAPICalled":
                p = msg.get("params", {})
                if p.get("type") == "error":
                    args = " ".join(str(a.get("value", a.get("description", ""))) for a in p.get("args", []))
                    self.console_errors.append(args)

    async def eval_js(self, expr: str) -> object:
        res = await self.send(
            "Runtime.evaluate",
            {
                "expression": f"(() => {{ {expr} }})()",
                "returnByValue": True,
                "awaitPromise": True,
            },
        )
        if "exceptionDetails" in res:
            raise RuntimeError(f"JS exception: {res['exceptionDetails']}")
        return res.get("result", {}).get("value")

    async def close(self) -> None:
        self.ws.close()


async def _wait_for(cdp: CdpClient, js_cond: str, timeout: float = 10.0) -> None:
    deadline = time.time() + timeout
    while time.time() < deadline:
        val = await cdp.eval_js(f"return Boolean({js_cond});")
        if val:
            return
        await asyncio.sleep(0.15)
    raise AssertionError(f"Timed out waiting for condition: {js_cond}")


async def run_suite(base_url: str, ws_url: str) -> list[tuple[str, bool, str]]:
    results: list[tuple[str, bool, str]] = []
    cdp = CdpClient(ws_url)
    await cdp.connect()

    try:
        # 1. Clean mount & zero KaTeX/runtime errors
        await cdp.send("Page.navigate", {"url": f"{base_url}/index.html"})
        await _wait_for(cdp, "document.querySelectorAll('.math-card').length > 0")
        await cdp.eval_js("localStorage.clear(); location.reload();")
        await asyncio.sleep(0.5)
        await _wait_for(cdp, "document.querySelectorAll('.math-card').length > 0")

        mount_info = await cdp.eval_js(
            """
            const cards = document.querySelectorAll('.math-card').length;
            const katex = document.querySelectorAll('.katex').length;
            const katexErr = document.querySelectorAll('.katex-error').length;
            const headerBtns = Array.from(document.querySelectorAll('header button')).map(b => b.textContent.trim());
            return { cards, katex, katexErr, headerBtns };
            """
        )
        assert mount_info["cards"] > 0, f"No cards rendered: {mount_info}"
        assert mount_info["katex"] > 0, f"No KaTeX rendered: {mount_info}"
        assert mount_info["katexErr"] == 0, f"KaTeX errors: {mount_info['katexErr']}"
        results.append((
            "1_mount_and_katex",
            True,
            f"{mount_info['cards']} starter cards, {mount_info['katex']} KaTeX nodes, 0 KaTeX errors",
        ))

        # 2. Switch to Free Mode & test Exercises + Mastery Badge + Mastery Challenge
        await cdp.eval_js(
            """
            const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Freier Modus'));
            if (!btn) throw new Error('Free Mode button not found');
            btn.click();
            """
        )
        await asyncio.sleep(0.25)
        await cdp.eval_js(
            """
            const btn = Array.from(document.querySelectorAll('header button')).find(b => b.textContent.includes('Übungen'));
            if (!btn) throw new Error('Exercises tab not found');
            btn.click();
            """
        )
        await _wait_for(cdp, "document.body.innerText.includes('Mastery-Challenge')")

        # Answer first true/false exercise (click Wahr or Falsch)
        ex_res = await cdp.eval_js(
            """
            const tfBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === '✕ Falsch');
            if (!tfBtn) throw new Error('True/False button not found');
            tfBtn.click();
            return true;
            """
        )
        await asyncio.sleep(0.3)
        xp_after_ex = await cdp.eval_js(
            """
            const xpText = Array.from(document.querySelectorAll('header button')).map(b => b.textContent).find(t => t.includes('XP')) || '';
            const hasProofBtn = Array.from(document.querySelectorAll('button')).some(b => b.textContent.includes('Beweis prüfen (KI)'));
            return { xpText, hasProofBtn };
            """
        )
        assert "XP" in xp_after_ex["xpText"] and not xp_after_ex["xpText"].strip().startswith("0 XP"), (
            f"Expected XP > 0 after solving exercise, got: {xp_after_ex}"
        )
        assert xp_after_ex["hasProofBtn"], "Inline AI Proof Checker button not found on self_check exercises"
        results.append((
            "2_exercises_mastery_and_proof_btn",
            True,
            f"XP updated ({xp_after_ex['xpText'].strip()}), AI Proof Checker present",
        ))

        # 3. Start Mastery Challenge
        await cdp.eval_js(
            """
            const tab = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Mastery-Challenge'));
            tab.click();
            """
        )
        await asyncio.sleep(0.2)
        await cdp.eval_js(
            """
            const start = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Mastery-Challenge starten'));
            if (!start) throw new Error('Start Mastery Challenge button not found');
            start.click();
            """
        )
        await asyncio.sleep(0.3)
        mc_count = await cdp.eval_js(
            "return Array.from(document.querySelectorAll('span')).filter(s => /^#[1-6]$/.test(s.textContent.trim())).length;"
        )
        assert mc_count >= 4, f"Expected Mastery Challenge questions, got {mc_count}"
        results.append(("3_mastery_challenge", True, f"Launched Mastery Challenge with {mc_count} questions"))

        # 4. Progress Dashboard & Knowledge Constellation SVG Graph
        await cdp.eval_js(
            """
            const btn = Array.from(document.querySelectorAll('header button')).find(b => b.textContent.includes('Fortschritt'));
            if (!btn) throw new Error('Progress tab not found');
            btn.click();
            """
        )
        await _wait_for(cdp, "document.body.innerText.includes('/ 6.00')")
        dash_info = await cdp.eval_js(
            """
            const txt = document.body.innerText;
            const hasGrade = /\\d\\.\\d{2}\\s*\\/\\s*6\\.00/.test(txt);
            const hasDist = txt.toLowerCase().includes('meisterschafts-verteilung');
            return { hasGrade, hasDist };
            """
        )
        assert dash_info["hasGrade"] and dash_info["hasDist"], f"Dashboard missing sections: {dash_info}"

        # Switch to Knowledge Constellation graph
        await cdp.eval_js(
            """
            const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Wissens-Konstellation'));
            if (!btn) throw new Error('Constellation tab not found');
            btn.click();
            """
        )
        await asyncio.sleep(0.35)
        graph_info = await cdp.eval_js(
            """
            const rects = document.querySelectorAll('svg g rect').length;
            const paths = document.querySelectorAll('svg g path').length;
            return { rects, paths };
            """
        )
        assert graph_info["rects"] >= 50 and graph_info["paths"] >= 50, f"Graph too sparse: {graph_info}"
        results.append((
            "4_dashboard_and_constellation",
            True,
            f"Grade & mastery bars rendered; SVG DAG has {graph_info['rects']} nodes & {graph_info['paths']} edges",
        ))

        # 5. BYOK AI Tutor Drawer
        await cdp.eval_js(
            """
            const btn = Array.from(document.querySelectorAll('header button')).find(b => b.textContent.includes('AI'));
            if (!btn) throw new Error('AI Tutor button not found');
            btn.click();
            """
        )
        await asyncio.sleep(0.25)
        ai_info = await cdp.eval_js(
            """
            const txt = document.body.innerText;
            return {
              hasGemini: txt.includes('Google Gemini'),
              hasOpenAI: txt.includes('OpenAI'),
              hasAnthropic: txt.includes('Anthropic Claude'),
              hasCustom: txt.includes('Custom (OpenAI-compatible)'),
              hasSocratic: txt.includes('Sokratisch')
            };
            """
        )
        assert all(ai_info.values()), f"AI Tutor missing provider/mode controls: {ai_info}"
        # Close drawer via Escape
        await cdp.eval_js("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));")
        await asyncio.sleep(0.2)
        results.append(("5_ai_tutor_drawer", True, "All 4 providers + Socratic toggle verified"))

        # 6. Settings Popover + Locale Switch + Persistence across reload
        await cdp.eval_js(
            """
            const btn = document.querySelector('header button[aria-label*="Einstellungen"]');
            if (!btn) throw new Error('Settings button not found');
            btn.click();
            """
        )
        await asyncio.sleep(0.2)
        await cdp.eval_js(
            """
            const enBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim().toLowerCase() === 'en');
            if (!enBtn) throw new Error('EN locale button not found');
            enBtn.click();
            """
        )
        await asyncio.sleep(0.25)
        en_ok = await cdp.eval_js("return document.body.innerText.includes('Knowledge Constellation');")
        assert en_ok, "Locale switch to EN did not update UI"

        # Reload and verify persistence
        await cdp.send("Page.reload")
        await asyncio.sleep(0.6)
        await _wait_for(cdp, "document.querySelectorAll('header button').length > 0")
        persisted = await cdp.eval_js(
            """
            const raw = localStorage.getItem('trivial_analysis1_v1');
            const parsed = raw ? JSON.parse(raw) : null;
            return {
              xp: parsed ? parsed.xp : 0,
              locale: parsed ? parsed.locale : null,
              masteryKeys: parsed && parsed.exerciseMastery ? Object.keys(parsed.exerciseMastery).length : 0
            };
            """
        )
        assert persisted["xp"] > 0 and persisted["masteryKeys"] >= 1 and persisted["locale"] == "en", (
            f"Persistence check failed: {persisted}"
        )
        results.append((
            "6_settings_locale_persistence",
            True,
            f"Locale=en, XP={persisted['xp']}, masteryRecords={persisted['masteryKeys']} persisted across reload",
        ))

        # 7. Zero runtime/console errors
        assert len(cdp.page_errors) == 0, f"Page errors: {cdp.page_errors}"
        assert len(cdp.console_errors) == 0, f"Console errors: {cdp.console_errors}"
        results.append(("7_zero_runtime_errors", True, "0 console errors, 0 uncaught exceptions"))

    finally:
        await cdp.close()
    return results


def main() -> int:
    if not EDGE_EXE.exists():
        print(f"[ENV ERROR] Edge not found at {EDGE_EXE}")
        return 2

    http_port = _find_free_port()
    cdp_port = _find_free_port()
    serve_dir = WORKSPACE_ROOT / "dist" if (WORKSPACE_ROOT / "dist" / "index.html").exists() else WORKSPACE_ROOT
    handler = partial(_QuietHandler, directory=str(serve_dir))
    server = ThreadingHTTPServer(("127.0.0.1", http_port), handler)
    srv_thread = threading.Thread(target=server.serve_forever, daemon=True)
    srv_thread.start()

    profile_dir = tempfile.mkdtemp(prefix="trivial_v3_e2e_")
    proc = subprocess.Popen(
        [
            str(EDGE_EXE),
            "--headless=new",
            "--disable-gpu",
            "--no-first-run",
            "--no-default-browser-check",
            f"--remote-debugging-port={cdp_port}",
            f"--user-data-dir={profile_dir}",
            "about:blank",
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    try:
        ws_url = None
        deadline = time.time() + 15.0
        while time.time() < deadline:
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{cdp_port}/json/list", timeout=1.5) as resp:
                    targets = json.loads(resp.read().decode("utf-8"))
                page_targets = [t for t in targets if t.get("type") == "page" and t.get("webSocketDebuggerUrl")]
                if page_targets:
                    ws_url = page_targets[0]["webSocketDebuggerUrl"]
                    break
            except Exception:
                time.sleep(0.25)
        if not ws_url:
            print("[FAIL] Could not connect to headless Edge CDP")
            return 1

        results = asyncio.run(run_suite(f"http://127.0.0.1:{http_port}", ws_url))
        all_ok = True
        for name, ok, detail in results:
            status = "PASS" if ok else "FAIL"
            print(f"[{status}] {name}: {detail}")
            if not ok:
                all_ok = False
        print(f"\nSummary: {sum(1 for _, ok, _ in results if ok)}/{len(results)} passed")
        return 0 if all_ok else 1
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        server.shutdown()
        shutil.rmtree(profile_dir, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
