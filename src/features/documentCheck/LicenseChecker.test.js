import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import LicenseChecker from "./LicenseChecker";
import { usePermissions } from "../../auth/PermissionContext";
import { documentCheckStatus, extractDocumentFields } from "../../api/documentCheckApi";
jest.mock("../../auth/PermissionContext", () => ({ usePermissions: jest.fn() }));
jest.mock("../../api/documentCheckApi", () => ({
  documentCheckStatus: jest.fn(),
  extractDocumentFields: jest.fn(),
}));
import { createLocalOcrSession } from "./localOcr";
import { validateDocumentFile } from "./documentReview";
jest.mock("./localOcr", () => ({ createLocalOcrSession: jest.fn() }));
jest.mock("./documentReview", () => ({
  ...jest.requireActual("./documentReview"),
  validateDocumentFile: jest.fn(),
}));
beforeEach(() => {
  jest.clearAllMocks();
  usePermissions.mockReturnValue(null);
  URL.createObjectURL = jest.fn(() => "blob:synthetic-preview");
  URL.revokeObjectURL = jest.fn();
  Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
  Object.defineProperty(window, "crypto", { value: { subtle: {} }, configurable: true });
  validateDocumentFile.mockResolvedValue("application/pdf");
});
test("automatically reads an upload, allows corrections and invalidates confirmation after edits", async () => {
  const close = jest.fn();
  createLocalOcrSession.mockReturnValue({
    read: jest.fn().mockResolvedValue({
      text: "TEXAS DRIVER LICENSE\nLast name: EXAMPLE\nFirst name: ALFX\nLicense number: 12345678\nDOB: 01/14/1990",
      pages: 1,
      confidence: 90,
    }),
    close,
  });
  render(<LicenseChecker />);
  fireEvent.change(screen.getByLabelText("Upload license front"), {
    target: { files: [new File(["fixture"], "front.pdf", { type: "application/pdf" })] },
  });
  await waitFor(() => expect(screen.getByLabelText(/First \/ given name/)).toHaveValue("ALFX"));
  expect(screen.getByLabelText("Issuing state")).toHaveValue("TX");
  fireEvent.change(screen.getByLabelText(/First \/ given name/), { target: { value: "ALEX" } });
  expect(screen.getByLabelText(/First \/ given name/)).toHaveValue("ALEX");
  fireEvent.click(screen.getByLabelText(/I checked these values/));
  expect(screen.getByRole("button", { name: "Check consistency" })).toBeEnabled();
  fireEvent.change(screen.getByLabelText(/Last name/), { target: { value: "UPDATED" } });
  expect(screen.getByRole("button", { name: "Check consistency" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Clear session" }));
  expect(screen.getByLabelText(/First \/ given name/)).toHaveValue("");
  await waitFor(() => expect(close).toHaveBeenCalled());
});
test("cancels reading without applying partial extracted data", async () => {
  const close = jest.fn();
  createLocalOcrSession.mockImplementation((progress, signal) => ({
    read: () =>
      new Promise((resolve, reject) =>
        signal.addEventListener("abort", () => reject(Error("cancelled")))
      ),
    close,
  }));
  render(<LicenseChecker />);
  fireEvent.change(screen.getByLabelText("Upload license front"), {
    target: { files: [new File(["fixture"], "front.png", { type: "image/png" })] },
  });
  fireEvent.click(await screen.findByRole("button", { name: "Cancel reading" }));
  await screen.findByRole("alert");
  expect(screen.getByLabelText(/Last name/)).toHaveValue("");
  await waitFor(() => expect(close).toHaveBeenCalled());
});

test("pins uploaded preview outside scrolling fields and never invokes AI without opt-in", async () => {
  createLocalOcrSession.mockReturnValue({
    read: jest.fn().mockResolvedValue({
      text: "First name: ALEX",
      pages: 1,
      preview: new Blob(["synthetic"], { type: "image/jpeg" }),
    }),
    close: jest.fn(),
  });
  render(<LicenseChecker />);
  expect(
    screen.queryByText("Extract fields, review details and compare your documents.")
  ).toBeNull();
  fireEvent.change(screen.getByLabelText("Upload license front"), {
    target: { files: [new File(["fixture"], "front.png", { type: "image/png" })] },
  });
  await screen.findByRole("region", { name: "Pinned uploaded document" });
  const image = screen.getByAltText("front uploaded document");
  expect(image.closest(".lc-fields-scroll")).toBeNull();
  expect(screen.getByRole("link", { name: "Open full size" })).toHaveAttribute(
    "href",
    "blob:synthetic-preview"
  );
  expect(extractDocumentFields).not.toHaveBeenCalled();
  expect(screen.getByText("Reupload front")).toBeInTheDocument();
  expect(screen.queryByText("Upload front image or PDF")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Clear session" }));
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:synthetic-preview");
});

test("AI assistance is opt-in and its failure preserves local OCR fields", async () => {
  usePermissions.mockReturnValue({ authenticated: true, can: () => true });
  documentCheckStatus.mockResolvedValue({ aiReady: true });
  extractDocumentFields.mockRejectedValue({
    response: { data: { message: "Synthetic AI unavailable" } },
  });
  createLocalOcrSession.mockReturnValue({
    read: jest.fn().mockResolvedValue({
      text: "First name: ALEX",
      pages: 1,
      preview: new Blob(["synthetic"], { type: "image/jpeg" }),
    }),
    close: jest.fn(),
  });
  render(<LicenseChecker />);
  const toggle = await screen.findByLabelText(/AI-assisted auto-fill/);
  await waitFor(() => expect(toggle).toBeEnabled());
  expect(toggle).not.toBeChecked();
  fireEvent.click(toggle);
  fireEvent.change(screen.getByLabelText("Upload license front"), {
    target: { files: [new File(["fixture"], "front.png", { type: "image/png" })] },
  });
  await waitFor(() => expect(screen.getByLabelText(/First \/ given name/)).toHaveValue("ALEX"));
  expect(screen.getByText("Synthetic AI unavailable")).toBeInTheDocument();
  expect(extractDocumentFields).toHaveBeenCalledTimes(1);
});

test("shows only the selected front, back or full result groups", async () => {
  render(<LicenseChecker />);
  fireEvent.change(screen.getByLabelText("Issuing state"), { target: { value: "IL" } });
  for (const [mode, expected, absent] of [
    ["Front only", "Front checks", "Back checks"],
    ["Back only", "Back checks", "Front checks"],
    ["Front + back", "Front vs. back checks", "Back checks"],
  ]) {
    fireEvent.click(screen.getByRole("button", { name: mode, exact: true }));
    fireEvent.click(screen.getByLabelText(/I checked these values/));
    fireEvent.click(screen.getByRole("button", { name: "Check consistency" }));
    expect(await screen.findByRole("heading", { name: expected, exact: true })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: absent, exact: true })).toBeNull();
  }
});

test("enabling AI after upload refreshes fields and exposes copyable original text", async () => {
  usePermissions.mockReturnValue({ authenticated: true, can: () => true });
  documentCheckStatus.mockResolvedValue({ aiReady: true });
  extractDocumentFields.mockResolvedValue({
    text: "First name: ALEX\nAI TRANSCRIPTION",
    fields: { firstName: "ALEX", dateOfBirth: "01/14/1990", sex: "INVALID" },
  });
  createLocalOcrSession.mockReturnValue({
    read: jest.fn().mockResolvedValue({
      text: "First name: ALFX",
      pages: 1,
      preview: new Blob(["synthetic"], { type: "image/jpeg" }),
    }),
    close: jest.fn(),
  });
  render(<LicenseChecker />);
  const toggle = await screen.findByLabelText(/AI-assisted auto-fill/);
  await waitFor(() => expect(toggle).toBeEnabled());
  fireEvent.change(screen.getByLabelText("Upload license front"), {
    target: { files: [new File(["fixture"], "front.png", { type: "image/png" })] },
  });
  await waitFor(() => expect(screen.getByLabelText(/First \/ given name/)).toHaveValue("ALFX"));
  expect(extractDocumentFields).not.toHaveBeenCalled();
  fireEvent.click(toggle);
  await waitFor(() => expect(screen.getByLabelText(/First \/ given name/)).toHaveValue("ALEX"));
  expect(screen.getByLabelText(/Date of birth/)).toHaveValue("1990-01-14");
  expect(screen.getByLabelText("Sex marker")).toHaveValue("");
  expect(extractDocumentFields).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Text", exact: true }));
  expect(screen.getByLabelText("Text read from document")).toHaveValue(
    "First name: ALEX\nAI TRANSCRIPTION"
  );
  fireEvent.click(toggle);
  expect(screen.getByLabelText("Text read from document")).toHaveValue("First name: ALFX");
  fireEvent.click(toggle);
  await waitFor(() => expect(screen.getByLabelText(/First \/ given name/)).toBeEnabled());
  expect(screen.getByLabelText("Text read from document")).toHaveAttribute("readonly");
  fireEvent.click(screen.getByRole("button", { name: "Refresh AI fields" }));
  await waitFor(() => expect(extractDocumentFields).toHaveBeenCalledTimes(3));
});
