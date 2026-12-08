import api from '../../../api/axiosInstance';
export class AnalysisError extends Error {}
export async function runAnalysis(resumeText, requirementText, linkedinText, signal) {
 try {const response=await api.post('/candidate-fit/analyze',{resumeText,requirementText,linkedinText},{signal,timeout:160000});return response.data.data;}
 catch(error){if(signal?.aborted)throw error;throw new AnalysisError(error?.response?.data?.message||'Analysis could not finish. Please try again.');}
}
export const getAnalysisStatus=async()=> (await api.get('/candidate-fit/status')).data.data;
