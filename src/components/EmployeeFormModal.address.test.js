import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import EmployeeFormModal from "./EmployeeFormModal";
import { getPositions, updateEmployee, updateMyEmployeeProfile } from "../api/employeeApi";
jest.mock("../api/employeeApi", () => ({
  getPositions: jest.fn().mockResolvedValue({ data: [] }),
  updateEmployee: jest.fn().mockResolvedValue({ success: true, message: "Saved" }),
  updateMyEmployeeProfile: jest.fn().mockResolvedValue({ success: true, message: "Saved" }),
}));
beforeEach(() => {
  getPositions.mockResolvedValue({ data: [] });
  updateEmployee.mockResolvedValue({ success: true, message: "Saved" });
  updateMyEmployeeProfile.mockResolvedValue({ success: true, message: "Saved" });
});
const employee = {
  id: 7,
  firstname: "Test",
  lastname: "Employee",
  contact_info: "1234567890",
  gender: "Male",
  address: "Permanent home",
  collection: { email: "test@example.com", current_address: "Old current home" },
};
test.each([true, false])(
  "current address is editable and sent with personal updates (self=%s)",
  async (selfService) => {
    render(
      <EmployeeFormModal
        employee={employee}
        inline
        selfService={selfService}
        editSection="personal"
        onClose={() => {}}
        onSaved={() => {}}
      />
    );
    expect(screen.getByLabelText("Current Address")).toHaveValue("Old current home");
    fireEvent.change(screen.getByLabelText("Current Address"), {
      target: { value: "New current home, Visakhapatnam" },
    });
    fireEvent.change(screen.getByLabelText("LinkedIn Profile"), {
      target: { value: "https://www.linkedin.com/in/test-employee" },
    });
    fireEvent.submit(screen.getByRole("button", { name: "Save Changes" }).closest("form"));
    await waitFor(() => {
      const calls = (selfService ? updateMyEmployeeProfile : updateEmployee).mock.calls;
      expect(calls.length).toBeGreaterThan(0);
      const data = calls.at(-1)[selfService ? 0 : 1];
      expect(JSON.parse(data.get("payload")).collection.current_address).toBe(
        "New current home, Visakhapatnam"
      );
      expect(JSON.parse(data.get("payload")).collection.linkedin_profile).toBe(
        "https://www.linkedin.com/in/test-employee"
      );
      expect(JSON.parse(data.get("payload")).address).toBe("Permanent home");
    });
  }
);
