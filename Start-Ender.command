#!/bin/bash
set -e
cd "$(dirname "$0")"
if [ -x ../../work/venv/bin/python ]; then
  ENDER_PYTHON=../../work/venv/bin/python
else
  if [ ! -x .venv/bin/python ]; then
    if command -v python3.13 >/dev/null; then python3.13 -m venv .venv
    else python3 -m venv .venv; fi
  fi
  ENDER_PYTHON=.venv/bin/python
fi
"$ENDER_PYTHON" -m pip install -r requirements.txt
"$ENDER_PYTHON" setup_voice.py
"$ENDER_PYTHON" launch.py
