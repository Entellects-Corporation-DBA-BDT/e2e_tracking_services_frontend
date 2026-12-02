# Recruiting Document Check

> Current workspace (2 December 2026): Document Check now opens only the state-selected driving-license checker. Front-only, back-only and full review use the imported consistency rules; OCR reading is only a field-entry aid and does not contribute score/error findings. The old package-review implementation is retained in source but is no longer offered on this page.


Open Recruiting > Document Check, or the recruiting resource route followed by /document-check. It inherits the Recruiting view permission and E2E session. This is a local document-review aid, not a fake/original classifier, certified identity check, malware scanner or immigration/work-eligibility decision.

## Local processing and privacy

PDF/JPEG/PNG contents are read entirely in the browser. English Tesseract.js 6.0.1 runs in a Web Worker using self-hosted worker, WebAssembly and language files. No OCR key, cloud OCR service, Supabase configuration, PHP upload endpoint or database migration is required. OCR language-model caching is disabled. Files, extracted text and review marks stay in tab memory and are cleared by the Clear session action, leaving the page or closing/reloading the tab. The application does not send document contents to its backend. Other extensions or scripts running in the same browser are outside this module's control.

Reference name/DOB are optional. Fields and rule flags are suggestions requiring visual confirmation: OCR can omit or misread data, dates assume MM/DD/YYYY or supported labelled formats, and document templates differ. Missing fields mean not recognised, not necessarily absent. Expiry flags do not establish immigration status. I-94 admit-until entries can use D/S. Photo-ID appearance and all pages must still be reviewed by a trained person. The manual review checkbox is a session marker and is not a certification.

Supported categories: driving licence, I-94, travel history, visa copy. The H-1B checkbox organises the upload panel and does not prescribe which documents a person must provide. Each type accepts up to two files. Include both sides of a two-sided document. Limits: 8 MB per file, 32 MB total, 5 PDF pages per file, 20-megapixel images, 6-megapixel rendered canvases and a four-minute review timeout. Scanned PDF pages use OCR; sufficiently readable embedded text is extracted directly. English printed text is supported; handwriting, glare, seals, complex layouts and foreign scripts can require manual review.

Checks cover signatures/extensions/MIME consistency, readability, selected labelled fields, optional name/DOB comparison, valid calendar dates, past labelled expiry dates, and byte-identical duplicate uploads. SHA-256 hashes stay in memory. No forensic alteration detection, barcode authentication, issuer connection or authoritative identity verification is performed. No numeric authenticity score is provided.

Document/reference numbers and birth dates are masked until explicitly revealed. Extracted text is available in a closed-by-default disclosure. Image previews are hidden until sensitive values are explicitly revealed and are rasterised without active PDF content; the first-page preview is not a review of all pages. Preview object URLs are revoked when results are cleared or the page is unmounted. The JSON summary excludes recognised personal fields, filenames, document text, images and fingerprints; it includes technical findings and review marks. Downloaded reports are retained on the user's device until the user removes them.

## Deployment

1. Use HTTPS (localhost is supported for development).
2. Run npm ci, then npm run build. Existing prestart/prebuild hooks call scripts/sync_document_check_assets.js automatically.
3. Deploy the complete build output, including document-check/ocr/worker.min.js, document-check/ocr/core/*, document-check/ocr/lang/eng.traineddata.gz and the existing resume-match/pdf.worker.min.mjs.
4. Serve JavaScript as JavaScript, .wasm as application/wasm and .gz model files as binary/gzip files. Do not replace missing asset responses with SPA index.html. Do not add Content-Encoding: gzip to the already compressed language file in a way that causes the browser to transparently decompress it before the OCR loader reads it.
5. If CSP is configured, allow same-origin workers, model/core fetches and WebAssembly execution as required by your browser/CSP. Previews use blob: images. No CDN is required.
6. Keep generated OCR assets out of Git; they are generated from pinned dependencies by the hook. Both package.json and package-lock.json must accompany source builds. No separate backend service is installed.

Document correctness needs issuer/original-record checks. The official CBP site is https://i94.cbp.dhs.gov/; users access it separately and this module does not automatically submit candidate data there.

## Verification

11 focused Jest tests passed for validation, dates, field comparison, duplicate detection, masking, preview reveal, cancellation and clearing. The production build passed with only existing unrelated repository warnings. The Chrome check uses synthetic (non-identity) fixtures and actual OCR, confirming image OCR, scanned-PDF OCR, embedded text, self-hosted engine/model loading, masked fields, redacted summary export, mobile fit, dark theme and clearing on reload. Run the optional development helper with node scripts/verify_document_check_browser.js after building; it uses API fixtures and does not upload real identity documents.


## Name-reading improvements

Name reading supports split First/Given and Last/Surname labels, standalone NAME labels without a colon, beneficiary columns on approval paperwork, and licence field codes 1/2. Low-quality scans are retried at rotated orientations and with sparse-text segmentation; the page preview follows the chosen orientation. Licence position-based readings and partial names require explicit manual confirmation. Names are never inferred from filenames or copied from other documents. CBP year/month-name/day dates are supported; printed OMB form expiration dates on I-94/travel records are not treated as the traveller document expiry. Some travel-history layouts do not print a name, so the module explains the missing name instead of inventing one.

The name-reading update passed 18 focused tests. A separate private Chrome run processed four locally supplied PDFs without exporting their text or taking screenshots: names were recognised in the licence, H-1B paperwork and I-94; the travel-history layout had no recognised name and remains subject to document-number/manual checks. Some other fields in low-quality scans still need visual review. Local sample PDFs are excluded from Git and are not included in the React build.


## DocCheckLatest integration (December 2026)

The default workspace at `/ai-tools/document-check` is now **License consistency**. **Document package review** retains the existing driving-licence, I-94, travel-history and visa review workflow.

Reference: https://github.com/beedatatech2024/DocCheckLatest, commit `7b4bf221eb6f1c7a3e6c220a7a6feddb1e924e8e`. The repository's printed-field validation modules and PDF report were adapted from TypeScript/Deno into local React JavaScript under `src/features/documentCheck/licenseRules`. The remote Supabase edge function, API credentials, rate-limit migration and Tailwind/Vite application were not installed. This local review does not perform an authoritative issuer lookup.

### Using automatic fields

1. Open Document Check and select Front only, Back only, or Front + back.
2. Upload a clear JPG/PNG or PDF for each available side. Extraction starts immediately. Separate front/back uploads avoid guessing which PDF page belongs to which side; combine additional pages for one side into its PDF. Existing limits apply: 8 MB, five PDF pages, English printed OCR, four-minute processing limit.
3. Check the detected state and every editable field. The form marks detected and edited values. Unrecognised fields remain blank; dates are normalised only when valid. A new upload replaces that side's fields, including clearing previously recognised values that are absent in the replacement. Front values are not copied into missing back fields.
4. Expand the rasterised first-page preview or extracted text if needed. Review all original pages. Confirm visual card features yourself; OCR does not determine star colour, holograms or card authenticity.
5. Correct fields, confirm that you compared them with the document, then select Check consistency. Changing a field clears the previous result and requires confirmation again. Missing values and unsupported rules remain subject to manual review.
6. Download the PDF summary if needed. It masks identifiers in both the summary values and diagnostic text. Clear session when finished; switching tool panels or reloading also discards local fields and files.

Detailed configured rules are provided for Illinois, Georgia and Texas. Other states and DC have limited generic checks. These are the reference repository's configured heuristics, not independently certified state requirements. Local fixes prevent Illinois-only class/form-series rules from being applied to other states and prevent unknown or non-M/F sex markers from receiving an unsupported encoded-value verdict. Unassessed checks keep the overall result in manual review. The upstream Texas sample test expected an overall pass despite skipped checks; the local test expects manual review consistently with the reference engine's aggregation rule.

### Running locally

Use the existing application's `npm start` command and open `http://localhost:3000/ai-tools/document-check`. No new dependency, API key, PHP module, Supabase service or database migration is required for this feature. `npm run build` copies the existing self-hosted OCR/PDF assets through the project's prebuild hook. Deploy the complete build folder, including those assets. The wider E2E application keeps its existing PHP configuration.

### Verification for this update

The focused test suite covers imported state-rule cases, labelled extraction, date formats, missing data, independent front/back evidence, correction/confirmation invalidation, cancellation, clearing, and the existing document-package tests. The optional `node scripts/verify_doccheck_update_browser.mjs` helper uses fictional documents with the actual local OCR engine and PDF reader. It checks image extraction, PDF extraction, editing, PDF export, mobile/dark layouts and session clearing without submitting identity documents to an external service. Private test artifacts go to `.server-audit/doccheck-update-browser`.

Validation outcome: 41 tests across six focused suites passed. The production build completed with lint/Browserslist warnings. The compiled Chrome check passed actual image OCR, embedded-text PDF extraction, scanned-PDF OCR, editable-field correction, PDF report generation, mobile/dark layouts, clear/reload behaviour, and access to the original document-package workspace, with no browser runtime errors.

### Compact workspace layout

The license workspace fits the available application viewport. Its compact header, state/comparison controls and confirmation/actions stay visible while the editable document fields and review findings scroll inside their own panels. Smaller screens use Document fields / Review results tabs; running checks opens the results panel. Reduced-motion settings are respected.


### Pinned document and optional AI preparation (2 December 2026)

The title bar has been removed to free space. After reading an upload, its first-page raster preview appears above the scrollable fields and remains fixed when those fields scroll. Front/back preview controls and Open full size allow comparison with editable values. Local extraction now avoids mistaking document headings or other field labels for a license number and supports labelled feet/inches height values.

Optional AI-assisted extraction has been prepared in `backend/document_check/routes.php`, `backend/document_check/extraction.php` and `src/api/documentCheckApi.js`. **The PHP endpoint is not installed or activated:** automatic approval review rejected installation pending explicit approval to transfer identity-document images to OpenAI. No live AI document request was performed in this update. The local browser workflow remains usable without AI. The checkbox stays disabled unless an authenticated recruiter has a configured server endpoint.

If approved and installed, the checkbox is off by default. Enabling it before an upload allows the first-page raster preview to be sent through the authenticated PHP endpoint to OpenAI. The server reads the existing private worker env pointer or DOCUMENT_CHECK_ENV_FILE; OPENAI_API_KEY never enters the React bundle. DOCUMENT_CHECK_MODEL can override OPENAI_MODEL. Requests use the Responses API, structured output, `store:false`, bounded image size, server-side permission checks and per-account throttling. No document or extraction is written to disk by this endpoint; provider processing/retention is governed by the configured OpenAI account. Only a raster image is sent; additional PDF pages are still processed locally. Fields absent from the image remain blank. AI output always needs visual review, and failed AI requests preserve local OCR values.

Reference: [OpenAI image-input documentation](https://developers.openai.com/api/docs/guides/images-vision). The server implementation is prepared for review; it does not represent completed deployment or a live API verification.

Pinned-preview verification: 12 focused tests passed. The production build completed with warnings. Chrome verified local image/text-PDF/scanned-PDF extraction, unchanged preview position while fields scroll, removal of the title bar, field editing, PDF export, mobile/dark layouts, clearing and legacy package access, with no runtime errors. PHP syntax and offline extraction-helper checks passed. AI installation and live identity-image transfer remain unapproved and were not performed.


### Driving-license-only update and AI status

The user subsequently requested AI activation using the private env file. The authenticated `/document-check/status` and `/document-check/extract` routes are now installed in the local PHP backend. Installation preserves a router backup under `.server-audit/document-check-gateway`. Both routes reject unauthenticated requests with 401. The server reads the existing private job-agent env pointer; no key is copied into React or PHP source. A small fictional-image live test reached OpenAI but was rejected with HTTP 401 / `expired_secret_key`. Replace OPENAI_API_KEY with a newly generated active key in `automation/job-agent/.env`; saving the file is sufficient for PHP to read it on the next request. Do not paste keys into chat. Revoke any key exposed in chat.

To use AI: sign in with Recruiting view/create permission, enable AI-assisted auto-fill, then upload/reupload the appropriate side. AI mode rasterises the first page and sends it directly to the configured vision model without running local image OCR first. The model returns only visible printed fields. Dates, returned field names and lengths are validated, and every value stays editable. If the key is invalid/expired or quota is unavailable, the page explains that service error; it does not turn OCR confidence into a document verdict. AI does not infer authenticity or absent values. Manual entry and local reading remain available when AI is off.

After upload, each large drop zone is replaced by a compact Reupload control. The image stays pinned above the denser field grid. The selected state is preserved when another document is uploaded. Front-only results contain only front checks; back-only results contain standalone Back checks; full results contain Front checks and Front vs. back checks. The PDF uses those same scoped results and masked submitted identifiers, adds a branded status summary, grouped check rows, PDF bookmarks and page numbering. Uploaded-image readability/confidence is not included in the result rules.

The report/scoping/unit regression run passed 34 tests across five suites. The new PDF tests use the actual PDF generator and verify scope isolation and masking. AI configuration is present, but live extraction remains blocked by the provider's expired-key response until the key is replaced.

Final verification for the driving-license-only update: 34 tests passed across five suites; the production build passed with warnings. Chrome passed actual fictional image/text-PDF/scanned-PDF reading, front/back/full UI result isolation, hidden upload areas with Reupload controls, fixed previews, editable fields, PDF export, mobile/dark layout, and clear/reload checks with no runtime errors. The AI routes were installed and rejected anonymous requests with 401. The live provider test returned expired_secret_key; a new active private env key remains necessary.
