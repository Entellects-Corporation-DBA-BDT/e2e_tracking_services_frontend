import json, re, subprocess, time, hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND = Path("C:/xampp/htdocs/E2E_Tracking")
OUT = ROOT / ".server-audit/application-audit"
OUT.mkdir(parents=True, exist_ok=True)
PHP = "C:/xampp/php/php.exe"
exclude = {
    ".git",
    "vendor",
    "node_modules",
    "backups",
    "uploads",
    "storage",
    "TeamFlowManager",
    "website-updates",
    ".agents",
    ".codex-sidebar",
}
files = [
    p
    for p in BACKEND.rglob("*.php")
    if not any(part in exclude for part in p.relative_to(BACKEND).parts)
]
report = {
    "checked_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    "backend_files": [],
    "frontend_files": [],
    "php_lint": [],
    "backend_migrations": [],
}
for p in files:
    s = p.read_text(encoding="utf-8-sig", errors="replace")
    rel = p.relative_to(BACKEND).as_posix()
    report["backend_files"].append(
        {
            "path": rel,
            "lines": len(s.splitlines()),
            "functions": re.findall(r"function\s+([A-Za-z_]\w*)\s*\(", s),
            "tables": sorted(
                set(re.findall(r"\b(?:FROM|JOIN|UPDATE|INTO)\s+`?([A-Za-z_]\w*)", s, re.I))
            ),
            "auth_mentions": len(
                re.findall(r"authenticate\s*\(|requirePermission\s*\(|canAccess\s*\(", s)
            ),
        }
    )
    r = subprocess.run([PHP, "-l", str(p)], capture_output=True, text=True, timeout=20)
    report["php_lint"].append(
        {
            "path": rel,
            "passed": r.returncode == 0,
            "message": (
                "No syntax errors"
                if r.returncode == 0
                else re.sub(r"([\w.+-]+)@[\w.-]+", "[email omitted]", r.stdout + r.stderr)[:1200]
            ),
        }
    )
for p in (ROOT / "src").rglob("*"):
    if p.suffix not in [".js", ".jsx", ".css"]:
        continue
    s = p.read_text(encoding="utf-8-sig", errors="replace")
    rel = p.relative_to(ROOT).as_posix()
    record = {"path": rel, "lines": len(s.splitlines()), "is_test": ".test." in p.name}
    if p.suffix in [".js", ".jsx"]:
        record["routes"] = sorted(set(re.findall(r"path\s*[:=]\s*[\"\']([^\"\']+)", s)))
        record["http_calls"] = [
            {"method": m[0].upper(), "path": m[1]}
            for m in re.findall(r"\.(get|post|put|patch|delete)\s*\(\s*[\"\'`]([^\"\'`]+)", s)
        ]
    report["frontend_files"].append(record)
for p in sorted((BACKEND / "migrations").glob("*.sql")):
    s = p.read_text(encoding="utf-8-sig", errors="replace")
    report["backend_migrations"].append(
        {
            "name": p.name,
            "tables": sorted(
                set(
                    re.findall(
                        r"\b(?:TABLE(?:\s+IF\s+NOT\s+EXISTS)?|INTO|UPDATE)\s+`?([A-Za-z_]\w*)",
                        s,
                        re.I,
                    )
                )
            ),
            "destructive_statements": bool(
                re.search(r"\bDROP\s+TABLE|\bTRUNCATE\s+TABLE|\bDELETE\s+FROM", s, re.I)
            ),
        }
    )
report["summary"] = {
    "backend_php_files": len(files),
    "php_lint_failed": sum(not x["passed"] for x in report["php_lint"]),
    "frontend_source_files": len(report["frontend_files"]),
    "frontend_tests": sum(x["is_test"] for x in report["frontend_files"]),
    "backend_migrations": len(report["backend_migrations"]),
}
(OUT / "inventory.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
print(json.dumps(report["summary"]))
