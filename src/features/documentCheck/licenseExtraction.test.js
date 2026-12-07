import { extractLicenseFields, emptyLicenseForm } from "./licenseExtraction";
import { validateLicenseForm } from "./licenseValidation";

test("extracts labelled front fields and normalizes dates without choosing unknown visual features", () => {
  const fields = extractLicenseFields(
    "TEXAS DRIVER LICENSE\n1 EXAMPLE\n2 ALEX\n4d DL NO 12345678\n3 DOB 01/14/1990\n4a ISS 01/14/2024\n4b EXP 01/14/2032\n9 CLASS C\n15 SEX F\n12 REST NONE"
  );
  expect(fields).toMatchObject({
    issuingState: "TX",
    lastName: "EXAMPLE",
    firstName: "ALEX",
    licenseNumber: "12345678",
    dateOfBirth: "1990-01-14",
    issueDate: "2024-01-14",
    expirationDate: "2032-01-14",
    sex: "F",
    frontRestrictions: "NONE",
  });
  expect(fields.realId).toBeUndefined();
  expect(fields.txStarColor).toBeUndefined();
});
test("extracts back evidence independently and does not invent missing fields", () => {
  expect(
    extractLicenseFields(
      "License Number: S35210092688\nDOB: 03/26/1992\nForm code: ILSORL01\nREV: 01/01/2020\nClass description: Example printed class\nEndorsements: NONE\nRestrictions: NONE",
      "back"
    )
  ).toMatchObject({
    backLicenseNumber: "S35210092688",
    backDateOfBirth: "03/26/1992",
    backFormSeriesCode: "ILSORL01",
    backRevDate: "01/01/2020",
  });
  expect(extractLicenseFields("Unreadable scan")).toEqual({});
});
test("never certifies an empty or unknown-marker form as passed", () => {
  const result = validateLicenseForm({
    ...emptyLicenseForm(),
    issuingState: "IL",
    verificationScope: "front",
  });
  expect(result.status).not.toBe("passed");
  expect(result.checks.some((item) => item.id.startsWith("missing_"))).toBe(false);
  expect(result.checks.find((item) => item.id === "birth_sex_code").result).toBe("skipped");
});

test("does not confuse a license title or adjacent labels with the document number and reads printed height", () => {
  const result = extractLicenseFields(
    "DRIVER LICENSE\nLast name: EXAMPLE\nLicense number: A1234567\nHGT: 5-08"
  );
  expect(result.licenseNumber).toBe("A1234567");
  expect(result.heightInches).toBe("68");
});
