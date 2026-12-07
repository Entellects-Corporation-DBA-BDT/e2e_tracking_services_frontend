from pathlib import Path
import subprocess, hashlib

root = Path(__file__).resolve().parents[1]
backend = Path("C:/xampp/htdocs/E2E_Tracking")
php = "C:/xampp/php/php.exe"
router = backend / "index.php"
original = router.read_bytes()
text = original.decode("utf-8-sig").replace("\r\n", "\n")
hook = "if (preg_match('#^/document-check(?:/|$)#', $request)) {\n    require_once __DIR__.'/modules/document_check/routes.php';\n    exit;\n}\n\n"
marker = "if (preg_match('#^/job-agent(?:/|$)#', $request)) {"
if "modules/document_check/routes.php" not in text:
    if text.count(marker) != 1:
        raise SystemExit("Router anchor changed; no modifications made.")
    text = text.replace(marker, hook + marker, 1)
audit = root / ".server-audit/document-check-gateway"
audit.mkdir(parents=True, exist_ok=True)
staged = audit / "index.staged.php"
staged.write_text(text, encoding="utf-8")
for file in [
    root / "backend/document_check/routes.php",
    root / "backend/document_check/extraction.php",
    root / "backend/document_check/settings.php",
    staged,
]:
    result = subprocess.run([php, "-l", str(file)], capture_output=True, text=True)
    if result.returncode:
        raise SystemExit(result.stdout + result.stderr)
if router.read_bytes() != original:
    raise SystemExit("Router changed during preparation.")
backup = audit / ("index.before-" + hashlib.sha256(original).hexdigest()[:12] + ".php")
if not backup.exists():
    backup.write_bytes(original)
for name in ["extraction.php", "settings.php", "routes.php"]:
    target = backend / "modules/document_check" / name
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.exists():
        (audit / (name + ".before")).write_bytes(target.read_bytes())
    target.write_bytes((root / "backend/document_check" / name).read_bytes())
router.write_text(text, encoding="utf-8")
print("Authenticated optional Document Check AI route installed. No secrets copied.")
