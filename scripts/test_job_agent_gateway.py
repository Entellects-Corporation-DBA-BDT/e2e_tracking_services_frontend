"""Exercise gateway auth using an isolated fixture database and an intercepted worker."""

import json, os, socket, subprocess, threading, time, urllib.request, urllib.error, secrets
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
AUDIT = ROOT / ".server-audit"
BACKEND = Path("C:/xampp/htdocs/E2E_Tracking")
PHP = "C:/xampp/php/php.exe"
meta = json.loads((AUDIT / "teamflow-test-db.json").read_text())
assert meta["database"].startswith("e2e_teamflow_verify_")
env = os.environ.copy()
env["DB_NAME"] = meta["database"]
env["JOB_AGENT_TOKEN"] = secrets.token_hex(32)
users = json.loads(
    subprocess.run(
        [PHP, str(AUDIT / "teamflow-test-fixtures.php")],
        env=env,
        capture_output=True,
        text=True,
        check=True,
    ).stdout.lstrip("\ufeff")
)
seen = []


class Worker(BaseHTTPRequestHandler):
    def do_GET(self):
        seen.append(
            {
                "owner": self.headers.get("X-E2E-User"),
                "authorization": self.headers.get("Authorization"),
            }
        )
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(b'{"success":true,"data":{"workerReady":true,"aiReady":false}}')

    def log_message(self, *args):
        pass


worker = ThreadingHTTPServer(("127.0.0.1", 0), Worker)
threading.Thread(target=worker.serve_forever, daemon=True).start()
env["JOB_AGENT_URL"] = "http://127.0.0.1:" + str(worker.server_port)
router = AUDIT / "job-agent-test-router.php"
router.write_text(
    "<?php $_SERVER['SCRIPT_NAME']='/index.php';require "
    + json.dumps(str(BACKEND / "index.php").replace("\\", "/"))
    + ";",
    encoding="utf-8",
)
with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
log = (AUDIT / "job-agent-gateway-test.log").open("wb")
server = subprocess.Popen(
    [PHP, "-d", "display_errors=0", "-S", f"127.0.0.1:{port}", "-t", str(BACKEND), str(router)],
    env=env,
    stdout=log,
    stderr=log,
    creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
)
base = f"http://127.0.0.1:{port}"


def request(path, who=None, expected=200):
    headers = {"Authorization": "Bearer " + users[who]["token"]} if who else {}
    req = urllib.request.Request(base + path, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=10) as response:
            code = response.status
            body = response.read()
    except urllib.error.HTTPError as e:
        code = e.code
        body = e.read()
    assert code == expected, (path, code, body[:200])
    return json.loads(body)


try:
    for _ in range(80):
        try:
            request("/job-agent/status", expected=401)
            break
        except OSError:
            time.sleep(0.1)
    request("/job-agent/status", "a", 403)
    assert not seen
    assert request("/job-agent/status", "admin")["data"]["workerReady"]
    assert seen[-1]["owner"] == str(users["admin"]["id"])
    assert seen[-1]["authorization"] == "Bearer " + env["JOB_AGENT_TOKEN"]
    request("/job-agent/../../secret", "admin", 404)
    # Deny profile explicitly for a synthetic candidate, while attempting an edit/manage grant.
    # The baseline must restore OWN view only, never employee directory or edit privileges.
    fixture = AUDIT / "own-profile-denial-fixture.php"
    fixture.write_text(
        """<?php
if(PHP_SAPI!=='cli'||!str_starts_with((string)getenv('DB_NAME'),'e2e_teamflow_verify_'))exit(2);
require 'C:/xampp/htdocs/E2E_Tracking/config/db.php';
$uid=(int)$argv[1];$rid=(int)$conn->query("SELECT id FROM resources WHERE resource_name='profile'")->fetch_assoc()['id'];
$s=$conn->prepare("INSERT INTO user_permissions(user_id,resource_id,can_view,can_edit,can_manage,data_scope) VALUES(?,?,0,1,1,'ALL') ON DUPLICATE KEY UPDATE can_view=0,can_edit=1,can_manage=1,data_scope='ALL'");$s->bind_param('ii',$uid,$rid);$s->execute();echo 'done';
""",
        encoding="utf-8",
    )
    subprocess.run(
        [PHP, str(fixture), str(users["a"]["id"])],
        env=env,
        capture_output=True,
        text=True,
        check=True,
    )
    profile = request("/auth/me", "a")
    resource = next(x for x in profile["resources"] if x["resource"] == "profile")
    assert (
        resource["permissions"]["view"]
        and not resource["permissions"]["edit"]
        and not resource["permissions"]["manage"]
        and resource["scope"] == "OWN"
    )
    request("/teamflow/profile", "a")
    request("/employees", "a", 403)
    request("/teamflow/candidates/" + str(users["b"]["candidate_id"]) + "/profile", "a", 403)
    print(
        "Gateway JWT/recruiting checks, verified owner forwarding and OWN-only profile fallback passed on isolated fixtures."
    )
finally:
    server.terminate()
    server.wait(timeout=5)
    worker.shutdown()
    worker.server_close()
    log.close()
