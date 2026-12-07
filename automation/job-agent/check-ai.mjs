// One small analysis of fictional text. No website search or application submission.
import { analyzeResume } from "./ai.mjs";
if (!process.env.OPENAI_API_KEY?.trim()) {
  console.error("OPENAI_API_KEY is empty. Save your replacement key in this worker .env first.");
  process.exit(1);
}
try {
  const result = await analyzeResume({
    role: "Business Analyst",
    resumeText:
      "DEMONSTRATION RESUME - FICTIONAL CANDIDATE\nAlex Morgan\nBusiness Analyst\nFive years of experience gathering business requirements, interviewing stakeholders, writing user stories in Jira, analyzing SQL and Excel data, creating Power BI dashboards and coordinating UAT for Agile teams.",
  });
  console.log(
    JSON.stringify(
      {
        success: true,
        model: process.env.OPENAI_MODEL,
        roles: result.roles,
        resumeEvidenceValidated: true,
        jobApplicationsSubmitted: 0,
      },
      null,
      2
    )
  );
} catch (error) {
  console.error(
    error.status
      ? error.message
      : "AI connection could not be verified. Check your network and private worker settings."
  );
  process.exitCode = 1;
}
