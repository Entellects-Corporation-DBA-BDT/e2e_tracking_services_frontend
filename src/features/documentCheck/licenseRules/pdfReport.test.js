jest.mock("jspdf", () => {
  global.TextEncoder = require("util").TextEncoder;
  global.TextDecoder = require("util").TextDecoder;
  return jest.requireActual("jspdf");
});
import { buildValidationReport } from "./pdfReport";
import { emptyLicenseForm } from "../licenseExtraction";
test.each(["front", "back", "both"])(
  "PDF contains only the selected %s groups and masks identifiers",
  (scope) => {
    const form = {
      ...emptyLicenseForm(),
      issuingState: "IL",
      verificationScope: scope,
      licenseNumber: "S35210092688",
      backLicenseNumber: "S35210092688",
    };
    const checks = [
      {
        id: "front-check",
        group: "front",
        name: "Front rule",
        result: "pass",
        detail: "Printed number S35210092688.",
      },
      {
        id: "back-check",
        group: "front_back",
        name: "Back rule",
        result: "review",
        detail: "Review printed back.",
      },
    ];
    const pdf = buildValidationReport(form, { status: "review", checks }).output();
    expect(pdf).toContain("%PDF");
    expect(pdf).not.toContain("S35210092688");
    if (scope === "front") {
      expect(pdf).toContain("Front checks");
      expect(pdf).not.toContain("Back rule");
    }
    if (scope === "back") {
      expect(pdf).toContain("Back checks");
      expect(pdf).not.toContain("Front rule");
    }
    if (scope === "both") {
      expect(pdf).toContain("Front vs. back checks");
      expect(pdf).toContain("Front checks");
    }
  }
);
