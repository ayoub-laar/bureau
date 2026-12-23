"""SearXNG, sur l'adresse locale seulement. S'arrête si le lanceur disparaît, même tué net."""

import os
import sys
import threading
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE + "/searxng", HERE + "/site"]


def watch():
    parent = int(os.environ["BUREAU_PARENT"])
    while os.getppid() == parent:
        time.sleep(1)
    os._exit(0)


threading.Thread(target=watch, daemon=True).start()

from werkzeug.serving import WSGIRequestHandler, make_server

from searx.webapp import app


class Quiet(WSGIRequestHandler):
    def log(self, *_args, **_kwargs):
        pass


# Un seul client, Bureau : le serveur de Werkzeug suffit, sans processus supplémentaires à arrêter.
make_server("127.0.0.1", int(os.environ["BUREAU_PORT"]), app, threaded=True, request_handler=Quiet).serve_forever()
