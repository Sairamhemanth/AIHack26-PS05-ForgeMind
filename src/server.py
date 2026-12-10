"""Serve the dashboard and run optional CSV imports in disposable workspaces."""
import argparse
import io
import json
import logging
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

import numpy as np
import pandas as pd

from src.pipeline import ROOT, run

LIMIT = 16 * 1024 * 1024
SLOTS = threading.BoundedSemaphore(2)
REQUIRED = {
    "calendar.csv": "date store store_name sku product category price reference_price promo holiday lead_time pack_size holding_cost".split(),
    "demand.csv": "date store sku units".split(),
    "sales.csv": "date store sku units".split(),
    "simulation_truth.csv": "date store sku units".split(),
}


def parse_csv(name, contents):
    """Validate before the modeling pipeline gets uploaded values."""
    if not isinstance(contents, str):
        raise ValueError(f"{name} must be a UTF-8 CSV.")
    types = {k: str for k in ("store", "sku", "store_name", "category", "product")}
    frame = pd.read_csv(io.StringIO(contents), dtype=types, keep_default_na=False)
    missing = set(REQUIRED[name]) - set(frame)
    if missing:
        raise ValueError(f"{name} is missing columns: {', '.join(sorted(missing))}.")
    event_fields = [c for c in ("holiday_name", "festival") if name == "calendar.csv" and c in frame]
    frame = frame[REQUIRED[name] + event_fields].copy()
    if frame.empty or len(frame) > 150000:
        raise ValueError(f"{name} must contain 1 to 150,000 data rows.")
    for column in frame:
        if column in event_fields:
            frame[column] = frame[column].astype(str).str.strip()
            if frame[column].str.len().gt(100).any():
                raise ValueError(f"{name}: {column} must be at most 100 characters.")
        elif column in types:
            if frame[column].str.strip().eq('').any() or frame[column].str.len().gt(160).any():
                raise ValueError(f"{name}: enter a short, nonempty {column} on every row.")
        elif column == 'date':
            pd.to_datetime(frame.date, format='%Y-%m-%d', errors='raise')
        else:
            v = pd.to_numeric(frame[column], errors='raise')
            if not np.isfinite(v).all() or (v < 0).any() or (v > 1e9).any():
                raise ValueError(f"{name}: {column} must contain finite nonnegative values up to 1 billion.")
            if column in ('lead_time','pack_size','units','promo','holiday') and (v % 1 != 0).any():
                raise ValueError(f"{name}: {column} must contain whole numbers.")
            if column in ('holiday','promo') and (~v.isin([0, 1])).any():
                raise ValueError(f"{name}: {column} must be 0 or 1.")
    if frame.duplicated(['date','store','sku']).any():
        raise ValueError(f"{name} contains duplicate date, store and SKU combinations.")
    if name == 'calendar.csv':
        groups = frame.groupby(['store','sku'])
        if (groups[['lead_time','pack_size','holding_cost','category']].nunique() > 1).any().any():
            raise ValueError("Use consistent lead time, case size, category and holding cost for each store/SKU.")
    return frame


def import_dataset(payload):
    if not isinstance(payload, dict) or not isinstance(payload.get('files'), dict):
        raise ValueError("Choose calendar.csv and demand.csv.")
    files = payload['files']
    if not {'calendar.csv','demand.csv'} <= files.keys() or set(files) - set(REQUIRED):
        raise ValueError("Supply calendar.csv and demand.csv, with optional sales.csv and simulation_truth.csv.")
    with TemporaryDirectory(prefix='inventrix-') as folder:
        root = Path(folder)
        for name, contents in files.items():
            parse_csv(name, contents).to_csv(root/name, index=False)
        run(root, root/'results', root/'weights.joblib', root/'dashboard.json')
        result = json.loads((root/'dashboard.json').read_text())
        result['source'] = 'synthetic' if payload.get('synthetic') is True else 'uploaded'
        return result


class Dashboard(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT/'app'), **kwargs)

    def list_directory(self, path):
        self.send_error(404)

    def answer(self, status, value):
        body = json.dumps(value, allow_nan=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if urlsplit(self.path).path == '/api/status':
            return self.answer(200, {'imports': True, 'model': 'Pooled Ridge'})
        return super().do_GET()

    def do_POST(self):
        if urlsplit(self.path).path != '/api/import':
            return self.answer(404, {'error': 'Unknown operation.'})
        if self.headers.get_content_type() != 'application/json':
            return self.answer(415, {'error': 'Send a JSON dataset request.'})
        if self.headers.get('Sec-Fetch-Site') == 'cross-site':
            return self.answer(403, {'error': 'Open the workspace to upload a dataset.'})
        try:
            length = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            length = 0
        if not 0 < length <= LIMIT:
            return self.answer(413, {'error': 'Choose CSV files under 15 MB total.'})
        if not SLOTS.acquire(blocking=False):
            return self.answer(429, {'error': 'Two imports are running. Try again shortly.'})
        try:
            result = import_dataset(json.loads(self.rfile.read(length)))
        except (ValueError, UnicodeError, KeyError, IndexError) as error:
            return self.answer(422, {'error': str(error)[:300]})
        except Exception:
            logging.exception('Import failed')
            return self.answer(422, {'error': 'The pipeline could not evaluate this dataset. Check history, future calendar and numeric columns.'})
        finally:
            SLOTS.release()
        self.answer(200, result)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=3000)
    parser.add_argument('--host', default='127.0.0.1')
    args = parser.parse_args()
    with ThreadingHTTPServer((args.host,args.port), Dashboard) as server:
        server.serve_forever()
