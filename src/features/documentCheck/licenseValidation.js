import { validateInput } from "./licenseRules/validation";

// Findings come from the imported printed-field rules, not OCR confidence.
export function validateLicenseForm(form) {
  const result = validateInput(form);
  const checks = result.checks
    .filter((item) =>
      form.verificationScope === "front"
        ? item.group === "front"
        : form.verificationScope === "back"
          ? item.group === "front_back"
          : true
    )
    .map((item) =>
      item.id === "birth_sex_code" && !["M", "F"].includes(form.sex)
        ? {
            ...item,
            result: "skipped",
            detail:
              "The configured encoded-value rule supports M/F only. Confirm this printed field manually.",
          }
        : item
    );
  return {
    checks,
    status: checks.some((item) => item.result === "fail")
      ? "failed"
      : checks.some((item) => ["review", "skipped"].includes(item.result))
        ? "review"
        : "passed",
  };
}
