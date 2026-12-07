import { normalizeDate } from "./documentReview";
import { stateNames } from "./licenseRules/stateNames";

export const frontFields = [
  ["lastName", "Last name"],
  ["firstName", "First / given name"],
  ["licenseNumber", "License number"],
  ["dateOfBirth", "Date of birth", "date"],
  ["sex", "Sex marker"],
  ["issueDate", "Issue date", "date"],
  ["expirationDate", "Expiration date", "date"],
  ["licenseClass", "License class"],
  ["frontEndorsements", "Front endorsements"],
  ["frontRestrictions", "Front restrictions"],
  ["documentDiscriminator", "Document discriminator (DD)"],
  ["secretaryOfState", "Secretary of State name"],
  ["txDirectorName", "Director name"],
  ["heightInches", "Height in inches"],
  ["weightPounds", "Weight in pounds"],
];
export const backFields = [
  ["backLicenseNumber", "Printed license number"],
  ["backDateOfBirth", "Printed date of birth"],
  ["backFormSeriesCode", "Form / series code"],
  ["backRevDate", "Revision date"],
  ["backClassDescription", "Class description"],
  ["backEndorsements", "Back endorsements"],
  ["backRestrictions", "Back restrictions"],
];
export const emptyLicenseForm = () =>
  Object.fromEntries(
    [...frontFields, ...backFields]
      .map(([key]) => [key, ""])
      .concat([
        ["issuingState", ""],
        ["verificationScope", "both"],
        ["limitedTerm", false],
        ["realId", false],
        ["txStarColor", "unknown"],
      ])
  );

// Use labelled evidence only. Never copy a front value into a missing back field.
export function extractLicenseFields(text, side = "front") {
  const lines = String(text || "")
    .slice(0, 100000)
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.trim());
  function value(labels) {
    const regex = new RegExp(
      "^(?:\\d{1,2}[a-z]?\\s+)?(?:" + labels + ")(?=\\s|:|#|$)\\s*[:#.-]?\\s*(.*)$",
      "i"
    );
    for (let i = 0; i < lines.length; i++) {
      const match = lines[i].match(regex);
      if (!match) continue;
      const raw = match[1] || lines[i + 1] || "";
      if (
        /^(?:\d+[a-z]?\s+)?(?:last name|first name|surname|given name|DOB|EXP|ISS|SEX|CLASS|DD|License number)\s*[:#]/i.test(
          raw
        )
      )
        continue;
      return raw
        .split(/\s+(?=(?:\d{1,2}[a-z]?\s+)?(?:DOB|EXP|ISS|SEX|DD|CLASS|REST|END)\s*[:#]?\s)/i)[0]
        .trim()
        .slice(0, 120);
    }
    return "";
  }
  const date = (labels) => {
    const raw = value(labels),
      match = raw.match(/\b(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4})\b/);
    return normalizeDate(match?.[0] || raw) || "";
  };
  const number = value(
    "(?:driver.?s? )?licen[cs]e(?: number| no[.]?)?|DL(?: number| no[.]?)?|ID number"
  );
  const usDate = (labels) => {
    const iso = date(labels);
    return iso ? iso.slice(5, 7) + "/" + iso.slice(8, 10) + "/" + iso.slice(0, 4) : "";
  };
  if (side === "back")
    return Object.fromEntries(
      Object.entries({
        backLicenseNumber: number.toUpperCase(),
        backDateOfBirth: usDate("DOB|date of birth|birth date"),
        backFormSeriesCode: value("form(?: / series)?(?: code)?|series(?: code)?"),
        backRevDate: usDate("REV[.]?|revision date"),
        backClassDescription: value("class description|class"),
        backEndorsements: value("endorsements?|END"),
        backRestrictions: value("restrictions?|REST"),
      }).filter(([, v]) => v)
    );
  const found = {
    lastName: value("LN|last name|surname|family name"),
    firstName: value("FN|first name|given names?"),
    licenseNumber: number.toUpperCase(),
    dateOfBirth: date("DOB|date of birth|birth date"),
    issueDate: date("ISS|issued|issue date|date of issue"),
    expirationDate: date("EXP|expires|expiration date|expiry date|valid through"),
    licenseClass: value("class"),
    frontEndorsements: value("endorsements?|END"),
    frontRestrictions: value("restrictions?|REST"),
    documentDiscriminator: value("DD|document discriminator"),
    secretaryOfState: value("secretary of state"),
    txDirectorName: value("director(?: name)?"),
    heightInches: value("height in inches"),
    weightPounds: value("weight(?: in pounds)?|WGT"),
  };
  if (!found.lastName)
    found.lastName = (lines.find((line) => /^1\s+[A-Za-z][A-Za-z .'-]+$/.test(line)) || "").replace(
      /^1\s+/,
      ""
    );
  if (!found.firstName)
    found.firstName = (
      lines.find((line) => /^2\s+[A-Za-z][A-Za-z .'-]+$/.test(line)) || ""
    ).replace(/^2\s+/, "");
  const height = value("height(?: in inches)?|HGT|HT");
  const feet = height.match(/^(\d)[ '\-]+(\d{1,2})/);
  if (feet && +feet[2] < 12) found.heightInches = String(+feet[1] * 12 + +feet[2]);
  else if (/^\d{2}$/.test(height)) found.heightInches = height;
  const sex = value("sex").match(/^[MFX]\b/i);
  if (sex) found.sex = sex[0].toUpperCase();
  const header = lines.slice(0, 8).join(" "),
    state = value("issuing state|state|jurisdiction").toUpperCase();
  const entry = Object.entries(stateNames).find(
    ([code, name]) =>
      state === code ||
      state === name.toUpperCase() ||
      new RegExp("\\b" + name + "\\b", "i").test(header)
  );
  if (entry) found.issuingState = entry[0];
  return Object.fromEntries(Object.entries(found).filter(([, v]) => v));
}
