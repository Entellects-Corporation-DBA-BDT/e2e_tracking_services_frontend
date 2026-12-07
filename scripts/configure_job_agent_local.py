"""Connect local PHP to the private worker .env without copying any secret values."""

from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
BACKEND = Path("C:/xampp/htdocs/E2E_Tracking")
PHP = "C:/xampp/php/php.exe"
source = ROOT / "backend/job_agent/routes.php"
target = BACKEND / "modules/job_agent/routes.php"
new = source.read_text(encoding="utf-8").replace("\r\n", "\n")
block = """$envFile=getenv('JOB_AGENT_ENV_FILE')?:null;
$pointer=__DIR__.'/../../config/job_agent.php';
if(!$envFile&&is_file($pointer)){$settings=require $pointer;if(is_array($settings))$envFile=$settings['env_file']??null;}
$settings=jobAgentSettings($envFile);
$base=rtrim($settings['JOB_AGENT_URL']??'','/');$secret=$settings['JOB_AGENT_TOKEN']??'';"""
old_expected = new.replace("require_once __DIR__.'/config.php';\n", "").replace(
    block, "$base=rtrim(getenv('JOB_AGENT_URL')?:'','/');$secret=getenv('JOB_AGENT_TOKEN')?:'';"
)
old = target.read_text(encoding="utf-8").replace("\r\n", "\n")
if old not in [new, old_expected]:
    raise SystemExit("Local gateway has other changes. No files overwritten.")
helper = BACKEND / "modules/job_agent/config.php"
pointer = BACKEND / "config/job_agent.php"
pointer_text = (
    "<?php\nreturn ['env_file'=>" + repr((ROOT / "automation/job-agent/.env").as_posix()) + "];\n"
)
if pointer.exists() and pointer.read_text(encoding="utf-8") != pointer_text:
    raise SystemExit("Existing gateway pointer differs. No files overwritten.")
helper_source = ROOT / "backend/job_agent/config.php"
if helper.exists() and helper.read_bytes() != helper_source.read_bytes():
    raise SystemExit("Existing gateway settings helper differs. No files overwritten.")
for file in [source, helper_source]:
    subprocess.run([PHP, "-l", str(file)], capture_output=True, check=True)
backup = ROOT / ".server-audit/job-agent-gateway/routes.before-env.php"
backup.parent.mkdir(parents=True, exist_ok=True)
if not backup.exists():
    backup.write_bytes(target.read_bytes())
helper.write_bytes(helper_source.read_bytes())
target.write_bytes(source.read_bytes())
pointer.write_text(pointer_text, encoding="utf-8")
subprocess.run([PHP, "-l", str(pointer)], capture_output=True, check=True)
print(
    "Local PHP gateway now reads URL/token from the private worker .env. No secrets printed or copied into PHP."
)
