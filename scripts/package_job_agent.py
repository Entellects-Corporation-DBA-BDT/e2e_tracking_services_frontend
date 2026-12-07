"""Create a secret-free deployment archive with a standalone worker and PHP gateway."""

from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
out = root / ".server-audit/job-application-agent-deploy.zip"
out.parent.mkdir(exist_ok=True)
with ZipFile(out, "w", ZIP_DEFLATED) as archive:
    worker = root / "automation/job-agent"
    for item in worker.rglob("*"):
        relative = item.relative_to(worker)
        if (
            not item.is_file()
            or "node_modules" in relative.parts
            or item.name in {".env", "adapters.local.json"}
        ):
            continue
        if item.suffix not in {".mjs", ".json", ".example"}:
            continue
        archive.write(item, "worker/" + relative.as_posix())
    archive.write(root / "src/features/jobAgent/sources.json", "worker/sources.json")
    archive.write(root / "backend/job_agent/routes.php", "php/modules/job_agent/routes.php")
    archive.write(root / "backend/job_agent/config.php", "php/modules/job_agent/config.php")
    archive.write(root / "docs/job-application-agent.md", "SETUP.md")
    for name in ["e2e-job-agent.service", "nginx-location.conf"]:
        archive.write(root / "deploy/job-agent" / name, "deploy/" + name)
    archive.write(root / "docs/deployments/IONOS_Job_Agent_Deployment.txt", "IONOS_DEPLOYMENT.txt")
print("Created secret-free worker/gateway deployment archive.")
