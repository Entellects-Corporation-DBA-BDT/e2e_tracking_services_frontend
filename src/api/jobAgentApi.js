import api from "./axiosInstance";
const request = async (method, path, data, signal) =>
  (await api.request({ method, url: "/job-agent" + path, data, signal, timeout: 20000 })).data.data;
export const jobAgentStatus = (signal) => request("GET", "/status", undefined, signal);
export const listJobAgentRuns = (signal) => request("GET", "/runs", undefined, signal);
export const createJobAgentRun = (data) => request("POST", "/runs", data);
export const getJobAgentRun = (id, signal) =>
  request("GET", "/runs/" + encodeURIComponent(id), undefined, signal);
export const jobAgentAction = (id, action, data = {}) =>
  request("POST", "/runs/" + encodeURIComponent(id) + "/" + action, data);

export const deleteJobAgentRun = (id) =>
  request("POST", "/runs/" + encodeURIComponent(id) + "/delete", {});
