import { act, renderHook, waitFor } from "@testing-library/react";
import useAttendancePresence, { attendancePresence } from "./useAttendancePresence";
import { getTodayAttendance } from "../api/employeeApi";
jest.mock("../api/employeeApi", () => ({ getTodayAttendance: jest.fn() }));
const state = (time, record = { time_out: "00:00:00" }, work_date = "2026-10-07") => ({
  data: {
    success: true,
    current_time: time,
    work_date,
    schedule: { work_end: "18:30:00" },
    record,
  },
  receivedAt: 1000,
});
beforeEach(() => jest.clearAllMocks());
test("online and offline reflect attendance punches rather than application login", () => {
  expect(attendancePresence(state("2026-10-07T09:55:00-04:00"), 1000).state).toBe("online");
  expect(attendancePresence(state("2026-10-07T09:55:00-04:00", null), 1000).state).toBe("offline");
  expect(
    attendancePresence(state("2026-10-07T18:45:00-04:00", { time_out: "18:40:00" }), 1000).state
  ).toBe("offline");
});
test("server clock crosses the configured shift end and resets on the next Eastern day", () => {
  const snapshot = state("2026-10-07T18:30:00-04:00");
  expect(attendancePresence(snapshot, 1000).state).toBe("online");
  expect(attendancePresence(snapshot, 2000).state).toBe("overdue");
  expect(
    attendancePresence(
      state("2026-01-07T18:31:00-05:00", { time_out: "00:00:00" }, "2026-01-07"),
      1000
    ).state
  ).toBe("overdue");
  expect(attendancePresence(state("2026-10-08T00:01:00-04:00"), 1000).state).toBe("offline");
});
test("unknown response cannot show a false online status", () => {
  expect(attendancePresence(null).state).toBe("unknown");
  expect(
    attendancePresence({ data: { record: { time_out: "00:00:00" } }, receivedAt: 1000 }, 1000).state
  ).toBe("unknown");
});
test("candidate presence expires at its server deadline without waiting for another request", () => {
  const snapshot = state("2026-10-07T17:59:59-04:00");
  snapshot.data.auto_clock_out_at = "2026-10-07T22:00:00+00:00";
  expect(attendancePresence(snapshot, 1000).state).toBe("online");
  expect(attendancePresence(snapshot, 2000).state).toBe("offline");
  expect(attendancePresence(snapshot, 2000).label).toContain("9 hours");
});
test("refreshes self attendance after clock events and cleans listeners on unmount", async () => {
  getTodayAttendance.mockResolvedValue(state("2026-10-07T09:55:00-04:00").data);
  const { result, unmount } = renderHook(() => useAttendancePresence(7, true));
  await waitFor(() => expect(result.current.state).toBe("online"));
  expect(getTodayAttendance).toHaveBeenCalledWith(undefined, true);
  getTodayAttendance.mockResolvedValue(state("2026-10-07T19:00:00-04:00").data);
  act(() => window.dispatchEvent(new Event("e2e-attendance-changed")));
  await waitFor(() => expect(result.current.state).toBe("overdue"));
  unmount();
  const count = getTodayAttendance.mock.calls.length;
  act(() => window.dispatchEvent(new Event("e2e-attendance-changed")));
  expect(getTodayAttendance).toHaveBeenCalledTimes(count);
});
test("does not request attendance without permission", () => {
  renderHook(() => useAttendancePresence(7, false));
  expect(getTodayAttendance).not.toHaveBeenCalled();
});
