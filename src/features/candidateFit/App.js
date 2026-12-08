import {usePermissions} from '../../auth/PermissionContext';
import './candidate-fit.css';
import { useEffect, useState, useRef } from 'react';
import { UserSquare, ClipboardList, Sparkles, Eraser, Loader2, FileText, AlertTriangle, Settings2 } from 'lucide-react';
import { FaLinkedinIn as Linkedin } from 'react-icons/fa';
import { FileOrPasteInput } from './components/FileOrPasteInput';
import { SettingsModal } from './components/SettingsModal';
import { LinkedInInput } from './components/LinkedInInput';
import { ResultsDashboard } from './components/ResultsDashboard';
import { runAnalysis } from './lib/api';
import { SAMPLE_RESUME, SAMPLE_REQUIREMENT, SAMPLE_LINKEDIN } from './lib/sample';
const LOADING_STAGES = ['Reading documents…', 'Matching skills…', 'Generating recommendation…'];
function Toast({
  message,
  onClose
}) {
  useEffect(() => {
    const timer = setTimeout(onClose, 6000);
    return () => clearTimeout(timer);
  }, [onClose]);
  return <div role="alert" className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm text-white shadow-lg max-w-md">
      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
      {message}
      <button onClick={onClose} className="ml-2 text-slate-400 hover:text-white transition-colors" aria-label="Dismiss">
        ✕
      </button>
    </div>;
}
export function AnalyzerWorkspace({allowed=true}) {
  const request=useRef(null),generation=useRef(0);
  useEffect(()=>()=>{generation.current++;request.current?.abort();},[]);
  const [resumeText, setResumeText] = useState('');
  const [resumeFileName, setResumeFileName] = useState(null);
  const [requirementText, setRequirementText] = useState('');
  const [requirementFileName, setRequirementFileName] = useState(null);
  const [linkedinText, setLinkedinText] = useState('');
  const [linkedinFileName, setLinkedinFileName] = useState(null);
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingStage, setLoadingStage] = useState(0);
  const [toast, setToast] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const hasResume = resumeText.trim().length > 0;
  const hasRequirement = requirementText.trim().length > 0;
  const canAnalyze = hasResume && hasRequirement && allowed;
  const hasLinkedinData = linkedinText.trim().length > 0;
  const handleAnalyze = async () => {
    if (!canAnalyze || loading) return;
    if (!hasLinkedinData && linkedinUrl.trim()) {
      setToast('Only a LinkedIn link was provided. Analyzing the resume only — for accurate analysis, upload the profile PDF or paste the profile text.');
    }
    const stamp=++generation.current;request.current?.abort();const abort=new AbortController();request.current=abort;
    setLoading(true);
    setLoadingStage(0);
    const stageTimer = setInterval(() => {
      setLoadingStage(s => Math.min(s + 1, LOADING_STAGES.length - 1));
    }, 3000);
    try {
      const analysis = await runAnalysis(resumeText, requirementText, linkedinText, abort.signal);
      if(abort.signal.aborted||generation.current!==stamp)return;
      setResult(analysis);
      window.scrollTo({
        top: 0,
        behavior: 'smooth'
      });
    } catch (err) {
      if(!abort.signal.aborted&&generation.current===stamp)setToast(err instanceof Error ? err.message : 'Analysis failed. Please try again.');
    } finally {
      clearInterval(stageTimer);
      if(generation.current===stamp)setLoading(false);
    }
  };
  const handleClearAll = () => {generation.current++;request.current?.abort();setLoading(false);
    setResumeText('');
    setResumeFileName(null);
    setRequirementText('');
    setRequirementFileName(null);
    setLinkedinText('');
    setLinkedinFileName(null);
    setLinkedinUrl('');
    setResult(null);
    setToast(null);
  };
  const handleLoadSample = () => {generation.current++;request.current?.abort();setLoading(false);
    setResumeText(SAMPLE_RESUME);
    setResumeFileName(null);
    setRequirementText(SAMPLE_REQUIREMENT);
    setRequirementFileName(null);
    setLinkedinText(SAMPLE_LINKEDIN);
    setLinkedinFileName(null);
    setLinkedinUrl('');
    setResult(null);
  };
  const cardClass = 'bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col h-full';
  if (result) {
    return <div className="min-h-screen bg-slate-50">
        <header className="border-b border-slate-200 bg-white sticky top-0 z-10">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-indigo-600 flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
              <h1 className="text-lg font-bold text-slate-900">Candidate Fit Analyzer</h1>
            </div>
            <button type="button" onClick={() => setSettingsOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition">
              <Settings2 className="w-4 h-4" /> Settings
            </button>
          </div>
        </header>
        <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
          <ResultsDashboard result={result} onReset={handleClearAll} />
        </main>
        <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      </div>;
  }
  return <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-indigo-600 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-lg font-bold text-slate-900">Candidate Fit Analyzer</h1>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setSettingsOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition">
              <Settings2 className="w-4 h-4" /> Settings
            </button>
            <button type="button" onClick={handleLoadSample} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition">
              Load Sample Data
            </button>
            <button type="button" onClick={handleClearAll} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition">
              <Eraser className="w-4 h-4" /> Clear All
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        <p className="mb-6 text-sm text-slate-500 flex items-center gap-1.5">
          <FileText className="w-4 h-4" />
          Uploaded files stay in this session. Analysis sends their extracted text to OpenAI; E2E does not save it.
        </p>

        <div className="grid gap-6 lg:grid-cols-3">
          <section key={'resume-'+generation.current} className={cardClass} aria-labelledby="resume-heading">
            <div className="flex items-center gap-2 mb-1">
              <UserSquare className="w-5 h-5 text-indigo-600" />
              <h2 id="resume-heading" className="font-semibold text-slate-900">
                1. Resume <span className="text-xs font-normal text-rose-500">*required</span>
              </h2>
            </div>
            <p className="text-xs text-slate-500 mb-4">The candidate's current resume.</p>
            <FileOrPasteInput id="resume" title="Resume" icon={<UserSquare className="w-5 h-5 text-indigo-600" />} value={resumeText} onChange={setResumeText} fileName={resumeFileName} onFileNameChange={setResumeFileName} placeholder="Paste the full resume text here…" rows={10} />
          </section>

          <section key={'requirement-'+generation.current} className={cardClass} aria-labelledby="requirement-heading">
            <div className="flex items-center gap-2 mb-1">
              <ClipboardList className="w-5 h-5 text-indigo-600" />
              <h2 id="requirement-heading" className="font-semibold text-slate-900">
                2. Job Requirement <span className="text-xs font-normal text-rose-500">*required</span>
              </h2>
            </div>
            <p className="text-xs text-slate-500 mb-4">The job posting or requirements list.</p>
            <FileOrPasteInput id="requirement" title="Job Requirement" icon={<ClipboardList className="w-5 h-5 text-indigo-600" />} value={requirementText} onChange={setRequirementText} fileName={requirementFileName} onFileNameChange={setRequirementFileName} placeholder={'Paste the job requirements here…\n\nRequired:\n- 5+ years of experience\n- React and TypeScript\n\nPreferred:\n- AWS experience'} rows={10} />
          </section>

          <section key={'linkedin-'+generation.current} className={cardClass} aria-labelledby="linkedin-heading">
            <div className="flex items-center gap-2 mb-1">
              <Linkedin className="w-5 h-5 text-indigo-600" />
              <h2 id="linkedin-heading" className="font-semibold text-slate-900">
                3. LinkedIn Profile <span className="text-xs font-normal text-slate-400">(optional)</span>
              </h2>
            </div>
            <p className="text-xs text-slate-500 mb-4">Improves accuracy. Upload the PDF, paste text, or save a link for reference.</p>
            <div className="flex-1">
              <LinkedInInput text={linkedinText} onTextChange={setLinkedinText} fileName={linkedinFileName} onFileNameChange={setLinkedinFileName} profileUrl={linkedinUrl} onProfileUrlChange={setLinkedinUrl} />
            </div>
          </section>
        </div>

        <div className="mt-8 flex flex-col items-center gap-3">
          <button type="button" onClick={handleAnalyze} disabled={!canAnalyze || loading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-10 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed transition">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {loading ? LOADING_STAGES[loadingStage] : 'Analyze Candidate'}
          </button>
          {!canAnalyze && <p className="text-xs text-slate-400">
              Provide both a resume and a job requirement to enable analysis.
            </p>}
        </div>
      </main>

      {toast && <Toast message={toast} onClose={() => setToast(null)} />}
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>;
}

export default function CandidateFitAnalyzer(){
 const permissions=usePermissions();
 const allowed=!!(permissions?.authenticated&&permissions?.can?.('recruiting','view')&&permissions?.can?.('recruiting','create'));
 return <div className="candidate-fit">{!allowed&&<p className="cf-access" role="status">Sign in with Recruiting View and Create permissions to run AI analysis. You can explore the inputs and sample data below.</p>}<AnalyzerWorkspace allowed={allowed}/></div>;
}
