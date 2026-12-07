import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import AttendanceInsights, { workingDaysBetween } from "./AttendanceInsights";
import {
  editAttendance,
  getEmployeeAttendance,
  setEmployeeAttendanceDate,
} from "../api/employeeApi";
jest.mock("../api/employeeApi", () => ({
  getEmployeeAttendance: jest.fn(),
  editAttendance: jest.fn(),
  setEmployeeAttendanceDate: jest.fn(),
}));
jest.mock("./AttendanceActions", () => () => <div>Company Holidays</div>);
jest.mock("recharts", () => ({
  ResponsiveContainer: ({ children }) => <div>{children}</div>,
  ComposedChart: () => <div>Working hours chart</div>,
  Area: () => null,
  Line: () => null,
  CartesianGrid: () => null,
  ReferenceLine: () => null,
  Tooltip: () => null,
  XAxis: () => null,
  YAxis: () => null,
}));
const response = {
  success: true,
  summary: {
    present_days: 2,
    on_time_days: 1,
    late_days: 1,
    half_days: 1,
    total_hours: 13.5,
    average_hours: 6.75,
    leave_days: 0.5,
  },
  trend: [{ date: "2026-10-01", hours: 9 }],
  calendar: [{ date: "2026-10-01", admin_created: 0 }],
  holidays: [],
  leaves: [],
  data: [
    {
      id: 1,
      date: "2026-10-01",
      time_in: "09:30:00",
      time_out: "18:30:00",
      hours: 9,
      status: 1,
      work_status: "completed",
      notes: "",
    },
  ],
  pagination: { total: 21, page: 1, total_pages: 3 },
};
beforeEach(() => {
  jest.clearAllMocks();
  getEmployeeAttendance.mockResolvedValue(response);
});
test("working-day totals exclude weekends and required holidays without duplicating dates", () => {
  expect(
    workingDaysBetween("2026-10-01", "2026-10-05", [
      { date: "2026-10-02", is_optional: 0 },
      { date: "2026-10-02", is_optional: 0 },
      { date: "2026-10-05", is_optional: 1 },
    ])
  ).toBe(2);
});
test("date range applies explicitly and history filters use server pagination", async () => {
  render(<AttendanceInsights employeeId={7} />);
  await screen.findByText("13.5h");
  await waitFor(() => expect(screen.queryByText("Loading attendance...")).not.toBeInTheDocument());
  expect(screen.getByText("Leaves Taken")).toBeInTheDocument();
  const reports = () => getEmployeeAttendance.mock.calls.filter((call) => call[1].limit === 10);
  const count = reports().length;
  fireEvent.change(screen.getByLabelText("Attendance from date"), {
    target: { value: "2026-10-01" },
  });
  fireEvent.change(screen.getByLabelText("Attendance to date"), {
    target: { value: "2026-10-06" },
  });
  expect(reports()).toHaveLength(count);
  fireEvent.click(screen.getByRole("button", { name: "Apply" }));
  await waitFor(() =>
    expect(getEmployeeAttendance).toHaveBeenCalledWith(
      7,
      expect.objectContaining({
        start_date: "2026-10-01",
        end_date: "2026-10-06",
        limit: 10,
        page: 1,
      })
    )
  );
  fireEvent.change(screen.getByLabelText("Attendance status"), { target: { value: "late" } });
  await waitFor(() =>
    expect(getEmployeeAttendance).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ status: "late", page: 1 })
    )
  );
  fireEvent.change(screen.getByLabelText("Attendance month"), { target: { value: "2026-10" } });
  fireEvent.change(screen.getByLabelText("Search attendance by date"), {
    target: { value: "2026-10-02" },
  });
  await waitFor(() =>
    expect(getEmployeeAttendance).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ status: "late", month: "2026-10", search_date: "2026-10-02" })
    )
  );
  expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
});
test("calendar navigation loads a complete month and viewing cannot mark attendance", async () => {
  render(<AttendanceInsights employeeId={7} />);
  await screen.findByText("13.5h");
  fireEvent.change(screen.getByLabelText("Attendance to date"), {
    target: { value: "2026-10-06" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Apply" }));
  await screen.findByText("October 2026");
  fireEvent.click(screen.getByRole("button", { name: "Next month" }));
  await waitFor(() =>
    expect(getEmployeeAttendance).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ start_date: "2026-11-01", end_date: "2026-11-30", limit: 1 })
    )
  );
  fireEvent.click(screen.getByRole("button", { name: /2026-11-02:/ }));
  expect(setEmployeeAttendanceDate).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
test("permission-controlled correction stays open after an error and can retry", async () => {
  editAttendance
    .mockRejectedValueOnce({ response: { data: { message: "Please retry" } } })
    .mockResolvedValueOnce({ success: true });
  render(<AttendanceInsights employeeId={7} canManage />);
  await screen.findByText("13.5h");
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Correction Reason"), {
    target: { value: "Verified timesheet" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save Correction" }));
  await screen.findByText("Please retry");
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Save Correction" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(editAttendance).toHaveBeenLastCalledWith(1, {
    time_in: "09:30",
    time_out: "18:30",
    notes: "Verified timesheet",
  });
});
