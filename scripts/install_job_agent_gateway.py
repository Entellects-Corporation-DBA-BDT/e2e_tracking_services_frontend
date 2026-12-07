"""Install the additive local PHP gateway, preserving the router and existing modules."""

from pathlib import Path
import hashlib, subprocess

ROOT = Path(__file__).resolve().parents[1]
BACKEND = Path("C:/xampp/htdocs/E2E_Tracking").resolve()
PHP = Path("C:/xampp/php/php.exe")
source = ROOT / "backend/job_agent/routes.php"
target = BACKEND / "modules/job_agent/routes.php"
helper_source = ROOT / "backend/job_agent/config.php"
helper = BACKEND / "modules/job_agent/config.php"
if helper.exists() and helper.read_bytes() != helper_source.read_bytes():
    raise SystemExit("Existing gateway settings helper differs. Review it before updating.")
subprocess.run([str(PHP), "-l", str(helper_source)], check=True, capture_output=True)
router = BACKEND / "index.php"
hook = "if (preg_match('#^/job-agent(?:/|$)#', $request)) {\n    require_once __DIR__.'/modules/job_agent/routes.php';\n    exit;\n}\n\n"
original = router.read_bytes()
text = original.decode("utf-8-sig").replace("\r\n", "\n")
marker = "if (preg_match('#^/resume-match(?:/|$)#', $request)) {"
if "modules/job_agent/routes.php" in text:
    if not target.exists() or target.read_bytes() != source.read_bytes():
        raise SystemExit("Existing gateway differs. Review it before updating.")
    if not helper.exists():
        helper.write_bytes(helper_source.read_bytes())
    print("Gateway already installed.")
    raise SystemExit(0)
if text.count(marker) != 1:
    raise SystemExit("Router anchor changed. No files were changed.")
patched = text.replace(marker, hook + marker, 1)
audit = ROOT / ".server-audit/job-agent-gateway"
audit.mkdir(parents=True, exist_ok=True)
staged = audit / "index.php"
staged.write_text(patched, encoding="utf-8")
for item in [source, staged]:
    subprocess.run([str(PHP), "-l", str(item)], check=True, capture_output=True)
if hashlib.sha256(router.read_bytes()).digest() != hashlib.sha256(original).digest():
    raise SystemExit("Router changed during preparation. No files were changed.")
backup = audit / "index.before.php"
if not backup.exists():
    backup.write_bytes(original)
target.parent.mkdir(parents=True, exist_ok=True)
try:
    helper.write_bytes(helper_source.read_bytes())
    target.write_bytes(source.read_bytes())
    router.write_bytes(patched.encode("utf-8"))
except Exception:
    router.write_bytes(original)
    if target.exists():
        target.unlink()
    raise
print("Installed Job Agent module and one routing hook. Existing modules preserved.")
