import { jsPDF } from "jspdf";
import { stateNames } from "./stateNames";
const tones = {
  pass: [25, 137, 105],
  fail: [180, 64, 79],
  review: [169, 125, 40],
  skipped: [111, 123, 143],
};
const statusText = {
  passed: "PASSED CONSISTENCY CHECKS",
  failed: "INCONSISTENCIES FOUND",
  review: "MANUAL REVIEW NEEDED",
};
const maskNumber = (value) => (value ? "****" + value.replace(/-/g, "").slice(-4) : "Not provided");
function redact(text, form) {
  let value = text;
  for (const raw of [
    form.licenseNumber,
    form.licenseNumber.replace(/-/g, ""),
    form.backLicenseNumber,
    form.dateOfBirth,
    form.backDateOfBirth,
    form.documentDiscriminator,
  ]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length))
    value = value.split(raw).join("[masked]");
  return value;
}
export function buildValidationReport(form, result) {
  const doc = new jsPDF({ unit: "pt", format: "a4" }),
    width = doc.internal.pageSize.getWidth(),
    height = doc.internal.pageSize.getHeight(),
    margin = 38,
    inner = width - 2 * margin;
  let y = 0;
  const mode =
    form.verificationScope === "front"
      ? "Front only"
      : form.verificationScope === "back"
        ? "Back only"
        : "Front + back";
  const checks = result.checks.filter((item) =>
    form.verificationScope === "front"
      ? item.group === "front"
      : form.verificationScope === "back"
        ? item.group === "front_back"
        : true
  );
  function pageHeader() {
    doc.setFillColor(29, 39, 69);
    doc.rect(0, 0, width, 84, "F");
    doc.setTextColor(255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(17);
    doc.text("DOCUMENT CHECK", margin, 33);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(210, 219, 241);
    doc.text("Driving-license consistency report", margin, 51);
    doc.text((stateNames[form.issuingState] || form.issuingState) + " | " + mode, margin, 67);
    y = 104;
  }
  function room(space) {
    if (y + space > height - 48) {
      doc.addPage();
      pageHeader();
    }
  }
  function textBlock(text, size = 9, color = [92, 107, 129]) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(size);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(text, inner - 24);
    for (const line of lines) {
      room(14);
      doc.text(line, margin + 12, y);
      y += 13;
    }
  }
  pageHeader();
  doc.setFillColor(
    ...(result.status === "passed"
      ? [232, 247, 240]
      : result.status === "failed"
        ? [253, 237, 239]
        : [253, 246, 227])
  );
  doc.roundedRect(margin, y, inner, 86, 9, 9, "F");
  doc.setFillColor(
    ...(result.status === "passed"
      ? tones.pass
      : result.status === "failed"
        ? tones.fail
        : tones.review)
  );
  doc.roundedRect(margin, y, 5, 86, 2, 2, "F");
  doc.setTextColor(43, 49, 77);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text(statusText[result.status] || statusText.review, margin + 15, y + 25);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(
    "Coverage: printed-field screening only. Authenticity is not verified.",
    margin + 15,
    y + 43
  );
  doc.setTextColor(102, 113, 135);
  doc.text("Generated " + new Date().toLocaleString(), margin + 15, y + 62);
  y += 103;
  const counts = [
    ["PASS", checks.filter((c) => c.result === "pass").length],
    ["FAIL", checks.filter((c) => c.result === "fail").length],
    ["REVIEW / SKIPPED", checks.filter((c) => ["review", "skipped"].includes(c.result)).length],
  ];
  counts.forEach(([label, count], index) => {
    const x = margin + index * (inner / 3);
    doc.setFillColor(245, 247, 252);
    doc.roundedRect(x, y, inner / 3 - 8, 46, 6, 6, "F");
    doc.setTextColor(...[tones.pass, tones.fail, tones.review][index]);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.text(String(count), x + 12, y + 20);
    doc.setTextColor(103, 115, 138);
    doc.setFontSize(8);
    doc.text(label, x + 12, y + 35);
  });
  y += 56;
  doc.setFontSize(11);
  doc.setTextColor(35, 48, 73);
  doc.text("Submitted values (masked)", margin, y);
  y += 19;
  const values = [];
  if (form.verificationScope !== "back")
    values.push(
      ["Front license", maskNumber(form.licenseNumber)],
      ["Front DOB", form.dateOfBirth ? "**/**/****" : "Not provided"]
    );
  if (form.verificationScope !== "front")
    values.push(
      ["Back license", maskNumber(form.backLicenseNumber)],
      ["Back DOB", form.backDateOfBirth ? "**/**/****" : "Not provided"]
    );
  values.forEach(([label, value]) => {
    room(17);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(92, 107, 129);
    doc.text(label + ": " + value, margin + 12, y);
    y += 16;
  });
  y += 15;
  for (const [group, title] of [
    ["front", "Front checks"],
    ["front_back", form.verificationScope === "back" ? "Back checks" : "Front vs. back checks"],
  ]) {
    const rows = checks.filter((item) => item.group === group);
    if (!rows.length) continue;
    room(55);
    doc.outline?.add(null, title, { pageNumber: doc.getNumberOfPages() });
    doc.setFillColor(234, 238, 248);
    doc.roundedRect(margin, y, inner, 26, 5, 5, "F");
    doc.setTextColor(35, 48, 73);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(title, margin + 12, y + 17);
    y += 42;
    for (const item of rows) {
      const detail = redact(item.detail, form);
      doc.setFontSize(9);
      const lines = doc.splitTextToSize(detail, inner - 24);
      const rowHeight = 40 + lines.length * 13 + (item.heuristic ? 13 : 0);
      room(rowHeight);
      doc.setFillColor(248, 249, 252);
      doc.roundedRect(margin, y - 12, inner, rowHeight - 4, 6, 6, "F");
      doc.setFillColor(...(tones[item.result] || tones.review));
      doc.roundedRect(margin, y - 12, 3, rowHeight - 4, 1, 1, "F");
      doc.setFont("helvetica", "bold");
      doc.setTextColor(35, 48, 73);
      doc.text(item.name, margin + 12, y);
      doc.setTextColor(...(tones[item.result] || tones.review));
      doc.setFontSize(8);
      doc.text(
        item.result === "skipped" ? "SKIPPED" : item.result.toUpperCase(),
        width - margin - 12,
        y,
        { align: "right" }
      );
      y += 16;
      textBlock(detail);
      if (item.heuristic) {
        doc.setFontSize(8);
        doc.setTextColor(110, 119, 139);
        doc.text("Heuristic - confirm manually", margin + 12, y);
        y += 13;
      }
      doc.setDrawColor(226, 231, 240);
      doc.line(margin + 12, y + 2, width - margin - 12, y + 2);
      y += 18;
    }
  }
  room(55);
  textBlock(
    "This report reflects the confirmed printed values and the configured consistency rules. It is not proof of identity, authenticity or work eligibility. Verify original documents and authoritative records when required.",
    8
  );
  const total = doc.getNumberOfPages();
  for (let page = 1; page <= total; page++) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(118, 129, 148);
    doc.text("BeeData Technologies | Document Check", margin, height - 22);
    doc.text(page + " / " + total, width - margin, height - 22, { align: "right" });
  }
  return doc;
}
export function downloadValidationPdf(form, result) {
  buildValidationReport(form, result).save(
    "document-check-" +
      form.issuingState.toLowerCase() +
      "-" +
      form.verificationScope +
      "-" +
      new Date().toISOString().slice(0, 10) +
      ".pdf"
  );
}
