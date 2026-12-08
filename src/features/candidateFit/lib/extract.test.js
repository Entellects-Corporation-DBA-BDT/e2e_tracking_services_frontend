import {validateFile,extractTextFromFile} from './extract';
test('enforces reference file types and 5 MB limit',()=>{expect(validateFile(new File(['x'],'resume.exe'))).toMatch(/Unsupported/);expect(validateFile({name:'resume.pdf',size:6*1024*1024})).toMatch(/too large/);expect(validateFile(new File(['x'],'resume.DOCX'))).toBeNull();});
test('extracts plain text locally and trims surrounding whitespace',async()=>{expect(await extractTextFromFile(new File(['  React developer  '],'resume.txt',{type:'text/plain'}))).toEqual({text:'React developer'});});
