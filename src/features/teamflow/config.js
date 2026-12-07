export const TEAMFLOW_CONFIG = {
  projects: {
    title: "Projects",
    singular: "Project",
    description: "Assigned projects, teams and project materials.",
    resource: "teamflow_projects",
    columns: [
      ["projectKey", "Key"],
      ["name", "Project"],
      ["type", "Type"],
      ["lead_name", "Lead"],
      ["created_at", "Created"],
    ],
    fields: [
      ["name", "Project name", "text", true],
      ["projectKey", "Project key", "text", true],
      ["type", "Project type"],
      ["lead_user_id", "Project lead", "users"],
      ["projectURL", "Project URL", "url"],
      ["description", "Description", "textarea"],
    ],
  },
  issues: {
    title: "Issues",
    singular: "Issue",
    description: "Track assigned issues and keep work moving.",
    resource: "teamflow_issues",
    columns: [
      ["id", "Issue ID"],
      ["project_name", "Project"],
      ["summary", "Summary"],
      ["user_name", "Assignee"],
      ["priority", "Priority"],
      ["status", "Status"],
      ["created_at", "Created"],
    ],
    fields: [
      ["project", "Project", "projects", true],
      ["summary", "Summary", "text", true],
      ["assignee_user_id", "Assignee", "users", true],
      ["issue_type", "Issue type"],
      ["priority", "Priority"],
      ["status", "Status"],
      ["team", "Team"],
      ["labels", "Labels"],
      ["sprint", "Sprint"],
      ["linked_issue_type", "Linked issue type"],
      ["linked_issue", "Linked issue"],
      ["description", "Description", "textarea"],
    ],
  },
  timesheets: {
    title: "Timesheets",
    singular: "Timesheet",
    description: "Record your weekly work and track approval.",
    resource: "teamflow_timesheets",
    columns: [
      ["user_name", "Candidate"],
      ["year", "Year"],
      ["week_no", "ISO week"],
      ["project_name", "Project"],
      ["task_name", "Task"],
      ["total_hours", "Total hours"],
      ["status", "Status"],
    ],
    fields: [
      ["user_id", "Candidate", "users", true],
      ["year", "ISO year", "number", true],
      ["week_no", "ISO week", "number", true],
      ["entry_type", "Entry type", "entryType"],
      ["project_id", "Project", "projects"],
      ["task_name", "Task name", "text", true],
      ...["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((day) => [
        day + "_hours",
        day.charAt(0).toUpperCase() + day.slice(1) + " hours",
        "hours",
      ]),
      ["worked_on", "Work summary", "textarea"],
      ["status", "Status", "timesheetStatus"],
    ],
  },
  reports: {
    title: "Reports",
    singular: "Report",
    description: "Daily reports and supporting images, linked to your account.",
    resource: "teamflow_reports",
    columns: [
      ["createdAt", "Date / Time"],
      ["user_name", "Candidate"],
      ["reportText", "Report"],
      ["username", "Username"],
    ],
    fields: [
      ["user_id", "Candidate", "users", true],
      ["reportText", "Report details", "textarea", true],
    ],
  },
  attendance: {
    title: "Candidate Attendance",
    singular: "Attendance record",
    description: "TeamFlow login, logout and daily work status. Times are US Eastern Time (ET).",
    resource: "teamflow_attendance",
    columns: [
      ["candidate_id", "Candidate ID"],
      ["user_name", "Candidate"],
      ["project_name", "Project"],
      ["login_time", "Login (ET)"],
      ["logout_time", "Logout (ET)"],
      ["module_name", "Module"],
      ["status", "Status"],
    ],
    fields: [
      ["user_id", "Candidate", "users", true],
      ["project_id", "Project", "projects", true],
      ["login_time", "Login time (ET)", "datetime-local", true],
      ["logout_time", "Logout time (ET)", "datetime-local"],
      ["module_name", "Module"],
      ["working_on", "Planned work", "textarea"],
      ["worked_on", "Completed work", "textarea"],
      ["status", "Status"],
    ],
  },
  candidates: {
    title: "TeamFlow Candidates",
    singular: "Candidate login",
    description: "Separate candidate profiles linked to shared E2E user accounts.",
    resource: "teamflow_candidates",
    columns: [
      ["candidate_code", "Candidate ID"],
      ["legal_name", "Name"],
      ["username", "Username"],
      ["account_status", "Account status"],
      ["source_user_id", "Legacy user ID"],
    ],
    fields: [["user_id", "Candidate login", "users", true]],
  },
};
export function currentIsoWeek(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const year = d.getUTCFullYear();
  return { year, week_no: Math.ceil(((d - new Date(Date.UTC(year, 0, 1))) / 86400000 + 1) / 7) };
}
export const freshTeamflowRow = (user) => ({
  ...currentIsoWeek(),
  user_id: user?.id,
  assignee_user_id: user?.id,
  entry_type: "project",
  status: "Draft",
  ...Object.fromEntries(
    ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((day) => [day + "_hours", 0])
  ),
});
export async function exportTeamflowExcel(config, rows) {
  const { default: ExcelJS } = await import("exceljs");
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet(config.title, {
    views: [{ state: "frozen", ySplit: 3 }],
    pageSetup: {
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      horizontalDpi: 300,
      verticalDpi: 300,
    },
  });
  const extra =
    config.resource === "teamflow_timesheets"
      ? [
          ...["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [
            d + "_hours",
            d + " hours",
          ]),
          ["worked_on", "Work summary"],
        ]
      : config.resource === "teamflow_attendance"
        ? [
            ["working_on", "Planned work"],
            ["worked_on", "Completed work"],
          ]
        : [];
  const columns = [["serial", "Serial No."], ...config.columns, ...extra];
  sheet.columns = columns.map(([key, label]) => ({
    key,
    width:
      key.toLowerCase().includes("summary") || key === "reportText" || key.includes("worked")
        ? 55
        : 23,
  }));
  sheet.mergeCells(1, 1, 1, columns.length);
  sheet.getCell("A1").value = "BEEDATA TECHNOLOGIES | TEAMFLOW | " + config.title.toUpperCase();
  sheet.getRow(1).height = 30;
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" }, size: 15 };
  sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF183B68" } };
  sheet.mergeCells(2, 1, 2, columns.length);
  sheet.getCell("A2").value = `${rows.length} records | Exported ${new Date().toLocaleString()}`;
  sheet.addTable({
    name: "TeamflowExport",
    ref: "A3",
    headerRow: true,
    style: { theme: "TableStyleMedium2", showRowStripes: true },
    columns: columns.map(([, name]) => ({ name, filterButton: true })),
    rows: rows.map((row, index) =>
      columns.map(([key]) => (key === "serial" ? index + 1 : (row[key] ?? "")))
    ),
  });
  rows.forEach((_, index) => {
    sheet.getRow(index + 4).alignment = { wrapText: true, vertical: "top" };
    sheet.getRow(index + 4).height = 38;
  });
  const buffer = await book.xlsx.writeBuffer();
  const { saveTeamflowBlob } = await import("./api");
  saveTeamflowBlob(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    `teamflow-${config.title.toLowerCase().replaceAll(" ", "-")}.xlsx`
  );
}
