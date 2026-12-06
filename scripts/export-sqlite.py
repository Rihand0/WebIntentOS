"""Read-only, consistent SQLite export. Does not alter the original database."""
import json
import sqlite3
import sys
from pathlib import Path

if len(sys.argv) != 3:
    raise SystemExit("Usage: python scripts/export-sqlite.py path/to/webintent.db sqlite-export.json")
source, target = map(Path, sys.argv[1:])
if target.exists():
    raise SystemExit("Refusing to overwrite existing export: " + str(target))
tables = ("products", "orders", "payments", "reports", "audit_logs")
with sqlite3.connect(source.resolve().as_uri() + "?mode=ro", uri=True) as db:
    db.row_factory = sqlite3.Row
    db.execute("BEGIN")
    rows = {table: [dict(row) for row in db.execute("SELECT * FROM " + table)] for table in tables}
    db.rollback()
with target.open("x", encoding="utf-8") as output:
    json.dump({"version": 1, "tables": rows}, output, ensure_ascii=False, indent=2)
for table, entries in rows.items():
    print(f"{table}: {len(entries)}")
print("SQLite export saved. Keep this file private.")
