import { TextEncoder, TextDecoder } from "util";
global.TextEncoder = TextEncoder;
global.TextDecoder = TextDecoder;
import { employeeIdCardDetails, createEmployeeIdCardPdf } from "./employeeIdCard";
test("uses saved employee details and handles absent values without fabricated data", () => {
  expect(
    employeeIdCardDetails({
      employee_id: "BDT-I-081",
      firstname: "Ramarao",
      lastname: "Kalinga",
      role: "Web Developer",
      date_of_joining: "2024-12-05",
      collection: { current_address: "Visakhapatnam" },
      payroll_profile: { department: "Development", location: "Old address" },
    })
  ).toEqual({
    id: "BDT-I-081",
    name: "Ramarao Kalinga",
    role: "Web Developer",
    joined: "05 Dec 2024",
    department: "Web Developer",
    location: "Visakhapatnam",
  });
  expect(employeeIdCardDetails({}).department).toBe("Not assigned");
});
test("produces a valid two-page portrait PDF at physical ID card size", async () => {
  const doc = await createEmployeeIdCardPdf(
    employeeIdCardDetails({
      employee_id: "BDT-I-081",
      legal_name: "Ramarao Kalinga",
      role: "Web Developer",
    }),
    "",
    "",
    ""
  );
  expect(doc.getNumberOfPages()).toBe(2);
  expect(doc.internal.pageSize.getWidth()).toBeCloseTo(54, 1);
  expect(doc.internal.pageSize.getHeight()).toBeCloseTo(85.6, 1);
  expect(doc.output()).toMatch(/^%PDF/);
  expect(doc.output()).toContain("Employee ID Card - BDT-I-081");
});
