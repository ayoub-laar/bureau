"""Lance sharp-search sans conteneur, depuis l'app. Ses fichiers ne sont pas modifiés : seuls le
chemin de SearXNG, son port et son démarrage sont remplacés ici. S'arrête avec Bureau.
Usage : python -I -B lancer.py [--no-fallbacks]
"""

import json
import os
import secrets
import signal
import socket
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE + "/sharp", HERE + "/site"]

import fetch
import server


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def start_engine():
    with server.engine_lock:
        if server.engine is None or server.engine.poll() is not None:
            server.SEARXNG_PORT = free_port()
            env = {
                **os.environ,
                "SEARXNG_SETTINGS_PATH": HERE + "/settings.yml",
                "SEARXNG_SECRET": secrets.token_hex(32),
                "BUREAU_PARENT": str(os.getpid()),
                "BUREAU_PORT": str(server.SEARXNG_PORT),
            }
            server.engine = subprocess.Popen([sys.executable, "-I", "-B", HERE + "/moteur.py"], env=env, stdin=subprocess.DEVNULL)


def run_scripts(address, html):
    """Comme fetch.run_scripts, sans `ulimit -d` : macOS le refuse. La mémoire est bornée dans l'exécutable."""
    try:
        answer = subprocess.run([fetch.CHALLENGE], input=json.dumps({"url": address, "html": html}).encode(), capture_output=True, timeout=fetch.CHALLENGE_SECONDS, check=True)
        step = json.loads(answer.stdout)
    except Exception:
        return None
    return step if isinstance(step, dict) else None


def stop(*_):
    if server.engine and server.engine.poll() is None:
        server.engine.terminate()
        try:
            server.engine.wait(3)
        except subprocess.TimeoutExpired:
            server.engine.kill()
    os._exit(0)


server.start_engine = start_engine
fetch.run_scripts = run_scripts
fetch.FALLBACKS = "--no-fallbacks" not in sys.argv[1:]
signal.signal(signal.SIGTERM, stop)
signal.signal(signal.SIGINT, stop)
out = server.protocol_output()
start_engine()
try:
    server.serve_stdio(out)
finally:
    stop()
