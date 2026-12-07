import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import NotificationsPage from "./NotificationsPage";
import {
  getNotificationCenter,
  markAllNotificationsRead,
  markNotificationRead,
} from "../../api/chatApi";
const mockNavigate = jest.fn();
jest.mock("react-router-dom", () => ({ useNavigate: () => mockNavigate }), { virtual: true });
jest.mock("../../api/chatApi", () => ({
  getNotificationCenter: jest.fn(),
  markAllNotificationsRead: jest.fn(),
  markNotificationRead: jest.fn(),
}));
const items = [
  {
    id: 1,
    title: "Review your timesheet",
    body: "Your weekly review is ready.",
    type: "timesheet_review",
    is_read: 0,
    created_at: "2026-11-16 10:00:00",
    destination_url: "/dashboard/teamflow/timesheets",
  },
  {
    id: 2,
    title: "Project assigned",
    body: "You joined a project.",
    type: "project_assigned",
    is_read: 1,
    created_at: "2026-11-15 10:00:00",
    destination_url: "/dashboard/teamflow/projects/4",
  },
];
beforeEach(() => {
  jest.clearAllMocks();
  getNotificationCenter.mockResolvedValue({ items, unread: 1 });
  markNotificationRead.mockResolvedValue({});
  markAllNotificationsRead.mockResolvedValue({});
});
test("filters and searches notification activity", async () => {
  render(<NotificationsPage />);
  await screen.findByText("Review your timesheet");
  fireEvent.click(screen.getByRole("button", { name: "Unread 1" }));
  expect(screen.queryByText("Project assigned")).toBeNull();
  fireEvent.change(screen.getByRole("searchbox", { name: "Search notifications" }), {
    target: { value: "not found" },
  });
  expect(
    screen.getByText("No updates match these filters. Try another category or search.")
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
  expect(screen.getByText("Project assigned")).toBeInTheDocument();
});
test("marks an update read and opens only its internal destination", async () => {
  render(<NotificationsPage />);
  fireEvent.click(await screen.findByRole("button", { name: /^Review your timesheet/ }));
  await waitFor(() => expect(markNotificationRead).toHaveBeenCalledWith(1));
  expect(mockNavigate).toHaveBeenCalledWith("/dashboard/teamflow/timesheets");
});
test("rejects external notification redirect URLs", async () => {
  getNotificationCenter.mockResolvedValue({
    items: [{ ...items[0], is_read: 1, destination_url: "https://evil.example/phishing" }],
    unread: 0,
  });
  render(<NotificationsPage />);
  fireEvent.click(await screen.findByRole("button", { name: /^Review your timesheet/ }));
  expect(mockNavigate).toHaveBeenCalledWith("/dashboard/my-profile");
});
test("shows mutation failures without silently claiming success", async () => {
  markAllNotificationsRead.mockRejectedValue(Error("Offline"));
  render(<NotificationsPage />);
  await screen.findByText("Review your timesheet");
  fireEvent.click(screen.getByRole("button", { name: "Mark all as read" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Notifications could not be updated");
});
test("mark all read updates the inbox and reports success", async () => {
  getNotificationCenter
    .mockResolvedValueOnce({ items, unread: 1 })
    .mockResolvedValue({ items: items.map((item) => ({ ...item, is_read: 1 })), unread: 0 });
  render(<NotificationsPage />);
  await screen.findByText("Review your timesheet");
  fireEvent.click(screen.getByRole("button", { name: "Mark all as read" }));
  await waitFor(() => expect(markAllNotificationsRead).toHaveBeenCalledTimes(1));
  expect(await screen.findByRole("status")).toHaveTextContent("All notifications marked as read.");
});
