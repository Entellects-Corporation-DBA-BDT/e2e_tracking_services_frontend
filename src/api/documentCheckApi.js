import api from "./axiosInstance";
export const documentCheckStatus = async () => (await api.get("/document-check/status")).data.data;
export const extractDocumentFields = async (image, side, signal) =>
  (
    await api.post(
      "/document-check/extract",
      { image, side, consent: true },
      { signal, timeout: 80000 }
    )
  ).data.data;
