"""Compatibility entry point for the current browser journey regression check."""

import os
from pathlib import Path
import subprocess

repo = Path(__file__).resolve().parents[2]
environment = dict(os.environ)
environment["SWEEP_URL"] = environment.get("POETOOL_TEST_URL", "http://127.0.0.1:5180")
if chromium := environment.get("PLAYWRIGHT_CHROMIUM_EXECUTABLE"):
    environment["PLAYWRIGHT_EXECUTABLE"] = chromium
subprocess.run(["node", "tools/browser/journey.mjs"], cwd=repo, env=environment, check=True)
