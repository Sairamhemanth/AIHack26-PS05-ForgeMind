#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")"
if [ ! -x .venv/bin/python ]; then
    python3.12 -m venv .venv
fi
if ! .venv/bin/python -c 'import sklearn, pandas' >/dev/null 2>&1; then
    .venv/bin/python -m pip install -r requirements.txt
fi
printf '%s\n' 'Open http://localhost:3000 in your browser.'
exec .venv/bin/python -m src.server
