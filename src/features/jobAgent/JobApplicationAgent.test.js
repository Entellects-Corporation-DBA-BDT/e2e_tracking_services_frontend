import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import JobApplicationAgent, { AgentWorkspace } from "./JobApplicationAgent";
import { usePermissions } from "../../auth/PermissionContext";
import {
  jobAgentStatus,
  listJobAgentRuns,
  getJobAgentRun,
  createJobAgentRun,
  deleteJobAgentRun,
  jobAgentAction,
} from "../../api/jobAgentApi";
import { parseFile } from "../resumeMatch/fileParser";
jest.mock(
  "react-router-dom",
  () => ({
    Navigate: ({ to }) => <span>Redirect {to}</span>,
    Link: ({ children }) => <span>{children}</span>,
  }),
  { virtual: true }
);
jest.mock("../../auth/PermissionContext", () => ({ usePermissions: jest.fn() }));
jest.mock("../../auth/SessionEntry", () => ({ SessionRetry: () => null }));
jest.mock("../../api/jobAgentApi", () => ({
  jobAgentStatus: jest.fn(),
  listJobAgentRuns: jest.fn(),
  getJobAgentRun: jest.fn(),
  createJobAgentRun: jest.fn(),
  deleteJobAgentRun: jest.fn(),
  jobAgentAction: jest.fn(),
}));
jest.mock("../resumeMatch/fileParser", () => ({
  parseFile: jest.fn(),
  candidateFromText: () => ({ name: "Synthetic Candidate", title: "Java Developer" }),
}));
beforeEach(() => {
  jobAgentStatus.mockResolvedValue({ workerReady: true, aiReady: true });
  listJobAgentRuns.mockResolvedValue([]);
  usePermissions.mockReturnValue({ loading: false, authenticated: true, can: () => true });
});
test("requires a verified login and recruiting permission", () => {
  usePermissions.mockReturnValue({ loading: false, authenticated: false });
  const { rerender } = render(<JobApplicationAgent />);
  expect(screen.getByText("Redirect /login")).toBeInTheDocument();
  usePermissions.mockReturnValue({ authenticated: true, can: () => false });
  rerender(<JobApplicationAgent />);
  expect(screen.getByText("Recruiting access required")).toBeInTheDocument();
});
test("does not pretend automation is available when the worker is missing", async () => {
  jobAgentStatus.mockRejectedValue({ response: { data: { message: "Worker not configured" } } });
  render(<AgentWorkspace />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Worker not configured");
  expect(screen.getByRole("button", { name: "Start agent" })).toBeDisabled();
});

test("offline demo filters fictional jobs without creating a run or enabling submission", async () => {
  render(<AgentWorkspace />);
  fireEvent.click(screen.getByRole("button", { name: "Try demo" }));
  expect(screen.getByRole("heading", { name: "Try a candidate search" })).toBeInTheDocument();
  expect(screen.getByText("DEMO - FICTIONAL DATA")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Submission disabled in demo" })).toBeDisabled();
  fireEvent.change(screen.getByRole("searchbox", { name: "Search demo jobs" }), {
    target: { value: "New York" },
  });
  expect(screen.getByRole("button", { name: /Business Data Analyst/ })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Senior Business Analyst/ })).toBeNull();
  expect(createJobAgentRun).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Back to real search" }));
  await screen.findByRole("heading", { name: "Find the right role. Faster." });
});

test("sample resume chooses search-only defaults and still requires explicit authorization", async () => {
  render(<AgentWorkspace />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Load sample resume for a search-only run" })
  );
  expect(screen.getByRole("textbox", { name: /Candidate name/ })).toHaveValue("Alex Morgan");
  expect(screen.getByRole("textbox", { name: /Target role/ })).toHaveValue("Business Analyst");
  expect(screen.getByText("26 selected")).toBeInTheDocument();
  expect(screen.getByLabelText(/I have this candidate/)).not.toBeChecked();
  expect(screen.getByRole("button", { name: "Start agent" })).toBeDisabled();
});
test("uploads resume and starts an authorized recruiter-owned run with preferences", async () => {
  parseFile.mockResolvedValue(
    "Synthetic Candidate\nJava Developer\ncandidate@example.test\nExperienced Java and SQL engineer."
  );
  const run = {
    id: "run-1",
    state: "queued",
    candidate: { name: "Synthetic Candidate" },
    jobs: [],
    applications: [],
    sourceIds: ["ledelsea"],
  };
  createJobAgentRun.mockResolvedValue(run);
  render(<AgentWorkspace />);
  await screen.findByText("Candidate & resume");
  fireEvent.change(screen.getByLabelText("Upload candidate resume"), {
    target: { files: [new File(["synthetic"], "resume.txt", { type: "text/plain" })] },
  });
  await screen.findByText(/Resume read/);
  fireEvent.click(screen.getByLabelText(/I have this candidate/));
  fireEvent.click(screen.getByRole("button", { name: "Start agent" }));
  await waitFor(() => expect(createJobAgentRun).toHaveBeenCalled());
  expect(createJobAgentRun.mock.calls[0][0]).toMatchObject({
    authorized: true,
    role: "Java Developer",
    candidate: { email: "candidate@example.test" },
    preferences: { mode: "prepare", arrangement: "any" },
  });
  expect(
    await screen.findByRole("region", { name: "Discovered opportunities" })
  ).toBeInTheDocument();
});
test("shows confirmed receipts and keeps unsupported submission disabled", async () => {
  listJobAgentRuns.mockResolvedValue([{ id: "run-2", candidateName: "Synthetic Candidate" }]);
  getJobAgentRun.mockResolvedValue({
    id: "run-2",
    candidate: { name: "Synthetic Candidate" },
    state: "ready",
    resumeText: "Java SQL developer",
    jobs: [
      {
        id: "job-1",
        title: "Java Developer",
        description: "Java SQL experience",
        sourceName: "Test source",
        submissionSupported: false,
      },
    ],
    applications: [
      { jobId: "job-1", state: "prepared", eligible: true, resumeText: "Original evidence" },
    ],
  });
  render(<AgentWorkspace />);
  fireEvent.click(await screen.findByRole("button", { name: /Java Developer/ }));
  expect(screen.getByRole("button", { name: "Submit through agent" })).toBeDisabled();
  expect(screen.getByText(/Submission adapter is not verified/)).toBeInTheDocument();
});

test("shows resume skill evidence and related search roles on discovered jobs", async () => {
  listJobAgentRuns.mockResolvedValue([{ id: "skill-run", candidateName: "Synthetic Candidate" }]);
  getJobAgentRun.mockResolvedValue({
    id: "skill-run",
    candidate: { name: "Synthetic Candidate" },
    state: "ready",
    resumeText: "Java SQL developer",
    searchProfile: { queries: ["Java Developer", "Backend Engineer"], skills: ["Java", "SQL"] },
    jobs: [
      {
        id: "skill-job",
        title: "Backend Engineer",
        description: "Java SQL services",
        sourceName: "Test source",
        matchedSkills: ["Java", "SQL"],
        discoveryRoles: ["Backend Engineer"],
      },
    ],
    applications: [],
  });
  render(<AgentWorkspace />);
  fireEvent.click(await screen.findByRole("button", { name: /Backend Engineer/ }));
  expect(screen.getByText("Why this job appears")).toBeInTheDocument();
  expect(screen.getByText("Found through: Backend Engineer")).toBeInTheDocument();
  expect(screen.getByText("Skills also found in this description: Java, SQL")).toBeInTheDocument();
});

test("shows real portal progress and protects an active run from removal", async () => {
  listJobAgentRuns.mockResolvedValue([
    { id: "active-run", candidateName: "Searching Candidate", state: "searching" },
  ]);
  getJobAgentRun.mockResolvedValue({
    id: "active-run",
    candidate: { name: "Searching Candidate" },
    state: "searching",
    jobs: [],
    applications: [],
    sourceIds: ["ledelsea", "vaco"],
    activeSourceIds: ["vaco"],
    sourceResults: [{ sourceId: "ledelsea", jobCount: 0 }],
  });
  render(<AgentWorkspace />);
  expect(await screen.findByRole("progressbar", { name: "Portals checked" })).toHaveAttribute(
    "aria-valuenow",
    "1"
  );
  expect(screen.getByText("Reading Vaco")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Remove run for Searching Candidate" })).toBeDisabled();
});

test("removes only the selected saved run after confirmation", async () => {
  listJobAgentRuns.mockResolvedValue([
    { id: "remove-run", candidateName: "Saved Candidate", state: "failed" },
    { id: "other-run", candidateName: "Other Candidate", state: "ready" },
  ]);
  getJobAgentRun.mockResolvedValue({
    id: "remove-run",
    candidate: { name: "Saved Candidate" },
    state: "failed",
    jobs: [],
    applications: [],
  });
  deleteJobAgentRun.mockResolvedValue({ id: "remove-run", removed: true });
  render(<AgentWorkspace />);
  fireEvent.click(await screen.findByRole("button", { name: "Remove run for Saved Candidate" }));
  expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Keep run" }));
  expect(deleteJobAgentRun).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Remove run for Saved Candidate" }));
  fireEvent.click(screen.getByRole("button", { name: "Remove run" }));
  await waitFor(() => expect(deleteJobAgentRun).toHaveBeenCalledWith("remove-run"));
  await screen.findByText("Run removed from your workspace.");
  expect(screen.queryByRole("button", { name: "Remove run for Saved Candidate" })).toBeNull();
  expect(
    screen.getByRole("button", { name: "Remove run for Other Candidate" })
  ).toBeInTheDocument();
});

test("paginates opportunities and resets pagination when page size changes", async () => {
  listJobAgentRuns.mockResolvedValue([
    { id: "pages-run", candidateName: "Synthetic Candidate", state: "ready" },
  ]);
  getJobAgentRun.mockResolvedValue({
    id: "pages-run",
    candidate: { name: "Synthetic Candidate" },
    state: "ready",
    jobs: Array.from({ length: 15 }, (_, i) => ({
      id: "job-" + i,
      title: "Opportunity " + (i + 1),
      description: "Java SQL",
      company: "Test company",
      sourceId: "ledelsea",
      sourceName: "Ledelsea",
    })),
    applications: [],
  });
  render(<AgentWorkspace />);
  await screen.findByRole("button", { name: /Opportunity 1\b/ });
  expect(screen.queryByRole("button", { name: /Opportunity 4\b/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Next results page" }));
  expect(screen.getByRole("button", { name: /Opportunity 4\b/ })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Results page 2" })).toHaveAttribute(
    "aria-current",
    "page"
  );
  fireEvent.change(screen.getByRole("combobox", { name: "Jobs per page" }), {
    target: { value: "6" },
  });
  await waitFor(() =>
    expect(screen.getByRole("button", { name: /Opportunity 1\b/ })).toBeInTheDocument()
  );
  expect(screen.getByRole("button", { name: "Previous results page" })).toBeDisabled();
  expect(screen.queryByRole("searchbox", { name: "Search discovered jobs" })).toBeNull();
});

test("job details open in a focused dialog and close with Escape", async () => {
  listJobAgentRuns.mockResolvedValue([
    { id: "dialog-run", candidateName: "Synthetic Candidate", state: "ready" },
  ]);
  getJobAgentRun.mockResolvedValue({
    id: "dialog-run",
    candidate: { name: "Synthetic Candidate" },
    state: "ready",
    jobs: [
      {
        id: "dialog-job",
        title: "Dialog Engineer",
        description: "Java SQL",
        company: "Test company",
      },
    ],
    applications: [],
  });
  render(<AgentWorkspace />);
  fireEvent.click(await screen.findByRole("button", { name: /Dialog Engineer/ }));
  const dialog = screen.getByRole("dialog", { name: "Job opportunity details" });
  expect(screen.getByRole("button", { name: "Close job details" })).toHaveFocus();
  expect(document.body.style.overflow).toBe("hidden");
  fireEvent.keyDown(dialog, { key: "Escape" });
  expect(screen.queryByRole("dialog", { name: "Job opportunity details" })).toBeNull();
  expect(document.body.style.overflow).not.toBe("hidden");
});

test("formats source description and keeps resume preparation visibly loading", async () => {
  const run = {
    id: "prepare-run",
    candidate: { name: "Synthetic Candidate" },
    state: "ready",
    jobs: [
      {
        id: "prepare-job",
        title: "Evidence Engineer",
        description:
          "About the role\nBuild useful services.\nResponsibilities:\n- Develop Java services\n- Review SQL queries",
        company: "Test company",
      },
    ],
    applications: [],
  };
  listJobAgentRuns.mockResolvedValue([{ id: run.id, candidateName: "Synthetic Candidate" }]);
  getJobAgentRun.mockResolvedValue(run);
  jobAgentAction.mockResolvedValue({
    ...run,
    applications: [{ jobId: "prepare-job", state: "preparing" }],
  });
  render(<AgentWorkspace />);
  fireEvent.click(await screen.findByRole("button", { name: /Evidence Engineer/ }));
  expect(screen.getByRole("heading", { name: "Responsibilities" })).toBeInTheDocument();
  expect(screen.getByText("Develop Java services").tagName).toBe("LI");
  fireEvent.click(screen.getByRole("button", { name: "Prepare matching resume" }));
  expect(await screen.findByText("Creating your tailored resume")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Preparing resume..." })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Preparing resume..." })).toHaveAttribute(
    "aria-busy",
    "true"
  );
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
});
