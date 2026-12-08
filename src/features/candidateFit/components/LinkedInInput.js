import { useCallback, useRef, useState, useEffect } from 'react';
import { Upload, X, FileText, ChevronDown, ChevronRight, ClipboardPaste, Link2, HelpCircle } from 'lucide-react';
import { extractTextFromFile, validateFile, MAX_FILE_SIZE } from '../lib/extract';
export const LINKEDIN_NOTICE = 'LinkedIn does not allow automated reading of profile links. The link is saved as a reference only. For accurate analysis, please upload the profile PDF or paste the profile text.';
const LINKEDIN_URL_PATTERN = /^(https?:\/\/)?(www\.)?linkedin\.com\/in\/[A-Za-z0-9_-]{3,100}\/?$/;
export function LinkedInInput({
  text,
  onTextChange,
  fileName,
  onFileNameChange,
  profileUrl,
  onProfileUrlChange
}) {
  const [tab, setTab] = useState('upload');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState(null);
  const [showHelp, setShowHelp] = useState(false);
  const inputRef = useRef(null);
  const alive=useRef(true),readId=useRef(0);
  useEffect(()=>{alive.current=true;readId.current++;return()=>{alive.current=false;};},[]);
  const urlValid = LINKEDIN_URL_PATTERN.test(profileUrl.trim());
  const urlTouched = profileUrl.trim().length > 0;
  const handleFile = useCallback(async file => {
    const stamp=++readId.current;
    setError(null);
    const validation = validateFile(file);
    if (validation) {
      setError(validation);
      return;
    }
    const result = await extractTextFromFile(file);
    if(!alive.current||stamp!==readId.current)return;
    if (result.error) {
      setError(result.error);
      return;
    }
    onFileNameChange(file.name);
    onTextChange(result.text);
    setPreviewOpen(true);
  }, [onFileNameChange, onTextChange]);
  const handleRemove = () => {readId.current++;
    onFileNameChange(null);
    onTextChange('');
    setError(null);
    setPreviewOpen(false);
  };
  const hasFile = Boolean(fileName && text);
  const tabClass = active => `px-3 py-2 text-sm font-medium rounded-lg transition-colors ${active ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`;
  return <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="LinkedIn profile input method">
        <button type="button" role="tab" aria-selected={tab === 'upload'} onClick={() => setTab('upload')} className={tabClass(tab === 'upload')}>
          <Upload className="inline w-4 h-4 mr-1.5 -mt-0.5" />
          Upload PDF
        </button>
        <button type="button" role="tab" aria-selected={tab === 'paste'} onClick={() => setTab('paste')} className={tabClass(tab === 'paste')}>
          <ClipboardPaste className="inline w-4 h-4 mr-1.5 -mt-0.5" />
          Paste Text
        </button>
        <button type="button" role="tab" aria-selected={tab === 'link'} onClick={() => setTab('link')} className={tabClass(tab === 'link')}>
          <Link2 className="inline w-4 h-4 mr-1.5 -mt-0.5" />
          Profile Link
        </button>
      </div>

      {tab === 'upload' && <div>
          {hasFile ? <div className="space-y-2">
              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span className="text-sm text-slate-800 truncate">{fileName}</span>
                </div>
                <button type="button" onClick={handleRemove} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-rose-600 transition-colors" aria-label={`Remove ${fileName}`}>
                  <X className="w-4 h-4" /> Remove
                </button>
              </div>
              <button type="button" onClick={() => setPreviewOpen(o => !o)} className="inline-flex items-center gap-1 text-sm text-indigo-600 hover:text-indigo-700 transition-colors" aria-expanded={previewOpen}>
                {previewOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                {previewOpen ? 'Hide' : 'Show'} extracted text
              </button>
              {previewOpen && <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-600 whitespace-pre-wrap leading-relaxed">
                  {text}
                </div>}
            </div> : <div>
              <div onClick={() => inputRef.current?.click()} onDragOver={e => {
          e.preventDefault();
          setDragOver(true);
        }} onDragLeave={() => setDragOver(false)} onDrop={e => {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file) handleFile(file);
        }} className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition-colors ${dragOver ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300 hover:border-indigo-400 hover:bg-slate-50'}`} role="button" tabIndex={0} onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
        }} aria-label="Upload LinkedIn profile PDF by clicking or dragging it here">
                <Upload className="mx-auto w-7 h-7 text-slate-400" />
                <p className="mt-2 text-sm font-medium text-slate-700">
                  Drag &amp; drop the LinkedIn PDF here, or click to browse
                </p>
                <p className="mt-1 text-xs text-slate-400">PDF up to {MAX_FILE_SIZE / (1024 * 1024)} MB</p>
                <input ref={inputRef} type="file" accept=".pdf" className="hidden" onChange={e => {
            const file = e.target.files?.[0];
            if (file) handleFile(file);
            e.target.value = '';
          }} />
              </div>
              <div className="mt-2 flex items-center gap-1 text-xs text-slate-500">
                <button type="button" onClick={() => setShowHelp(s => !s)} className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-700 transition-colors" aria-expanded={showHelp}>
                  <HelpCircle className="w-3.5 h-3.5" />
                  How do I export my LinkedIn profile as a PDF?
                </button>
              </div>
              {showHelp && <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 leading-relaxed">
                  On your LinkedIn profile page, click the <strong>More</strong> button below your profile headline, then
                  choose <strong>Save to PDF</strong>. LinkedIn will download a PDF version of your profile — upload that
                  file here.
                </div>}
            </div>}
        </div>}

      {tab === 'paste' && <textarea maxLength={100000} value={text} onChange={e => {
      onTextChange(e.target.value);
      if (e.target.value && fileName) onFileNameChange(null);
    }} placeholder={'Paste the LinkedIn profile content here…\n\nHeadline, About, Experience, Skills, Education, Certifications'} rows={8} aria-label="LinkedIn profile text" className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition resize-y" />}

      {tab === 'link' && <div className="space-y-2">
          <input type="url" value={profileUrl} onChange={e => onProfileUrlChange(e.target.value)} placeholder="https://linkedin.com/in/username" aria-label="LinkedIn profile URL" className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition ${urlTouched && !urlValid ? 'border-rose-300' : 'border-slate-300'}`} />
          {urlTouched && !urlValid && <p role="alert" className="text-xs text-rose-600">
              Please enter a valid LinkedIn profile URL, e.g. linkedin.com/in/username
            </p>}
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 leading-relaxed">
            {LINKEDIN_NOTICE}
          </p>
        </div>}

      {error && <p role="alert" className="text-sm text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
          {error}
        </p>}
    </div>;
}
