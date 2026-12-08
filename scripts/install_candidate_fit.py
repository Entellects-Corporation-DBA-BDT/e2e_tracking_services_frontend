"""Install the Candidate Fit PHP module into local XAMPP, preserving router contents."""
from pathlib import Path
import subprocess,hashlib
root=Path(__file__).resolve().parents[1];backend=Path('C:/xampp/htdocs/E2E_Tracking');php='C:/xampp/php/php.exe'
router=backend/'index.php';original=router.read_bytes();text=original.decode('utf-8-sig')
hook="if (preg_match('#^/candidate-fit(?:/|$)#', $request)) {\n    require_once __DIR__.'/modules/candidate_fit/routes.php';\n    exit;\n}\n\n"
if 'modules/candidate_fit/routes.php' not in text:
 marker="if (preg_match('#^/document-check(?:/|$)#', $request)) {"
 if text.count(marker)!=1:raise SystemExit('Router anchor missing or ambiguous; no files changed.')
 text=text.replace(marker,hook+marker,1)
audit=root/'.server-audit/candidate-fit-install';audit.mkdir(parents=True,exist_ok=True)
staged=audit/'index.staged.php';staged.write_text(text,encoding='utf-8')
files=list((root/'backend/candidate_fit').glob('*'))
for file in [*filter(lambda p:p.suffix=='.php',files),staged]:
 result=subprocess.run([php,'-l',str(file)],capture_output=True,text=True)
 if result.returncode:raise SystemExit(result.stdout+result.stderr)
if router.read_bytes()!=original:raise SystemExit('Router changed while preparing installation.')
backup=audit/('index.before-'+hashlib.sha256(original).hexdigest()[:12]+'.php')
if not backup.exists():backup.write_bytes(original)
for file in files:
 target=backend/'modules/candidate_fit'/file.name;target.parent.mkdir(parents=True,exist_ok=True)
 if target.exists():(audit/(file.name+'.before')).write_bytes(target.read_bytes())
 target.write_bytes(file.read_bytes())
router.write_text(text,encoding='utf-8');print('Candidate Fit module installed locally; router backed up; no secrets copied.')
