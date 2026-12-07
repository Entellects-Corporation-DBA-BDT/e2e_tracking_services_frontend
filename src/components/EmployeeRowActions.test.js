import { fireEvent, render, screen } from "@testing-library/react";
import EmployeeRowActions from "./EmployeeRowActions";
const employee = { id: 1, legal_name: "Test Employee", user_id: null };
test("unassigned employees expose permitted actions and execute Assign", () => {
  const assign = jest.fn();
  render(<EmployeeRowActions employee={employee} canEdit canDelete canAssign onAssign={assign} />);
  fireEvent.mouseEnter(screen.getByRole("button"));
  expect(screen.getAllByRole("menuitem").map((e) => e.textContent)).toEqual([
    "View",
    "Edit",
    "Delete",
    "Assign User",
  ]);
  fireEvent.click(screen.getByRole("menuitem", { name: "Assign User" }));
  expect(assign).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("menu")).toBeNull();
});
test("linked employees never expose Assign and permissions hide editing and deletion", () => {
  render(<EmployeeRowActions employee={{ ...employee, user_id: 5 }} canAssign />);
  fireEvent.click(screen.getByRole("button"));
  expect(screen.getAllByRole("menuitem").map((e) => e.textContent)).toEqual(["View"]);
  fireEvent.pointerDown(document.body);
  expect(screen.queryByRole("menu")).toBeNull();
});
test("menu escapes table clipping and supports keyboard dismissal", () => {
  render(<EmployeeRowActions employee={employee} canEdit />);
  const trigger = screen.getByRole("button");
  fireEvent.keyDown(trigger, { key: "ArrowDown" });
  expect(screen.getByRole("menu").parentElement).toBe(document.body);
  fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
  expect(screen.queryByRole("menu")).toBeNull();
  expect(trigger).toHaveFocus();
});
