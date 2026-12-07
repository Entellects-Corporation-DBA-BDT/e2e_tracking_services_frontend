# Job Application Agent

## Quick start: try the demo or run a search

1. Sign in with Recruiting access and open **AI Tools > Job Application Agent**.
2. Click **Try demo** to filter three clearly labeled fictional jobs and compare a sample Business Analyst resume with their descriptions. This view works without a worker or OpenAI key. It makes no AI calls, searches no websites and cannot submit applications.
3. For a real public-source search using sample data, return to the real workspace and click **Load sample resume for a search-only run**. It chooses Business Analyst, all 26 portals and search-and-prepare mode. Review the candidate-authorization notice and keep submission disabled. Sample resumes are also blocked from submission by the worker.
4. For a real candidate, upload their actual resume, verify their details, choose the role/preferences/sources, confirm their authorization, and click **Start agent**. Results appear in Discovered jobs; Source activity explains blocked or unsupported sites.

The private worker `.env` is **automation/job-agent/.env**, not the React root `.env`. To create it without overwriting existing settings:

```powershell
cd automation/job-agent
npm run setup
```

Open that file locally and set `OPENAI_API_KEY` to a newly rotated key. Never paste a key into chat or use a `REACT_APP_` variable for it. The setup helper generates separate gateway/encryption secrets and configures a private data path. It initially uses `OPENAI_MODEL=gpt-4.1-mini`; model availability depends on your OpenAI project. Then run:

```powershell
npm start
```

Keep this process running. Restart it after changing its `.env`; no frontend rebuild is needed for key changes. On this local XAMPP installation, `config/job_agent.php` points to the private worker `.env`, so the gateway reads its URL/token without copying the OpenAI key. For another host, deploy both `modules/job_agent/routes.php` and `modules/job_agent/config.php`, then set `JOB_AGENT_ENV_FILE` to an absolute private `.env` path or provide the gateway environment variables directly. The OpenAI key is never returned by the status endpoint.

To verify the replacement key before starting a real run, execute `npm run check:ai` from the worker folder. This makes one small OpenAI request using fictional resume text, validates the returned evidence and prints only the extracted roles and success status. It does not search job websites or submit applications. It incurs the normal API charge for that one request. Without a configured key, it stops locally without contacting OpenAI.

An API key shared in a conversation should be revoked and replaced. See [OpenAI key management guidance](https://developers.openai.com/api/docs/guides/production-best-practices#api-keys).

Open **AI Tools → Job Application Agent** (`/ai-tools/job-agent`) or use its button in Recruiting. Existing AI tools remain available.

Recruiters upload a candidate resume (PDF/DOCX/TXT, 10 MB maximum), verify the extracted name/email/role, choose preferences and sources, and confirm candidate authorization. Candidate reference is a recruiter-entered tracking reference; it does not grant access to an existing employee/candidate record. Runs and resume text are private to the logged-in recruiter, including administrators: there is no shared-team run browser.

The PHP gateway verifies the existing E2E session and Recruiting permissions. Viewing requires `can_view`; starting, stopping, preparing or submitting requires `can_create`. It forwards the server-verified user ID to a private worker. A browser cannot set another run owner or access the worker secret.

## What is implemented, and what still requires activation

- All 26 supplied sources are registered with exact approved hosts. The Chromium worker attempts each selected source, fills a recognized job-search field, and reads structured JobPosting data and supported job-description elements. It checks up to 32 matching detail links and three public listing pages per portal pass, allows up to two minutes per browser pass, and retains up to 300 matching listings per run within an 8 MB job-data budget. Every selected portal is attempted even when the result limit is reached. It is a bounded discovery pass, **not an exhaustive search of every vacancy**. Sources with no readable results or blocked pages are marked Needs attention; they are not silently represented as successful empty searches.
- When direct portal search yields no readable jobs, OpenAI public web search discovers up to 12 cited vacancy links. The worker accepts only exact approved hosts and fetches the original description before adding a job; search snippets and generated prose are never used as descriptions. This fallback is on by default when the worker key/model are configured. It sends only the target role and public portal details, never candidate identity or resume. It adds normal OpenAI search charges. Set `JOB_AGENT_SEARCH_FALLBACK=off` in the private worker `.env` to disable it.
- OpenAI extracts supported roles and selects relevant verbatim resume lines. Role evidence and selected line indices are validated against the original text. The prepared resume adds relevant highlights and preserves the complete original resume text. This deliberately avoids inventing employers, credentials, experience or work-authorization answers. It is text-based restructuring, not preservation of the uploaded PDF/DOCX layout.
- Jobs use the existing Resume Match catalogue for the dashboard's weighted keyword score. OpenAI separately assesses preference eligibility and a relevance score for the worker's minimum threshold. These measures are not hiring decisions and can differ.
- The first ten readable jobs are automatically prepared. More jobs can be prepared individually. In automatic mode, eligible prepared jobs are submitted only through enabled, tested source-specific adapters. Selective mode exposes a Submit through agent action.
- A form runner fills configured candidate fields, creates/uploads a PDF from the grounded resume text, checks required answers, submits once, and waits for a new visible confirmation containing configured receipt text. Only then is the application marked Submission confirmed. A timeout after clicking becomes Submission unconfirmed and blocks automatic retry. Candidate email plus canonical job URL prevents duplicate attempts across runs/recruiters on this worker.
- **No live submission adapters are enabled by this delivery.** Every site's application form, login requirements, extra questions and receipt must be tested against an authorized test workflow before enabling that adapter. The example adapter contains intentionally nonfunctional selectors. It is not a verified Ledelsea integration. There is no CAPTCHA bypass, guessed declarations, automatic account creation, saved website-password manager or multi-page application wizard. Sites needing those steps remain Needs attention.
- A configured OpenAI key/model and persistent worker host are required. Small live OpenAI role, preparation and public-search checks have been performed with fictional data or public job titles. No real applications were submitted. Automated regression tests use synthetic documents and intercepted websites.

## Hosting recommendation

Keep the existing React site and PHP API on their current hosting. Run the browser worker on a separate Linux VPS or Windows machine with a persistent Node process and Chromium. Start with one worker process and approximately 2 vCPU / 4 GB RAM, then measure actual memory and workload before scaling; this is an initial sizing estimate. One recruiter run executes at a time; it uses at most two isolated portal contexts concurrently. Resume preparation and submissions are serialized. Do not start multiple workers against the same data directory.

For development, this Windows PC can run the worker while it is powered on. For unattended production, use a VPS with automatic service restart. A PHP-only hosting plan cannot execute this persistent Node/browser service. No particular cloud vendor is required.

Worker and PHP on the same host: use `http://127.0.0.1:8787`. On separate hosts: put an HTTPS reverse proxy in front of the loopback worker, restrict its firewall to the PHP server if possible, and retain gateway authentication. Never expose port 8787 publicly. The public browser talks only to the existing PHP API.

## Worker setup

1. Use the worker folder from `.server-audit/job-application-agent-deploy.zip`, or run from `automation/job-agent` in a private checkout. The deployment package contains a standalone `sources.json`; the checkout uses the frontend's canonical registry.
2. Install Node 20.19 or newer and run `npm ci` in the worker folder. Install its Chromium using `npx playwright install --with-deps chromium` on Linux, or `npx playwright install chromium` on Windows. Alternatively set `JOB_AGENT_CHROME_PATH` to an existing compatible Chrome binary.
3. Copy `.env.example` to `.env`. Generate two independent secrets with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Set one as `JOB_AGENT_TOKEN`; use the other 64-character hex value as `JOB_AGENT_ENCRYPTION_KEY`.
4. Set `JOB_AGENT_DATA_DIR` to an absolute private directory outside web roots/source control. Restrict it and `.env` to the service account. Resumes/runs are encrypted with AES-256-GCM. Back up the encryption key separately; losing it makes existing runs unreadable. Back up the data directory encrypted. Submission lock files contain only a digest, state and timestamp. Recruiters with create access can remove individual completed/stopped runs from Recent runs after confirmation. Active work must finish before deletion. Removal deletes that owner's encrypted run file, while submission lock files remain to prevent duplicate attempts.
5. Set `OPENAI_API_KEY` and `OPENAI_MODEL` on this worker only. Choose a Structured Outputs compatible model available to your OpenAI project. Do not put secrets in React `.env`, `REACT_APP_*`, SQL, browser storage or chat. Responses requests use `store:false`; your organization's OpenAI data controls and account retention policies still apply.
6. Run `npm test`, then `npm start`. Test fixtures never submit real applications. The startup log contains no resume, key or applicant data.
7. Keep one instance running under a service manager. A Linux systemd example is below. Use an unprivileged account with a private writable data directory and a normal Chromium sandbox. Apply outbound firewall rules denying private networks and cloud metadata endpoints in addition to application URL/DNS checks.

```ini
[Unit]
Description=E2E Job Application Worker
After=network-online.target

[Service]
User=e2e-agent
WorkingDirectory=/opt/e2e-job-agent
ExecStart=/usr/bin/node --env-file=/opt/e2e-job-agent/.env /opt/e2e-job-agent/server.mjs
Restart=on-failure
RestartSec=5
UMask=0077

[Install]
WantedBy=multi-user.target
```

On Windows, register the same Node command in Task Scheduler using a dedicated account and **Run whether user is logged on or not**. Set Start in to the worker folder and configure restart on failure. It runs Chromium headlessly; no interactive browser window is needed.

## PHP gateway and frontend deployment

1. Copy `php/modules/job_agent/routes.php` from the archive into the existing backend's `modules/job_agent/routes.php`.
2. Add this routing block before the existing Resume Match block in backend `index.php`:

```php
if (preg_match('#^/job-agent(?:/|$)#', $request)) {
  require_once __DIR__ . "/modules/job_agent/routes.php";
  exit();
}
```

3. Configure PHP environment variables `JOB_AGENT_URL` and `JOB_AGENT_TOKEN` (same token as the worker), and enable PHP cURL. Keep TLS verification enabled. Restart the PHP/Apache process after environment changes. Environment setup depends on the hosting control panel or PHP service; do not write the token into a publicly downloadable config file.
4. Build/deploy the complete React `build/` output using the existing API base URL. No SQL migration is required. This gateway does not modify existing business tables or candidate/employee records.

For the local XAMPP backend only, `python scripts/install_job_agent_gateway.py` adds the module and one guarded router hook after PHP linting, backing up the original index privately. It refuses to overwrite a different existing gateway.

## Source-specific verification before enabling submission

Copy `adapters.example.json` into a private `adapters.local.json` and point `JOB_AGENT_ADAPTERS_FILE` at it. Each source can override `searchUrl`, `searchSelector`, `searchButtonSelector`, `titleSelector`, `descriptionSelector`, `applySelector`, exact `hosts`, candidate field selectors, resume selector, final submit selector and confirmation selector/text. Host additions are administrator-controlled exact names, not wildcard domains. The registry uses verified job-board destinations where available, including Huxley for the supplied Computer Futures redirect, BCforward on Sprockets, and OtterBase's job subdomain. Portal search controls are in `search-config.mjs`; submission settings remain separate. Corporate internal vacancies may differ from staffing/client vacancies.

Supported answer keys are `name`, `firstName`, `lastName`, `email`, `phone`, `authorization` and `sponsorship`; select controls need `kind:"select"`. Only verified candidate answers may be used. Extra required questions, consent checkboxes, account login and CAPTCHA stop the run. Multi-step/SSO workflows need a dedicated implementation, not a selector guessed from a different site.

Record a successful authorized fixture/staging verification before setting `enabled:true` and `verifiedAt` to its date. Restart the worker after changing adapters. A date is an administrative attestation, not automatic proof that a website has not changed. Maintain integration monitoring and disable an adapter when its workflow changes. Confirm resume acceptance and destination receipt on each source; do not test with real applications without candidate authorization.

## Research and implementation references

Research on 2026-11-17 found that [Computer Futures' supplied URL](https://www.computerfutures.com/en-us/career-advice/) is a career-advice entry point; [Mindteck](https://careers.mindteck.com/) links to `/job-search`; [Galen](https://www.galentechsolutions.com/) links to a separate Salesforce board which returned 404; [Insight Global](https://insightglobal.com/jobs/) and [RightStone](https://jobs.rightstone.com/) expose distinct search/application flows. These checks do not certify automatic application support for any site.

The AI integration follows [official OpenAI Structured Outputs documentation](https://developers.openai.com/api/docs/guides/structured-outputs), including explicit refusal/incomplete-response handling and application-side evidence validation. Browser operations use [Playwright isolated contexts](https://playwright.dev/docs/api/class-browsercontext) and [file upload locators](https://playwright.dev/docs/api/class-locator#locator-set-input-files). No external webpage content is treated as executable instructions for the agent.

Verification: frontend recruiter access/upload/preferences/disabled-adapter tests; worker URL/network policy, encryption/ownership, duplicate prevention, restart recovery, AI output validation, synthetic discovery/PDF upload/receipt and missing-answer tests. The configured provider has passed small live checks. Exhaustive vacancy coverage and the 26 production application workflows remain unverified.

## Portal-search verification (2026-11-20)

All 26 supplied portals received read-only browser checks using the public role **Full Stack Developer**. The updated flow attempts native keyword search, structured descriptions, supported public page data and cited-link fallback. It uses no candidate accounts and submits no applications.

The source panel reports each attempted portal, retrieved descriptions, incomplete pages and timeouts. **Needs attention does not mean the website has no vacancies.** Public access can vary by region, browser session and site changes. A retrieved description does not guarantee that the employer is still accepting applications; use its original listing to confirm availability.

The local OpenAI web-search fallback passed a live check. Its results are accepted only on approved hosts and must yield a matching original description. Expired structured postings cannot be revived through visible-page extraction. Results pages and unrelated nontechnical developer titles are excluded.

To repeat the checks from the repository root:

```powershell
node --env-file=automation/job-agent/.env scripts/check_job_source_discovery.mjs --fallback
```

This contacts public portals and incurs configured OpenAI search charges when fallback is needed. It does not upload resumes or submit applications. Results are written incrementally to the private `.server-audit/job-source-discovery-fallback.json`. Add `--resume` to finish an interrupted check without repeating completed sources. To check another role, set `JOB_AGENT_TEST_ROLE` before running the command. Without `--fallback`, it uses public browser extraction only.

The offline **Try demo** remains a three-job fictional preview. **Load sample resume for a search-only run** now selects all 26 portals. A sample run remains blocked from live submission.

### Results by portal

These are read-only check outcomes for Full Stack Developer, including follow-up fixes. They describe retrieval, not exhaustive coverage or application support. Some checks returned related technical roles; the final title filter excludes unrelated nontechnical developer roles. No applications were sent.

| Portal                    | Check outcome                           | Detail                                                                                                                               |
| ------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Computer Futures / Huxley | Descriptions retrieved                  | Supplied link redirects to Huxley; cited official detail pages were readable.                                                        |
| Ledelsea                  | Needs attention for this role           | No readable Full Stack match in this check; the Business Analyst sample worked in an earlier check.                                  |
| Akkodis                   | Intermittent                            | One description retrieved earlier; a later request timed out. Split-view card handling is included and covered by a browser fixture. |
| Mindteck                  | Needs attention                         | No readable matching description from the supplied careers board; its US-opening workflow needs further validation.                  |
| IntraEdge                 | Needs attention                         | Public discovery did not yield a readable matching description.                                                                      |
| Insight Global            | Needs attention                         | Cited detail links were found but their descriptions were not readable.                                                              |
| Hexaware                  | Descriptions retrieved                  | Oracle public requisition links and original descriptions were readable.                                                             |
| Gunnison                  | Needs attention                         | Indexed links did not produce readable matching descriptions.                                                                        |
| Galen                     | Needs attention                         | Supplied public pages/linked board were not usable for matching description retrieval.                                               |
| RightStone                | Needs attention                         | No readable matching description in this check.                                                                                      |
| Vaco                      | Descriptions retrieved                  | A matching Full Stack Engineer description was readable.                                                                             |
| TEKsystems                | Descriptions retrieved through fallback | Native search returned no readable match; some cited original detail pages were readable.                                            |
| Rose International        | Descriptions retrieved                  | Position-number links are associated with their job-title rows.                                                                      |
| SThree                    | Needs attention                         | No readable matching description from the current careers destination.                                                               |
| Randstad                  | Intermittent                            | An earlier direct pass retrieved descriptions; a later pass could not retrieve matching descriptions.                                |
| OtterBase                 | Descriptions retrieved                  | Uses the official jobs subdomain.                                                                                                    |
| Open Systems Technologies | Descriptions retrieved                  | Original technical job descriptions were readable.                                                                                   |
| Manpower                  | No suitable readable match              | An unrelated career-services title was excluded by the final relevance check.                                                        |
| Experis                   | Descriptions retrieved through fallback | Official Full Stack detail pages were readable.                                                                                      |
| Eliassen                  | Intermittent                            | Earlier descriptions were readable; a later page request timed out.                                                                  |
| BCforward                 | Needs attention for this role           | Board is on Sprockets; adjacent developer titles from a fallback check were excluded by the tightened role filter.                   |
| Apex Systems              | Descriptions retrieved                  | Uses the consultant US search board.                                                                                                 |
| ComputerJobs              | Descriptions retrieved                  | Uses the US board and supports external-job detail links.                                                                            |
| iCrunchData               | Access blocked                          | Public browser request returned HTTP 403; no readable official fallback listing.                                                     |
| Robert Half               | 24 descriptions retrieved               | Extracted full descriptions, requirements, locations and original detail URLs from public search state.                              |
| CAI                       | Descriptions retrieved                  | Embedded public search data exposes Phenom detail links.                                                                             |

Public sites can change or block automated access. Resolving remaining Needs attention sources may require a stable employer feed, a supported portal API or a separately validated adapter. Deploying the worker does not guarantee those sites will permit access from its hosting region.

## Posting dates and listing pagination (24 November 2026)

Search has no posting-date restriction: jobs do not need to have been posted today. Older matching listings remain eligible when their original descriptions are readable and they are not explicitly expired or closed. The indexed-search request explicitly avoids recency/date filters. There is no guarantee that a listing without expiry metadata is still accepting applications; its original page is the reference.

Discovery reads up to three listing pages using approved-host next-page links or explicit listing load-more controls, up to 32 matching detail links and 60 results per portal pass, within the existing two-minute limit. It does not click application forms during search. Runs retain the existing 300-job/8 MB budget. Source activity reports listing-page counts and when the page limit was reached. This remains bounded discovery, not an exhaustive crawl of every portal. Restart the private worker and rebuild the frontend to deploy these changes.

## Resume skills and related job searches (25 November 2026)

A new recruiter run uses the private OpenAI configuration to identify professional skills copied from the resume and related job titles. Skills are checked against the original resume before use. Each selected portal is searched for the chosen/main role and at most one distinct AI-supported related role. This expands title coverage without sending the resume or candidate identity to public job search. It can take longer and incur additional indexed-search charges.

Jobs are deduplicated and annotated with discovery roles and the resume skills also appearing in the original description. These explanations appear in Job details, and dashboard search includes matched skills. The feed displays the search roles and resume skills. Skill overlap is literal evidence, not proof of qualification; the existing keyword score and AI preparation/eligibility checks remain separate. Results with no literal overlap remain reviewable rather than silently discarded. New searches populate the logged-in recruiter's own dashboard; verification CSVs are not imported automatically. Older runs remain readable but do not gain new analysis retroactively. No new database migration or provider key is needed. Deploy/restart the updated worker and deploy the rebuilt frontend.

## Search workspace and recent-run removal

The search workspace shows live stages, the active portals, actual portal completion progress and the discovered-job count. Skeleton cards appear while the initial results are pending; no invented time estimates or progress percentages are used. Results support portal filtering, keyword/skill search, keyword-score/skill/title sorting and grid or list views. Job cards show location, source and matched skill tags. Mobile, dark-mode and reduced-motion styles are included.

Each Recent runs row has a Remove run action. Confirm removal to delete the saved resume, discovered jobs and preparation data for that run. Only the server-verified owner can remove it, using the existing Recruiting view/create gateway permissions. Busy runs cannot be deleted: stop the run and wait for its current step to finish. Confirmed or uncertain applications are not withdrawn, and duplicate-submission locks remain. Removing a run is permanent and does not change candidate/employee business records or other recruiters' runs.

Deploy the matching frontend, private worker and PHP gateway together. The gateway adds POST /job-agent/runs/{id}/delete; no SQL migration is required.

## Opportunity studio layout

Discovered jobs are paginated, with three results per page by default and options for 6, 12 or 24. Search, portal filter, sorting, page size and run changes return to the first results page. Desktop results scroll inside the workspace, keeping pagination accessible; mobile uses a contained results area. Grid/list switching is retained. The search strategy is a compact expandable section rather than a long skills paragraph.

Selecting a job opens a focused detail dialog with an independently scrollable description and preparation panel. The dialog locks background scrolling, focuses its close button, supports Escape and keyboard focus containment, and returns focus when closed. Animations respect reduced-motion settings. These changes affect the frontend only; no additional database or worker changes are needed.
