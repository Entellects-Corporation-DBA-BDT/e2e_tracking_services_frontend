"""Local auth/permission checks against an isolated existing test database; no real AI calls."""
import os,json,socket,subprocess,time,urllib.request,urllib.error
from pathlib import Path
root=Path(__file__).resolve().parents[1];audit=root/'.server-audit';backend=Path('C:/xampp/htdocs/E2E_Tracking');php='C:/xampp/php/php.exe'
meta=json.loads((audit/'teamflow-test-db.json').read_text());assert meta['database'].startswith('e2e_teamflow_verify_')
env=os.environ.copy();env['DB_NAME']=meta['database'];env['OPENAI_API_KEY']='synthetic-test-not-a-real-key-12345'
fixtures=subprocess.run([php,str(audit/'teamflow-test-fixtures.php')],env=env,capture_output=True,text=True,check=True)
users=json.loads(fixtures.stdout.lstrip('\ufeff'))
router=audit/'candidate-fit-test-router.php';router.write_text("<?php $_SERVER['SCRIPT_NAME']='/index.php';require "+json.dumps(str(backend/'index.php').replace('\\','/'))+";")
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
log=(audit/'candidate-fit-gateway.log').open('wb');process=subprocess.Popen([php,'-d','display_errors=0','-S','127.0.0.1:'+str(port),'-t',str(backend),str(router)],env=env,stdout=log,stderr=log,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
def call(path,who=None,body=None,expected=200):
 headers={'Content-Type':'application/json'}
 if who:headers['Authorization']='Bearer '+users[who]['token']
 request=urllib.request.Request('http://127.0.0.1:'+str(port)+path,data=json.dumps(body).encode() if body is not None else None,headers=headers)
 try:
  with urllib.request.urlopen(request,timeout=10) as response:code=response.status;data=json.load(response)
 except urllib.error.HTTPError as error:code=error.code;data=json.load(error)
 assert code==expected,(path,code,data);return data
try:
 time.sleep(1)
 call('/candidate-fit/status',expected=401);call('/candidate-fit/status','a',expected=403)
 status=call('/candidate-fit/status','admin');assert status['data']['aiReady'] is True and status['data']['model']=='gpt-4o-mini';assert 'key' not in json.dumps(status).lower()
 call('/candidate-fit/analyze','admin',{},422);call('/candidate-fit/analyze','admin',{'resumeText':'valid','requirementText':[]},422)
 call('/candidate-fit/unknown','admin',expected=404)
 print('Gateway checks passed: anonymous 401, unprivileged 403, recruiter status 200, invalid input 422, unknown route 404; no key disclosure or live AI calls.')
finally:process.terminate();process.wait(timeout=10);log.close()
