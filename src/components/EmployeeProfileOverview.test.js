import { render, screen } from "@testing-library/react";
import EmployeeProfileOverview from "./EmployeeProfileOverview";
test("shows actual attendance totals without inventing projects or a percentage", () => {
  render(
    <EmployeeProfileOverview
      employee={{ collection: {} }}
      attendance={{ summary: { present_days: 19, total_hours: 320 } }}
      canViewAttendance
    />
  );
  expect(screen.getByText("320h")).toBeInTheDocument();
  expect(screen.getByText("19")).toBeInTheDocument();
  expect(screen.queryByText("95%")).not.toBeInTheDocument();
  expect(screen.queryByText(/Projects/)).not.toBeInTheDocument();
});
test("missing joining dates do not create a fictitious timeline", () => {
  render(
    <EmployeeProfileOverview
      details
      employee={{ date_of_joining: "0000-00-00", collection: {} }}
      canViewAttendance
    />
  );
  expect(screen.getByText(/Employment and document activity will appear/)).toBeInTheDocument();
  expect(screen.queryByText(/Invalid Date/)).not.toBeInTheDocument();
});
test("leave and activity show independently", () => {
  const { rerender } = render(
    <EmployeeProfileOverview
      details
      section="profile-leave"
      employee={{ collection: {} }}
      attendance={{ leaves: [] }}
      canViewAttendance
    />
  );
  expect(screen.getByText("Approved Leave (This Month)")).toBeInTheDocument();
  expect(screen.queryByText("Work Timeline")).not.toBeInTheDocument();
  rerender(
    <EmployeeProfileOverview
      details
      section="profile-activity"
      employee={{ collection: {} }}
      canViewAttendance
    />
  );
  expect(screen.getByText("Work Timeline")).toBeInTheDocument();
  expect(screen.queryByText("Approved Leave (This Month)")).not.toBeInTheDocument();
});
