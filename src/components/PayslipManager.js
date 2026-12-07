import { useNavigate } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import {
  FaCalendarAlt,
  FaCog,
  FaEdit,
  FaEnvelope,
  FaEye,
  FaFileInvoiceDollar,
  FaMoneyCheckAlt,
  FaReceipt,
  FaTimes,
  FaUser,
} from "react-icons/fa";
import {
  generatePayslip,
  getMailSender,
  getPayslipDraft,
  getPayslipRoster,
  sendPayslip,
  updatePayslip,
} from "../api/employeeApi";
import "../styles/employeeCollection.css";
import beeDataLogo from "../assets/beedata-logo.png";
import { usePermissions } from "../auth/PermissionContext";
const money = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
const fieldMeta = {
  monthly_salary: ["Monthly Salary", "salary"],
  basic_salary: ["Basic Salary", "earnings"],
  hra: ["HRA / Housing", "earnings"],
  special_allowance: ["Special Allowance", "earnings"],
  bonus: ["Bonus / Incentive", "earnings"],
  overtime: ["Overtime", "earnings"],
  reimbursement: ["Reimbursement", "earnings"],
  other_earnings: ["Other Earnings", "earnings"],
  working_days: ["Working Days", "attendance"],
  worked_days: ["Worked Days", "attendance"],
  payable_days: ["Payable Days", "attendance"],
  max_payable_days: ["Maximum Payable Days", "attendance"],
  net_paid_days: ["Net Paid Days", "attendance"],
  present_days: ["Present Days", "attendance"],
  weekend_days: ["Weekend Days (Sat/Sun)", "attendance"],
  days_off: ["Days Off", "attendance"],
  holiday_days: ["Paid Holidays", "attendance"],
  unpaid_holidays: ["Unpaid Holidays", "attendance"],
  pl_days: ["PL Days", "leaves"],
  cl_days: ["CL Days", "leaves"],
  upl_days: ["UPL Days", "leaves"],
  half_days: ["Half Days", "leaves"],
  us_tax: ["Income Tax / TDS", "deductions"],
  pf: ["Provident Fund (PF)", "deductions"],
  esi: ["Employee State Insurance (ESI)", "deductions"],
  professional_tax: ["Professional Tax", "deductions"],
  insurance: ["Other Insurance", "deductions"],
  loan_advance: ["Loan / Salary Advance", "deductions"],
  unpaid_leave_deduction: ["UPL / Absence Deduction", "deductions"],
  other_deductions: ["Other Deductions", "deductions"],
};
const groups = [
  {
    key: "salary",
    title: "Salary Structure",
    help: "Monthly package and the employee's regular salary structure.",
    icon: FaMoneyCheckAlt,
  },
  {
    key: "attendance",
    title: "Attendance Summary",
    help: "Auto-calculated for the selected payroll month. HR may correct values when required.",
    icon: FaCalendarAlt,
  },
  {
    key: "leaves",
    title: "Leave & Day Adjustments",
    help: "Paid Leave (PL), Casual Leave (CL), Unpaid Leave (UPL), holidays, and half days.",
    icon: FaCalendarAlt,
  },
  {
    key: "earnings",
    title: "Earnings & Additions",
    help: "Regular earnings plus this month's variable additions and reimbursements.",
    icon: FaReceipt,
  },
  {
    key: "deductions",
    title: "Deductions & Statutory Contributions",
    help: "TDS, PF, ESI, insurance, advances, unpaid leave, and other recoveries.",
    icon: FaReceipt,
  },
];
const earns = [
  "basic_salary",
  "hra",
  "special_allowance",
  "bonus",
  "overtime",
  "reimbursement",
  "other_earnings",
];
const cuts = [
  "us_tax",
  "pf",
  "esi",
  "professional_tax",
  "insurance",
  "loan_advance",
  "unpaid_leave_deduction",
  "other_deductions",
];
const fieldsFor = (key) => Object.entries(fieldMeta).filter(([, meta]) => meta[1] === key);
const profileFields = [
  ["father_name", "Father Name", "text"],
  ["pan_number", "PAN Number", "text"],
  ["uan_number", "UAN Number", "text"],
  ["pf_account_number", "PF Account Number", "text"],
  ["esi_number", "ESI Account Number", "text"],
  ["bank_name", "Bank Name", "text"],
  ["bank_account_number", "Bank Account Number", "text"],
  ["ifsc_code", "IFSC Code", "text"],
  ["date_of_joining", "Date of Joining", "date"],
  ["date_of_birth", "Date of Birth", "date"],
  ["gender", "Gender", "text"],
  ["pay_mode", "Pay Mode", "text"],
  ["department", "Department", "text"],
  ["location", "Work Location (Visakhapatnam)", "text"],
  ["permanent_address", "Permanent Address", "text"],
];
const contributionFields = [
  ["employer_pf", "Employer PF"],
  ["pension_fund", "Pension Fund"],
  ["employer_esi", "Employer ESI"],
  ["ctc_other", "Other Employer CTC"],
];
const leaveBalanceFields = [
  ["leave_cl_opening", "CL Opening"],
  ["leave_cl_available", "CL Available"],
  ["leave_cl_carried", "CL Carried Forward"],
  ["leave_cl_max", "CL Maximum Eligible"],
  ["leave_cl_encashed", "CL Encashed / Lapsed"],
  ["leave_cl_previous_used", "CL Previously Used"],
  ["leave_pl_opening", "PL Opening"],
  ["leave_pl_available", "PL Available"],
  ["leave_pl_carried", "PL Carried Forward"],
  ["leave_pl_max", "PL Maximum Eligible"],
  ["leave_pl_encashed", "PL Encashed / Lapsed"],
  ["leave_pl_previous_used", "PL Previously Used"],
  ["comp_off_opening", "Comp Off Opening"],
  ["comp_off_available", "Comp Off Available"],
  ["comp_off_carried", "Comp Off Carried Forward"],
  ["comp_off_max", "Comp Off Maximum Eligible"],
  ["comp_off_encashed", "Comp Off Encashed / Lapsed"],
  ["comp_off_previous_used", "Comp Off Previously Used"],
  ["comp_off_availed", "Comp Off Availed"],
];
function PayslipDocument({ p }) {
  const d = p?.snapshot || p;
  if (!d) return null;
  const monthLabel = new Date(`${d.pay_month}-01T12:00:00`).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
  const ctc =
    Number(p.gross_earnings || 0) + contributionFields.reduce((s, [k]) => s + Number(d[k] || 0), 0);
  const info = [
    ["Employee Name", d.employee_name, "Employee Code", d.employee_id],
    ["Father Name", d.father_name, "Date of Joining", d.date_of_joining],
    ["PAN", d.pan_number, "Bank A/c No.", d.bank_account_number],
    [
      "UAN / PF A/c",
      [d.uan_number, d.pf_account_number].filter(Boolean).join(" / "),
      "Bank / Pay Mode",
      [d.bank_name, d.pay_mode].filter(Boolean).join(" / "),
    ],
    ["Designation", d.designation, "ESI A/c No.", d.esi_number],
    [
      "Department / Location",
      [d.department, d.location].filter(Boolean).join(" / "),
      "Gender / DOB",
      [d.gender, d.date_of_birth].filter(Boolean).join(" / "),
    ],
  ];
  return (
    <article className="payslip-document reference-payslip">
      <header>
        <img className="payslip-logo" src={beeDataLogo} alt="BeeData Technologies" />
        <div>
          <strong>BEEDATA TECHNOLOGIES</strong>
          <span>H.NO 8-2-224/B/4, Poona Space, 3rd Floor, Yousufguda, Hyderabad - 500045</span>
          <span>040-23739542 | hrteam@bedatatech.com</span>
        </div>
      </header>
      <h2>PAY SLIP FOR THE MONTH OF {monthLabel.toUpperCase()}</h2>
      <table className="payslip-info">
        <tbody>
          {info.map((r, i) => (
            <tr key={i}>
              <th>{r[0]}</th>
              <td>{r[1] || "-"}</td>
              <th>{r[2]}</th>
              <td>{r[3] || "-"}</td>
            </tr>
          ))}
          <tr>
            <th>Permanent Address</th>
            <td colSpan="3">{d.permanent_address || "-"}</td>
          </tr>
        </tbody>
      </table>
      <table>
        <thead>
          <tr>
            {[
              "Month Days",
              "Weekends",
              "Paid Holidays",
              "Working Days",
              "Present",
              "Half Days",
              "PL",
              "CL",
              "UPL",
              "Payable",
            ].map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {[
              new Date(d.pay_month.split("-")[0], d.pay_month.split("-")[1], 0).getDate(),
              d.weekend_days,
              d.holiday_days,
              d.working_days,
              d.present_days,
              d.half_days,
              d.pl_days,
              d.cl_days,
              d.upl_days,
              d.payable_days,
            ].map((v, i) => (
              <td key={i}>{v || 0}</td>
            ))}
          </tr>
        </tbody>
      </table>
      <table>
        <thead>
          <tr>
            <th>Leave Type</th>
            <th>Opening Balance</th>
            <th>Leaves Availed</th>
            <th>Closing Balance</th>
          </tr>
        </thead>
        <tbody>
          {[
            ["CL", "leave_cl_opening", "cl_days"],
            ["PL", "leave_pl_opening", "pl_days"],
            ["COMP OFF", "comp_off_opening", "comp_off_availed"],
          ].map(([name, o, a]) => (
            <tr key={name}>
              <td>{name}</td>
              <td>{d[o] || 0}</td>
              <td>{d[a] || 0}</td>
              <td>{Math.max(0, Number(d[o] || 0) - Number(d[a] || 0))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table>
        <thead>
          <tr>
            <th>Earnings</th>
            <th>Amount (₹)</th>
            <th>Deductions</th>
            <th>Amount (₹)</th>
          </tr>
        </thead>
        <tbody>
          {Array.from(
            {
              length: Math.max(earns.length, cuts.length),
            },
            (_, i) => (
              <tr key={i}>
                <td>{earns[i] ? fieldMeta[earns[i]][0] : ""}</td>
                <td>{earns[i] ? money(d[earns[i]]) : ""}</td>
                <td>{cuts[i] ? fieldMeta[cuts[i]][0] : ""}</td>
                <td>{cuts[i] ? money(d[cuts[i]]) : ""}</td>
              </tr>
            )
          )}
          <tr className="total">
            <td>Gross Earnings</td>
            <td>{money(p.gross_earnings)}</td>
            <td>Total Deductions</td>
            <td>{money(p.total_deductions)}</td>
          </tr>
          <tr className="net">
            <td colSpan="3">NET PAY</td>
            <td>{money(p.net_pay)}</td>
          </tr>
        </tbody>
      </table>
      <table>
        <thead>
          <tr>
            <th colSpan="3">Employer Contribution / CTC</th>
            <th>Amount (₹)</th>
          </tr>
        </thead>
        <tbody>
          {contributionFields.map(([k, l]) => (
            <tr key={k}>
              <td colSpan="3">{l}</td>
              <td>{money(d[k])}</td>
            </tr>
          ))}
          <tr className="total">
            <td colSpan="3">TOTAL MONTHLY CTC</td>
            <td>{money(ctc)}</td>
          </tr>
        </tbody>
      </table>
      {d.notes && (
        <p className="payslip-notes">
          <strong>Notes:</strong> {d.notes}
        </p>
      )}
      <footer className="payslip-footer">
        This is a computer-generated payslip. No signature is required.
        <br />
        BeeData Technologies · Payslip #{d.payslip_number || p.payslip_number}
      </footer>
    </article>
  );
}
export default function PayslipManager({ month, onMonthChange, onMessage }) {
  const { can } = usePermissions();
  const [rows, setRows] = useState([]),
    [form, setForm] = useState(null),
    [preview, setPreview] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [sender, setSender] = useState(null);
  const navigate = useNavigate();
  const load = () => {
    setError("");
    return getPayslipRoster(month)
      .then((r) => setRows(Array.isArray(r?.data) ? r.data : []))
      .catch((e) => {
        const message = e?.response?.data?.message || e?.message || "Payslips could not be loaded.";
        setError(message);
        onMessage(message, true);
      });
  };
  useEffect(() => {
    load();
    // Refresh payroll when the selected month changes, as in the existing workflow.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month]);
  useEffect(() => {
    if (can("payslips", "share"))
      getMailSender()
        .then(setSender)
        .catch(() =>
          setSender({
            configured: false,
          })
        );
  }, [can]);
  const totals = useMemo(() => {
    if (!form) return {};
    const gross = earns.reduce((s, k) => s + Number(form[k] || 0), 0),
      ded = cuts.reduce((s, k) => s + Number(form[k] || 0), 0);
    return {
      gross_earnings: gross,
      total_deductions: ded,
      net_pay: gross - ded,
    };
  }, [form]);
  const setValue = (key, value) =>
    setForm((current) => {
      const next = {
        ...current,
        [key]: value,
      };
      if (key === "monthly_salary") {
        const salary = Number(value || 0);
        next.basic_salary = (salary * 0.5).toFixed(2);
        next.hra = (salary * 0.2).toFixed(2);
        next.special_allowance = (salary * 0.3).toFixed(2);
      }
      if (["monthly_salary", "upl_days", "working_days"].includes(key)) {
        const salary = Number(key === "monthly_salary" ? value : next.monthly_salary || 0),
          working = Number(key === "working_days" ? value : next.working_days || 0),
          upl = Number(key === "upl_days" ? value : next.upl_days || 0);
        next.unpaid_leave_deduction = working > 0 ? ((salary / working) * upl).toFixed(2) : "0.00";
        next.payable_days = Math.max(0, working - upl);
      }
      return next;
    });
  const open = async (row) => {
    setBusy(true);
    try {
      setForm((await getPayslipDraft(row.id, month)).data);
    } catch (e) {
      onMessage(e?.response?.data?.message || "Draft failed.", true);
    } finally {
      setBusy(false);
    }
  };
  const create = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const payload = {
        ...form,
        ...totals,
      };
      const result = form.payslip_record_id
        ? await updatePayslip(form.payslip_record_id, payload)
        : await generatePayslip(payload);
      setPreview(result.data);
      setForm(null);
      onMessage(result.message);
      load();
    } catch (e) {
      onMessage(
        e?.response?.data?.message ||
          (form.payslip_record_id ? "Update failed." : "Generation failed."),
        true
      );
    } finally {
      setBusy(false);
    }
  };
  const edit = () => {
    const snapshot = preview?.snapshot || {};
    setForm({
      ...snapshot,
      payslip_record_id: preview.id,
    });
    setPreview(null);
  };
  const email = async () => {
    if (!sender?.configured) {
      navigate("/dashboard/attendance/configurations");
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      const result = await sendPayslip(preview.id);
      setPreview(result.data);
      onMessage(result.message);
      load();
    } catch (e) {
      onMessage(e?.response?.data?.message || "Email failed.", true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="attendance-admin-section payslip-manager">
      <div className="attendance-section-title">
        <div>
          <h2>Employee Payslips</h2>
          <p>
            Generate, review, and email professional monthly payroll statements in Indian Rupees.
          </p>
        </div>
        <div className="payslip-heading-actions">
          <label className="payslip-month-picker">
            Payroll Month
            <input type="month" value={month} onChange={(e) => onMonthChange?.(e.target.value)} />
          </label>
          <mark className={sender?.configured ? "approved" : "pending"}>
            {sender?.configured ? "Sender: " + sender.data.smtp_username : "Sender not configured"}
          </mark>
          {can("payslips", "share") && (
            <button
              className="payslip-action"
              onClick={() => navigate("/dashboard/attendance/configurations")}
            >
              <FaCog /> Mail Configurations
            </button>
          )}
        </div>
      </div>
      {error && <p className="attendance-admin-message error">{error}</p>}
      <div className="attendance-admin-table">
        <table>
          <thead>
            <tr>
              <th>Employee</th>
              <th>Employee Personal Email</th>
              <th>Saved Salary</th>
              <th>Attendance</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>
                  <strong>{row.legal_name}</strong>
                  <small>
                    {row.employee_id} - {row.role}
                  </small>
                </td>
                <td>
                  {row.payroll_email || (
                    <em className="payroll-email-missing">Personal email required</em>
                  )}
                </td>
                <td>{money(row.monthly_salary)}</td>
                <td>
                  {row.present_days || 0} present - {row.half_days || 0} half
                </td>
                <td>
                  <mark
                    className={
                      row.payslip_status === "sent"
                        ? "approved"
                        : row.payslip_id
                          ? "pending"
                          : "rejected"
                    }
                  >
                    {row.payslip_status || "Not generated"}
                  </mark>
                </td>
                <td>
                  {row.payslip_id ? (
                    <button
                      className="payslip-action"
                      disabled={busy}
                      onClick={() => setPreview(row.payslip)}
                    >
                      <FaEye /> View
                    </button>
                  ) : can("payslips", "create") ? (
                    <button className="payslip-action" disabled={busy} onClick={() => open(row)}>
                      <FaFileInvoiceDollar /> Generate
                    </button>
                  ) : (
                    <span>-</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {form && (
        <div className="payslip-overlay">
          <section className="payslip-modal payslip-form-modal">
            <header>
              <div>
                <h2>{form.payslip_record_id ? "Edit Payslip" : "Generate Payslip"}</h2>
                <p>
                  {form.employee_name} - {month}
                </p>
              </div>
              <button onClick={() => setForm(null)} aria-label="Close">
                <FaTimes />
              </button>
            </header>
            <form onSubmit={create}>
              <section className="payroll-form-intro">
                <div>
                  <FaUser />
                  <span>
                    <small>Employee</small>
                    <strong>{form.employee_name}</strong>
                    <em>
                      {form.employee_id} - {form.designation}
                    </em>
                  </span>
                </div>
                <label>
                  Employee Personal Email
                  <input
                    required
                    type="email"
                    placeholder="employee.personal@email.com"
                    value={form.payroll_email || ""}
                    onChange={(e) => setValue("payroll_email", e.target.value)}
                  />
                </label>
              </section>
              {form.previous_pay_month && (
                <div className="payroll-history-note">
                  <FaMoneyCheckAlt />
                  <span>
                    <strong>Previous payroll settings loaded</strong>
                    <small>
                      Salary structure and recurring deductions were prefilled from{" "}
                      {form.previous_pay_month}. Attendance and leave values are freshly calculated
                      for {month}.
                    </small>
                  </span>
                </div>
              )}
              <div className="payroll-category-list">
                <div className="payroll-category identity">
                  <header>
                    <FaUser />
                    <div>
                      <h3>Employee, Statutory & Bank Details</h3>
                      <p>
                        Saved securely to this employee profile and automatically reused for future
                        payslips.
                      </p>
                    </div>
                  </header>
                  <div className="payslip-form-grid profile-grid">
                    {profileFields.map(([key, label, type]) => (
                      <label key={key}>
                        <span>{label}</span>
                        <input
                          required={[
                            "pan_number",
                            "bank_account_number",
                            "date_of_joining",
                          ].includes(key)}
                          type={type}
                          value={form[key] || ""}
                          onChange={(e) => setValue(key, e.target.value)}
                        />
                      </label>
                    ))}
                  </div>
                </div>
                <div className="payroll-category leaves">
                  <header>
                    <FaCalendarAlt />
                    <div>
                      <h3>Leave Balance Ledger</h3>
                      <p>Opening and availed balances used to calculate the closing balance.</p>
                    </div>
                  </header>
                  <div className="payslip-form-grid">
                    {leaveBalanceFields.map(([key, label]) => (
                      <label key={key}>
                        <span>{label}</span>
                        <div className="day-input">
                          <input
                            type="number"
                            min="0"
                            step=".5"
                            value={form[key] ?? 0}
                            onChange={(e) => setValue(key, e.target.value)}
                          />
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
                <div className="payroll-category deductions">
                  <header>
                    <FaReceipt />
                    <div>
                      <h3>Employer Contribution / CTC</h3>
                      <p>Employer-side PF, pension, ESI and other monthly CTC components.</p>
                    </div>
                  </header>
                  <div className="payslip-form-grid">
                    {contributionFields.map(([key, label]) => (
                      <label key={key}>
                        <span>{label}</span>
                        <div className="money-input">
                          <b>₹</b>
                          <input
                            type="number"
                            min="0"
                            step=".01"
                            value={form[key] ?? 0}
                            onChange={(e) => setValue(key, e.target.value)}
                          />
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
                {groups.map((group) => {
                  const Icon = group.icon;
                  return (
                    <section className={"payroll-category " + group.key} key={group.key}>
                      <header>
                        <Icon />
                        <div>
                          <h3>{group.title}</h3>
                          <p>{group.help}</p>
                        </div>
                      </header>
                      <div className="payslip-form-grid">
                        {fieldsFor(group.key).map(([key, [label]]) => (
                          <label key={key}>
                            <span>
                              {label}
                              {[
                                "monthly_salary",
                                "basic_salary",
                                "hra",
                                "special_allowance",
                              ].includes(key) && form.previous_pay_month ? (
                                <small>Previous value</small>
                              ) : null}
                            </span>
                            <div
                              className={
                                ["salary", "earnings", "deductions"].includes(group.key)
                                  ? "money-input"
                                  : "day-input"
                              }
                            >
                              {["salary", "earnings", "deductions"].includes(group.key) && (
                                <b>{"\u20B9"}</b>
                              )}
                              <input
                                required={key === "monthly_salary"}
                                type="number"
                                min="0"
                                step={["attendance", "leaves"].includes(group.key) ? ".5" : ".01"}
                                value={form[key] ?? 0}
                                onChange={(e) => setValue(key, e.target.value)}
                              />
                            </div>
                          </label>
                        ))}
                      </div>
                    </section>
                  );
                })}
              </div>
              <section className="payroll-notes">
                <label>
                  Payroll Notes{" "}
                  <small>Optional internal explanation shown on the employee payslip.</small>
                  <textarea
                    value={form.notes || ""}
                    onChange={(e) => setValue("notes", e.target.value)}
                    placeholder="Example: Performance incentive included for this month."
                  />
                </label>
              </section>
              <div className="payslip-live-totals">
                <span>
                  <small>Gross Earnings</small>
                  <b>{money(totals.gross_earnings)}</b>
                </span>
                <span>
                  <small>Total Deductions</small>
                  <b>{money(totals.total_deductions)}</b>
                </span>
                <span className="net">
                  <small>Net Pay</small>
                  <b>{money(totals.net_pay)}</b>
                </span>
              </div>
              <footer>
                <button type="button" onClick={() => setForm(null)}>
                  Cancel
                </button>
                <button disabled={busy}>
                  {busy
                    ? "Saving..."
                    : form.payslip_record_id
                      ? "Save Changes"
                      : "Generate Payslip"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {preview && (
        <div className="payslip-overlay">
          <section className="payslip-preview">
            <div className="payslip-preview-actions">
              <button onClick={() => setPreview(null)}>
                <FaTimes /> Close
              </button>
              {can("payslips", "print") && (
                <button onClick={() => window.print()}>
                  <FaFileInvoiceDollar /> Print / PDF
                </button>
              )}
              {can("payslips", "edit") && (
                <button onClick={edit}>
                  <FaEdit /> Edit Payslip
                </button>
              )}
              {preview.status !== "sent" && can("payslips", "share") && (
                <button onClick={email} disabled={busy}>
                  <FaEnvelope /> Send to Employee
                </button>
              )}
            </div>
            <PayslipDocument p={preview} />
          </section>
        </div>
      )}
    </section>
  );
}
