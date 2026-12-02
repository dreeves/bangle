#!/usr/bin/env python3
"""Quals for bangle's PHP. Run: python3 quals.py

Each qual copies the PHP files into a temporary directory, adds a stub
genbog.py that prints a fixed board, serves that directory with PHP's built-in
server, and makes the requests the page makes. They run whichever php is on
the PATH; yootl.es runs PHP 5.2.9, so syntax newer than 5.2 gets past them,
and deprecation notices are off, since 5.2 has none (PHP 8.5 deprecates the
backticks that run genbog.py).
"""

import os
import re
import shutil
import signal
import socket
import subprocess
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent

# What the stub genbog.py prints, in genbog.py's format: a blank line, then a
# line per row, each letter followed by spaces.
STUB_BOARD = "\nA  B  C  D \nE  F  G  H \nI  J  K  L \nM  N  O  P \n"
# The live board as committed in 43a23da (genbog.py follows a Q with one space).
LIVE_BOARD = "\nI  L  D  W \nH  B  Q N \nC  E  S  L \nE  N  B  A \n"


def letters(board_text):
  """The letters of a board file's text, row by row."""
  return re.findall(r"[A-Z]", board_text)


def table_letters(html):
  """The letters in html, row by row. html must be one board table and
  nothing else: 4 rows of 4 cells, each an image of a letter at one of 4
  orientations."""
  table = re.fullmatch(r"\s*<table align='center'>(.*)</table>\s*", html, re.S)
  assert table, f"not just a board table: {html!r}"
  assert re.sub(r"<tr>.*?</tr>", "", table[1], flags=re.S).strip() == "", html
  rows = re.findall(r"<tr>(.*?)</tr>", table[1], re.S)
  assert len(rows) == 4, html
  found = []
  for row in rows:
    assert re.sub(r"<td>.*?</td>", "", row, flags=re.S).strip() == "", html
    cells = re.findall(r"<td>(.*?)</td>", row, re.S)
    assert len(cells) == 4, html
    for cell in cells:
      image = re.fullmatch(r"<img class='bog' src=img/[0-3]/([A-Z])\.png>", cell)
      assert image, f"not a letter image: {cell!r}"
      found.append(image[1])
  return found


def response_html(page):
  """What the page has in its div#response, where the board goes."""
  found = re.findall(r'<div id="response">(.*?)</div>', page, re.S)
  assert len(found) == 1, page
  return found[0]


class App:
  """The repo's PHP files, served from a temporary directory by PHP's
  built-in server, with a stub genbog.py and the live board in the board
  file."""

  def __init__(self):
    self.dir = Path(tempfile.mkdtemp(prefix="bangle-quals-"))
    for php in HERE.glob("*.php"):
      shutil.copy(php, self.dir)
    genbog = self.dir / "genbog.py"
    genbog.write_text("#!/bin/sh\ncat <<'EOF'\n" + STUB_BOARD + "EOF\n")
    genbog.chmod(0o755)
    (self.dir / "board").write_text(LIVE_BOARD)
    with socket.socket() as probe:
      probe.bind(("127.0.0.1", 0))
      self.port = probe.getsockname()[1]
    # Several workers, because a waiting request holds one until a shake.
    self.server = subprocess.Popen(
      ["php", "-d", "display_errors=1", "-d", "error_reporting=E_ALL & ~E_DEPRECATED",
       "-S", f"127.0.0.1:{self.port}", "-t", str(self.dir)],
      cwd=self.dir, env=dict(os.environ, PHP_CLI_SERVER_WORKERS="4"),
      stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    deadline = time.monotonic() + 10
    while True:
      try:
        socket.create_connection(("127.0.0.1", self.port), timeout=1).close()
        break
      except OSError:
        assert time.monotonic() < deadline, "php -S never started listening"
        time.sleep(0.05)

  def get(self, path, timeout=10):
    """The status and body of a GET of path."""
    try:
      with urllib.request.urlopen(f"http://127.0.0.1:{self.port}{path}", timeout=timeout) as response:
        return response.status, response.read().decode()
    except urllib.error.HTTPError as error:
      return error.code, error.read().decode()

  def board(self):
    return (self.dir / "board").read_text()

  def close(self):
    # The workers outlive php -S's main process, so each gets its own signal.
    workers = subprocess.run(["pgrep", "-P", str(self.server.pid)], capture_output=True, text=True).stdout.split()
    self.server.terminate()
    self.server.wait(10)
    for worker in workers:
      os.kill(int(worker), signal.SIGTERM)
    shutil.rmtree(self.dir)


class Quals(unittest.TestCase):

  def app(self):
    app = App()
    self.addCleanup(app.close)
    return app

  def test_page_without_board_file(self):
    # Replicata: a fresh checkout has no board file; load the page.
    # Expectata: the page shows genbog.py's board and saves it in the board
    # file. Resultata (43a23da): a PHP fatal error, because board.php calls
    # update() and only LongPolling.php defines it.
    app = self.app()
    (app.dir / "board").unlink()
    status, page = app.get("/")
    self.assertEqual((200, letters(STUB_BOARD)), (status, table_letters(response_html(page))))
    self.assertEqual(STUB_BOARD, app.board())

  def test_page_shows_board_file(self):
    # Replicata: load the page while the board file holds the live board.
    # Expectata: that board's letters in order, as a 4x4 table of letter
    # images, and nothing else where the board goes.
    app = self.app()
    status, page = app.get("/")
    self.assertEqual((200, letters(LIVE_BOARD)), (status, table_letters(response_html(page))))

  def test_shake(self):
    # Replicata: request LongPolling.php?inc=return, as Shake Board does.
    # Expectata: the board file holds genbog.py's new board, and the response
    # is that board's table and nothing else.
    app = self.app()
    status, body = app.get("/LongPolling.php?inc=return")
    self.assertEqual((200, letters(STUB_BOARD)), (status, table_letters(body)))
    self.assertEqual(STUB_BOARD, app.board())

  def test_waiting_page_gets_shaken_board(self):
    # Replicata: one request waits on LongPolling.php?inc=wait, as every open
    # page does, and then another shakes the board.
    # Expectata: the waiting request returns the shaken board's table.
    app = self.app()
    waited = []
    waiter = threading.Thread(target=lambda: waited.append(app.get("/LongPolling.php?inc=wait", timeout=20)))
    waiter.start()
    # filemtime() counts whole seconds, so the shake has to land in a later
    # second than the waiting request's first look at the board file.
    time.sleep(2)
    app.get("/LongPolling.php?inc=return")
    waiter.join(20)
    self.assertEqual([(200, letters(STUB_BOARD))], [(status, table_letters(body)) for status, body in waited])

  def test_shake_is_logged(self):
    # Replicata: shake the board.
    # Expectata: LP.log gets a Begin line, then an End line, for one process.
    app = self.app()
    app.get("/LongPolling.php?inc=return")
    self.assertRegex((app.dir / "LP.log").read_text(), r"\ABegin process PID:(\d+)\nEnd process PID:\1\n\Z")

  def test_page_and_shake_render_alike(self):
    # Replicata: load the page, then shake the board.
    # Expectata: the two boards' markup differs only in letters and
    # orientations. Resultata (43a23da): the page's has a newline after each
    # cell and the shake's has none, from two copies of toHtml().
    app = self.app()
    page_board = response_html(app.get("/")[1]).strip()
    shaken_board = app.get("/LongPolling.php?inc=return")[1]
    shape = lambda html: re.sub(r"img/[0-3]/[A-Z]\.png", "img/N/X.png", html)
    self.assertEqual(shape(page_board), shape(shaken_board))

  def test_no_function_defined_twice(self):
    # Replicata: list the functions each PHP file defines.
    # Expectata: no function is defined in more than one file. Resultata
    # (43a23da): board.php and LongPolling.php both define fetch() and toHtml().
    files = {}
    for php in sorted(HERE.glob("*.php")):
      for name in re.findall(r"^\s*function\s+(\w+)", php.read_text(), re.M):
        files.setdefault(name, []).append(php.name)
    self.assertEqual({}, {name: where for name, where in files.items() if len(where) > 1})


if __name__ == "__main__":
  unittest.main(verbosity=2)
