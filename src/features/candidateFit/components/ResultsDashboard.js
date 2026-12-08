import { CheckCircle2, AlertTriangle, XCircle, FileDown, Copy, Plus, Check } from 'lucide-react';
import { useState } from 'react';
import { CATEGORY_LABELS } from '../lib/types';
import { MatchGauge } from './MatchGauge';
import { RequirementsTable } from './RequirementsTable';
function ScoreBar({
  label,
  score,
  color
}) {
  return <div>
      <div className="flex items-center justify-between text-sm mb-1.5">
        <span className="font-medium text-slate-700">{label}</span>
        <span className="text-slate-500 tabular-nums">{score}%</span>
      </div>
      <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
        <div className="h-full rounded-full transition-all duration-1000 ease-out" style={{
        width: `${score}%`,
        backgroundColor: color ?? '#4f46e5'
      }} role="progressbar" aria-valuenow={score} aria-valuemin={0} aria-valuemax={100} aria-label={`${label}: ${score} percent`} />
      </div>
    </div>;
}
function barColor(score) {
  return score >= 80 ? '#059669' : score >= 65 ? '#2563eb' : score >= 50 ? '#d97706' : '#dc2626';
}
function ChipList({
  items,
  tone
}) {
  const cls = tone === 'green' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800';
  if (items.length === 0) {
    return <p className="text-sm text-slate-400">None identified.</p>;
  }
  return <div className="flex flex-wrap gap-2">
      {items.map((item, i) => <span key={i} className={`inline-flex items-center rounded-full border px-3 py-1 text-sm ${cls}`}>
          {item}
        </span>)}
    </div>;
}
export function ResultsDashboard({
  result,
  onReset
}) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(result.summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard unavailable; ignore
    }
  };
  const handleDownload = () => {
    const escapeHtml = value => value.replace(/[&<>"']/g, character => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[character] ?? character);
    const listHtml = items => items.length > 0 ? `<ul>${items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : '<p class="muted">None identified.</p>';
    const categoryRows = Object.entries(result.category_scores).map(([key, value]) => `<tr><td>${escapeHtml(CATEGORY_LABELS[key])}</td><td>${value}%</td></tr>`).join('');
    const requirementRows = result.requirements_breakdown.map(item => `<tr>
          <td>${escapeHtml(item.requirement)}</td>
          <td>${escapeHtml(item.priority)}</td>
          <td>${escapeHtml(item.status.replace('_', ' '))}</td>
          <td>${escapeHtml(item.evidence || '—')}</td>
          <td>${escapeHtml(item.source)}</td>
        </tr>`).join('');
    const comparisonRows = [`<tr><td>Overall match</td><td>${result.overall_match_percent}%</td></tr>`, `<tr><td>Recommendation</td><td>${escapeHtml(result.recommendation)}</td></tr>`, `<tr><td>Resume match</td><td>${result.resume_match_percent}%</td></tr>`, ...(result.linkedin_match_percent !== null ? [`<tr><td>LinkedIn match</td><td>${result.linkedin_match_percent}%</td></tr>`] : [])].join('');
    const scoreBar = (label, score) => {
      const safeScore = Math.max(0, Math.min(100, Math.round(score)));
      const filledWidth = Math.max(safeScore, 1);
      const remainingWidth = Math.max(100 - filledWidth, 0);
      const color = barColor(safeScore);
      return `<tr>
        <td class="score-label">${escapeHtml(label)}</td>
        <td>
          <table class="bar-table" width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td width="${filledWidth}%" height="14" bgcolor="${color}" style="background-color:${color};font-size:1px;line-height:1px">&nbsp;</td>
              <td width="${remainingWidth}%" height="14" bgcolor="#e2e8f0" style="background-color:#e2e8f0;font-size:1px;line-height:1px">&nbsp;</td>
            </tr>
          </table>
        </td>
        <td class="score-value">${safeScore}%</td>
      </tr>`;
    };
    const scoreGraphRows = [scoreBar('Overall match', result.overall_match_percent), scoreBar('Resume match', result.resume_match_percent), ...(result.linkedin_match_percent !== null ? [scoreBar('LinkedIn match', result.linkedin_match_percent)] : []), ...Object.entries(result.category_scores).map(([key, score]) => scoreBar(CATEGORY_LABELS[key], score))].join('');
    const optionalSections = [result.inconsistencies.length > 0 ? `<h2>Inconsistencies</h2>${listHtml(result.inconsistencies)}` : '', result.red_flags.length > 0 ? `<h2>Red flags</h2>${listHtml(result.red_flags)}` : ''].join('');
    const documentHtml = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>Candidate Fit Analysis</title>
<style>
  body { font-family: Arial, sans-serif; color: #1e293b; line-height: 1.5; margin: 40px; }
  h1 { color: #312e81; font-size: 26px; margin-bottom: 4px; }
  h2 { color: #334155; font-size: 18px; border-bottom: 1px solid #cbd5e1; padding-bottom: 6px; margin-top: 28px; }
  p { font-size: 11pt; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0 20px; font-size: 10pt; }
  th { background: #eef2ff; color: #312e81; text-align: left; }
  th, td { border: 1px solid #cbd5e1; padding: 8px; vertical-align: top; }
  ul { padding-left: 22px; }
  li { margin: 5px 0; }
  .muted { color: #64748b; }
  .score-table { border: 0; margin-top: 12px; }
  .score-table td { border: 0; padding: 6px 0; vertical-align: middle; }
  .score-label { width: 190px; font-weight: bold; }
  .score-value { width: 48px; text-align: right; font-weight: bold; }
  .bar-table { border: 0; margin: 0; width: 100%; }
  .bar-table td { border: 0; padding: 0; }
  .disclaimer { color: #64748b; font-size: 9pt; margin-top: 36px; }
</style>
</head>
<body>
  <h1>Candidate Fit Analysis</h1>
  <p>Generated by Candidate Fit Analyzer</p>
  <h2>Overall result</h2>
  <table><tbody>${comparisonRows}</tbody></table>
  <h2>Why this score</h2>
  ${listHtml(result.key_statistics)}
  <h2>Score graph</h2>
  <table class="score-table"><tbody>${scoreGraphRows}</tbody></table>
  <h2>Category scores</h2>
  <table><thead><tr><th>Category</th><th>Score</th></tr></thead><tbody>${categoryRows}</tbody></table>
  <h2>Requirements breakdown</h2>
  <table><thead><tr><th>Requirement</th><th>Priority</th><th>Status</th><th>Evidence</th><th>Source</th></tr></thead><tbody>${requirementRows}</tbody></table>
  <h2>Matched skills</h2>
  ${listHtml(result.matched_skills)}
  <h2>Missing skills</h2>
  ${listHtml(result.missing_skills)}
  ${optionalSections}
  <h2>Summary</h2>
  <p>${escapeHtml(result.summary)}</p>
  <h2>Suggested interview questions</h2>
  ${listHtml(result.interview_questions)}
  <p class="disclaimer">This analysis is AI-generated decision support. Final hiring decisions should be made by a human after interviews and verification.</p>
</body>
</html>`;
    const blob = new Blob([documentHtml], {
      type: 'application/msword'
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'candidate-fit-report.doc';
    anchor.click();
    URL.revokeObjectURL(url);
  };
  return <div className="space-y-8">
      {/* Hero */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row items-center gap-8">
          <MatchGauge score={result.overall_match_percent} label={result.recommendation} />
          <div className="flex-1 space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Why this score</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {result.key_statistics.map((stat, i) => <div key={i} className="rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-sm font-medium text-indigo-900">
                    {stat}
                  </div>)}
              </div>
            </div>
            <div className="space-y-4">
              <ScoreBar label="Resume match" score={result.resume_match_percent} color={barColor(result.resume_match_percent)} />
              {result.linkedin_match_percent !== null && <ScoreBar label="LinkedIn match" score={result.linkedin_match_percent} color={barColor(result.linkedin_match_percent)} />}
            </div>
          </div>
        </div>
      </section>

      {/* Category scores */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
        <h2 className="text-lg font-semibold text-slate-900 mb-4">Category scores</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Object.entries(result.category_scores).map(([key, val]) => <ScoreBar key={key} label={CATEGORY_LABELS[key]} score={val} color={barColor(val)} />)}
        </div>
      </section>

      {/* Requirements table */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
        <h2 className="text-lg font-semibold text-slate-900 mb-4">Requirements breakdown</h2>
        <RequirementsTable items={result.requirements_breakdown} />
      </section>

      {/* Skills */}
      <section className="grid gap-6 md:grid-cols-2">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <h3 className="flex items-center gap-2 font-semibold text-slate-900 mb-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" /> Matched skills
          </h3>
          <ChipList items={result.matched_skills} tone="green" />
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <h3 className="flex items-center gap-2 font-semibold text-slate-900 mb-3">
            <XCircle className="w-5 h-5 text-rose-600" /> Missing skills
          </h3>
          <ChipList items={result.missing_skills} tone="red" />
        </div>
      </section>

      {/* Inconsistencies & red flags */}
      {(result.inconsistencies.length > 0 || result.red_flags.length > 0) && <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
          <h2 className="text-lg font-semibold text-slate-900 mb-4">Inconsistencies &amp; red flags</h2>
          {result.inconsistencies.length > 0 && <div className="mb-4">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-amber-700 mb-2">
                <AlertTriangle className="w-4 h-4" /> Inconsistencies
              </h3>
              <ul className="list-disc list-inside space-y-1 text-sm text-slate-700">
                {result.inconsistencies.map((item, i) => <li key={i}>{item}</li>)}
              </ul>
            </div>}
          {result.red_flags.length > 0 && <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-rose-700 mb-2">
                <XCircle className="w-4 h-4" /> Red flags
              </h3>
              <ul className="list-disc list-inside space-y-1 text-sm text-slate-700">
                {result.red_flags.map((item, i) => <li key={i}>{item}</li>)}
              </ul>
            </div>}
        </section>}

      {/* Summary + interview questions */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
        <h2 className="text-lg font-semibold text-slate-900 mb-3">Summary</h2>
        <p className="text-sm text-slate-700 leading-relaxed">{result.summary}</p>
        {result.interview_questions.length > 0 && <>
            <h2 className="text-lg font-semibold text-slate-900 mt-6 mb-3">Suggested interview questions</h2>
            <ol className="list-decimal list-inside space-y-2 text-sm text-slate-700">
              {result.interview_questions.map((q, i) => <li key={i}>{q}</li>)}
            </ol>
          </>}
      </section>

      {/* Actions */}
      <section className="flex flex-wrap gap-3 justify-center">
        <button type="button" onClick={handleDownload} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition">
          <FileDown className="w-4 h-4" /> Export Report (.doc)
        </button>
        <button type="button" onClick={handleCopy} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition">
          {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
          {copied ? 'Copied' : 'Copy Summary'}
        </button>
        <button type="button" onClick={onReset} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition">
          <Plus className="w-4 h-4" /> Analyze Another Candidate
        </button>
      </section>

      <p className="text-center text-xs text-slate-400">
        This analysis is AI-generated decision support. Final hiring decisions should be made by a human after
        interviews and verification.
      </p>
    </div>;
}
