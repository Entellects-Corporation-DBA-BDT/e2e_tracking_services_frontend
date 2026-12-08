export const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
export const ACCEPTED_EXTENSIONS = ['.pdf', '.docx', '.txt'];
export const ACCEPTED_MIME = '.pdf,.docx,.txt';
export function validateFile(file) {
  const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  if (!ACCEPTED_EXTENSIONS.includes(ext)) {
    return `Unsupported file type "${ext || file.name}". Please use a PDF, DOCX, or TXT file.`;
  }
  if (file.size > MAX_FILE_SIZE) {
    return `File is too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Maximum size is 5 MB.`;
  }
  return null;
}
function readAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not read the file.'));
    reader.readAsText(file);
  });
}
async function extractPdf(file) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  // Vite worker import; keeps the parser off the main thread.
  pdfjs.GlobalWorkerOptions.workerSrc = (process.env.PUBLIC_URL || '') + '/resume-match/pdf.worker.min.mjs';
  const buffer = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({
    data: buffer
  }).promise;
  if (doc.numPages === 0) throw new Error('This PDF appears to be empty.');
  if (doc.numPages > 60) {await doc.destroy();throw new Error('Please use a PDF with 60 pages or fewer.');}
  const pages = [];
  try {
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items.map(item => 'str' in item ? item.str : '').join(' ');
    pages.push(pageText);
  }
  const text = pages.join('\n\n').trim();
  if (!text) {
    throw new Error('No readable text was found in this PDF. It may be a scan — try pasting the text instead.');
  }
  return text;
  } finally {await doc.destroy();}
}
async function extractDocx(file) {
  const mammoth = await import('mammoth');
  const buffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({
    arrayBuffer: buffer
  });
  const text = result.value.trim();
  if (!text) throw new Error('No readable text was found in this document.');
  return text;
}
export async function extractTextFromFile(file) {
  const validationError = validateFile(file);
  if (validationError) return {
    text: '',
    error: validationError
  };
  const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  try {
    if (ext === '.pdf') {
      return {text: await extractPdf(file)};
    }
    if (ext === '.docx') {
      return {
        text: await extractDocx(file)
      };
    }
    return {
      text: (await readAsText(file)).trim()
    };
  } catch (err) {
    return {
      text: '',
      error: err instanceof Error ? err.message : 'Could not read this file. Try pasting the text instead.'
    };
  }
}
