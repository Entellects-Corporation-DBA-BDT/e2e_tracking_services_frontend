import { useCallback, useRef, useState, useEffect } from 'react';
import { Upload, X, FileText, ChevronDown, ChevronRight, ClipboardPaste } from 'lucide-react';
import { extractTextFromFile, validateFile, ACCEPTED_MIME, MAX_FILE_SIZE } from '../lib/extract';
export function FileOrPasteInput({
  id,
  title,
  icon,
  value,
  onChange,
  fileName,
  onFileNameChange,
  placeholder,
  rows = 8
}) {
  const [tab, setTab] = useState('upload');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState(null);
  const inputRef = useRef(null);
  const alive=useRef(true),readId=useRef(0);
  useEffect(()=>{alive.current=true;readId.current++;return()=>{alive.current=false;};},[]);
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
    onChange(result.text);
    setPreviewOpen(true);
  }, [onChange, onFileNameChange]);
  const handleDrop = e => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };
  const handleRemove = () => {readId.current++;
    onFileNameChange(null);
    onChange('');
    setError(null);
    setPreviewOpen(false);
  };
  const hasFile = Boolean(fileName && value);
  const tabClass = active => `px-4 py-2 text-sm font-medium rounded-lg transition-colors ${active ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`;
  return <div className="space-y-3">
      <div className="flex items-center gap-2" role="tablist" aria-label={`${title} input method`}>
        <button type="button" role="tab" aria-selected={tab === 'upload'} onClick={() => setTab('upload')} className={tabClass(tab === 'upload')}>
          <Upload className="inline w-4 h-4 mr-1.5 -mt-0.5" />
          Upload File
        </button>
        <button type="button" role="tab" aria-selected={tab === 'paste'} onClick={() => setTab('paste')} className={tabClass(tab === 'paste')}>
          <ClipboardPaste className="inline w-4 h-4 mr-1.5 -mt-0.5" />
          Paste Text
        </button>
      </div>

      {tab === 'upload' ? <div>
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
                  {value}
                </div>}
            </div> : <div onClick={() => inputRef.current?.click()} onDragOver={e => {
        e.preventDefault();
        setDragOver(true);
      }} onDragLeave={() => setDragOver(false)} onDrop={handleDrop} className={`cursor-pointer rounded-xl border-2 border-dashed p-8 text-center transition-colors ${dragOver ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300 hover:border-indigo-400 hover:bg-slate-50'}`} role="button" tabIndex={0} onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
      }} aria-label={`Upload ${title} file by clicking or dragging it here`}>
              <Upload className="mx-auto w-8 h-8 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                Drag &amp; drop a file here, or click to browse
              </p>
              <p className="mt-1 text-xs text-slate-400">PDF, DOCX, or TXT — up to {MAX_FILE_SIZE / (1024 * 1024)} MB</p>
              <input ref={inputRef} type="file" accept={ACCEPTED_MIME} className="hidden" onChange={e => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
          e.target.value = '';
        }} />
            </div>}
        </div> : <textarea maxLength={100000} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} rows={rows} aria-label={`${title} text`} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition resize-y" />}

      {error && <p role="alert" className="text-sm text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
          {error}
        </p>}
    </div>;
}
