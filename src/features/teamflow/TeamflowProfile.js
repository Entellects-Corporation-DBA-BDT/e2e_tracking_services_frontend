import { useEffect, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import {
  FaCamera,
  FaPen,
  FaSave,
  FaHome,
  FaEye,
  FaTrashAlt,
  FaEnvelope,
  FaPhoneAlt,
  FaMapMarkerAlt,
  FaUser,
  FaUsers,
  FaGraduationCap,
  FaBriefcase,
  FaAward,
  FaAddressBook,
  FaFileAlt,
  FaCheckCircle,
  FaCalendarAlt,
  FaClock,
} from "react-icons/fa";
import { usePermissions } from "../../auth/PermissionContext";
import { useTheme } from "../../auth/ThemeContext";
import EmployeeCollectionFields from "../../components/EmployeeCollectionFields";
import { normalizeCollection } from "../../utils/employeeCollection";
import { teamflowApi, teamflowMessage, saveTeamflowBlob } from "./api";
import "./teamflow.css";
import "./candidate-profile-attendance.css";
import "./workplace.css";
import "../../styles/employeeProfile.css";
import "../../styles/profileReferenceLayout.css";
import "../../styles/Dashboard/recordView.css";
import "./candidate-reference.css";
import EmployeeIdCard from "../../components/EmployeeIdCard";
import CandidatePhotoEditor from "./CandidatePhotoEditor";
import {
  CandidateWorkSwitch,
  CandidateAttendancePanel,
  useCandidateAttendance,
} from "./CandidateAttendance";
import WeeklyTimesheets from "./WeeklyTimesheets";
import TeamflowModal from "./TeamflowModal";
const profileTabs = [
  ["overview", "Overview"],
  ["personal", "Personal"],
  ["family", "Family"],
  ["education", "Education"],
  ["experience", "Experience"],
  ["certifications", "Certifications"],
  ["references", "References"],
  ["documents", "Documents"],
  ["declaration", "Declaration"],
  ["attendance", "Attendance"],
  ["timesheets", "Timesheets"],
];
const tabIcons = {
  overview: FaHome,
  personal: FaUser,
  family: FaUsers,
  education: FaGraduationCap,
  experience: FaBriefcase,
  certifications: FaAward,
  references: FaAddressBook,
  documents: FaFileAlt,
  declaration: FaCheckCircle,
  attendance: FaCalendarAlt,
  timesheets: FaClock,
};
export default function TeamflowProfile() {
  const { candidateId } = useParams(),
    location = useLocation(),
    { refresh, can } = usePermissions(),
    theme = useTheme();
  const [data, setData] = useState(null),
    [form, setForm] = useState(null),
    [tab, setTab] = useState("overview"),
    [editing, setEditing] = useState(false),
    [files, setFiles] = useState({}),
    [photo, setPhoto] = useState(null),
    [portrait, setPortrait] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [caps, setCaps] = useState({}),
    [version, setVersion] = useState(0);
  const [removePhoto, setRemovePhoto] = useState(false),
    [photoEditor, setPhotoEditor] = useState(false),
    [idCardOpen, setIdCardOpen] = useState(false);
  useEffect(() => {
    document.body.classList.add("e2e-profile-reference");
    return () => document.body.classList.remove("e2e-profile-reference");
  }, []);
  const attendanceAllowed = can("teamflow_attendance", "view"),
    timesheetsAllowed = can("teamflow_timesheets", "view");
  const attendance = useCandidateAttendance(data?.id, attendanceAllowed);
  const tabs = profileTabs.filter(([key]) =>
    key === "attendance" ? attendanceAllowed : key === "timesheets" ? timesheetsAllowed : true
  );
  useEffect(() => {
    if (new URLSearchParams(location.search).get("tab") === "attendance" && attendanceAllowed)
      setTab("attendance");
  }, [location.search, attendanceAllowed]);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setError("");
    teamflowApi
      .profile(candidateId, controller.signal)
      .then((result) => {
        if (active) {
          const value = { ...result.data, collection: normalizeCollection(result.data.collection) };
          setData(value);
          setForm(value);
          setCaps({ edit: result.can_edit, manage: result.can_manage });
        }
      })
      .catch((e) => {
        if (active && e.code !== "ERR_CANCELED") setError(teamflowMessage(e));
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [candidateId, version]);
  useEffect(() => {
    let active = true,
      url = "";
    const load = async () => {
      if (photo) {
        url = URL.createObjectURL(photo);
        setPortrait(url);
        return;
      }
      if (!data?.photo?.id) {
        setPortrait("");
        return;
      }
      try {
        const blob = await teamflowApi.file(data.photo.id, true);
        if (active) {
          url = URL.createObjectURL(blob);
          setPortrait(url);
        }
      } catch {
        if (active) setPortrait("");
      }
    };
    load();
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [data?.photo?.id, photo]);
  const cancel = () => {
    setForm(data);
    setFiles({});
    setPhoto(null);
    setEditing(false);
    setError("");
  };
  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await teamflowApi.saveProfile(candidateId, form, photo, files);
      setFiles({});
      setPhoto(null);
      setEditing(false);
      setVersion((value) => value + 1);
      setMessage("Candidate profile updated.");
      await refresh({ silent: true });
    } catch (e) {
      setError(teamflowMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const chooseTab = (next) => {
    if (editing) {
      setError("Save or cancel your current changes before opening another section.");
      return;
    }
    setTab(next);
    setError("");
  };
  const changePhoto = async (file, remove = false) => {
    if (
      file &&
      (!["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        file.size > 5 * 1024 * 1024)
    ) {
      setError("Use a JPG, PNG or WebP photo up to 5 MB.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await teamflowApi.saveProfile(candidateId, { ...data, remove_photo: remove }, file, {});
      setRemovePhoto(false);
      setPhotoEditor(false);
      setVersion((n) => n + 1);
      setMessage(remove ? "Profile photo removed." : "Profile photo updated.");
      await refresh({ silent: true });
    } catch (e) {
      setError(teamflowMessage(e));
    } finally {
      setBusy(false);
    }
  };
  if (!data || !form)
    return (
      <main className="teamflow-page">
        <h1>Candidate Profile</h1>
        <p role={error ? "alert" : "status"}>{error || "Loading your candidate profile…"}</p>
      </main>
    );
  const collection = form.collection;
  const checks = [
    Boolean(data.firstname),
    Boolean(data.contact_info),
    Boolean(data.current_address),
    Boolean(data.profile?.personal_email),
    Boolean(data.collection.education.length),
    Boolean(data.collection.documents.length),
    Boolean(data.collection.father_name || data.collection.mother_name),
    Boolean(data.collection.declaration?.accepted),
  ];
  const progress = Math.round((checks.filter(Boolean).length / checks.length) * 100);
  const personal = [
    ["firstname", "First name", "text"],
    ["lastname", "Last name", "text"],
    ["contact_info", "Phone number", "tel"],
    ["birthdate", "Date of birth", "date"],
    ["current_address", "Current address", "textarea"],
    ["permanent_address", "Permanent address (optional)", "textarea"],
  ];
  const professional = [
    ["personal_email", "Personal email", "email"],
    ["linkedin_profile", "LinkedIn profile", "url"],
    ["professional_title", "Professional title", "text"],
    ["skills", "Skills", "text"],
    ["about", "About me", "textarea"],
  ];
  const name = [data.firstname, data.lastname].filter(Boolean).join(" ") || data.username;
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  const identity = {
    id: data.id,
    employee_id: data.candidate_code,
    legal_name: name,
    role: data.profile?.professional_title || "Candidate",
    profile_photo_url: portrait,
    collection: { ...data.collection, current_address: data.current_address },
  };
  return (
    <main
      className={
        "teamflow-page tf-profile tf-candidate-reference reference-profile-page" +
        (theme?.darkMode ? " tf-dark" : "")
      }
    >
      {idCardOpen && (
        <EmployeeIdCard
          employee={identity}
          kind="Candidate"
          verificationPath={`/dashboard/teamflow/candidates/${data.id}/profile`}
          onClose={() => setIdCardOpen(false)}
        />
      )}
      {photoEditor && (
        <CandidatePhotoEditor
          busy={busy}
          saveError={error}
          onClose={() => setPhotoEditor(false)}
          onSave={changePhoto}
        />
      )}
      <header className="tf-profile-hero reference-profile-hero">
        <div className="reference-person">
          <div className="profile-photo-control">
            <div className="e2e_record_avatar tf-reference-avatar">
              {portrait ? (
                <img src={portrait} alt={`${name} profile`} onError={() => setPortrait("")} />
              ) : (
                <span aria-label={`${name} initials`}>{initials}</span>
              )}
            </div>
            {caps.edit && (
              <div className="profile-photo-actions">
                <button
                  type="button"
                  className="profile-photo-change"
                  disabled={busy || editing}
                  onClick={() => setPhotoEditor(true)}
                  aria-label={portrait ? "Update profile photo" : "Add profile photo"}
                >
                  <FaCamera />
                  <span>
                    {portrait ? "Update" : "Add"}
                    <span className="tf-photo-word"> Photo</span>
                  </span>
                </button>
                {portrait && (
                  <button
                    type="button"
                    className="profile-photo-remove"
                    disabled={busy || editing}
                    aria-label="Remove profile photo"
                    title="Remove photo"
                    onClick={() => setRemovePhoto(true)}
                  >
                    <FaTrashAlt />
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="reference-person-copy">
            <div className="reference-name-line">
              <h1>{name}</h1>
              <strong className="reference-status">{data.account_status || "Active"}</strong>
            </div>
            <div className="reference-role-identity">
              <h2>{data.profile?.professional_title || "Candidate"}</h2>
              <span className="reference-employee-id">{data.candidate_code}</span>
              <button
                type="button"
                className="employee-id-eye"
                aria-label="View candidate ID card"
                title="View ID card"
                onClick={() => setIdCardOpen(true)}
              >
                <FaEye />
              </button>
            </div>
            <div className="reference-contact-line">
              <span>
                <FaEnvelope />
                {data.profile?.personal_email || data.username}
              </span>
              <span>
                <FaPhoneAlt />
                {data.contact_info || "Phone not provided"}
              </span>
              <span>
                <FaMapMarkerAlt />
                {data.current_address || "Location not provided"}
              </span>
              <span>
                <FaCalendarAlt />
                Joined {data.profile?.joining_date || "Not recorded"}
              </span>
            </div>
          </div>
        </div>
        {attendanceAllowed && (
          <div className="tf-profile-workday">
            <CandidateWorkSwitch
              attendance={attendance}
              onViewAttendance={() => chooseTab("attendance")}
            />
          </div>
        )}
      </header>
      <div className="tf-profile-completion-bar">
        <span>
          <FaCheckCircle /> Profile completion <b>{progress}%</b>
        </span>
        <progress max="100" value={progress} aria-label="Profile completion" />
        <small>
          {progress === 100
            ? "Your profile is up to date"
            : `${checks.length - checks.filter(Boolean).length} sections to complete`}
        </small>
      </div>
      {message && (
        <p className="tf-success" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="tf-error" role="alert">
          {error}
        </p>
      )}
      <nav
        className="tf-profile-tabs reference-profile-tabs"
        aria-label="Candidate profile sections"
      >
        {tabs.map(([key, label]) => {
          const Icon = tabIcons[key];
          return (
            <button
              type="button"
              key={key}
              className={tab === key ? "active" : ""}
              aria-current={tab === key ? "page" : undefined}
              onClick={() => chooseTab(key)}
            >
              <Icon aria-hidden="true" />
              {label}
              {key === "education" && !data.collection.education.length && (
                <i aria-label="Information missing" />
              )}
              {key === "documents" && !data.collection.documents.length && (
                <i aria-label="Information missing" />
              )}
            </button>
          );
        })}
      </nav>
      {tab === "overview" ? (
        <div className="tf-candidate-overview">
          <div className="reference-metrics">
            {[
              ["Profile Completion", `${progress}%`, "Required information", FaCheckCircle, "blue"],
              [
                "Total Hours",
                attendance.data ? `${attendance.data.summary?.total_hours || 0}h` : "—",
                "This month",
                FaClock,
                "violet",
              ],
              [
                "Documents",
                data.collection.documents.length,
                "Uploaded documents",
                FaFileAlt,
                "green",
              ],
              [
                "Attendance",
                attendance.data?.summary?.days_worked ?? "—",
                "Days worked this month",
                FaCalendarAlt,
                "rose",
              ],
            ].map(([label, value, note, Icon, color]) => (
              <article className={"reference-metric " + color} key={label}>
                <span>
                  <Icon />
                </span>
                <div>
                  <p>{label}</p>
                  <strong>{value}</strong>
                  <small>{note}</small>
                </div>
              </article>
            ))}
          </div>
          <section className="tf-list-card tf-profile-section">
            <header>
              <div>
                <h2>Profile overview</h2>
                <p>Your personal information, qualifications and workplace identity.</p>
              </div>
              <button type="button" className="tf-secondary" onClick={() => chooseTab("personal")}>
                View personal details
              </button>
            </header>
            <p className="tf-long-copy">
              {data.profile?.about ||
                "Add a short introduction in your personal details so your team can get to know you."}
            </p>
            <div className="tf-overview-links">
              {[
                ["education", "Education", data.collection.education.length],
                ["experience", "Experience", data.collection.employment.length],
                ["certifications", "Certifications", data.collection.certifications.length],
                ["documents", "Documents", data.collection.documents.length],
              ].map(([key, label, count]) => (
                <button type="button" key={key} onClick={() => chooseTab(key)}>
                  <span>{label}</span>
                  <strong>{count}</strong>
                </button>
              ))}
            </div>
          </section>
        </div>
      ) : tab === "attendance" ? (
        <CandidateAttendancePanel attendance={attendance} />
      ) : tab === "timesheets" ? (
        <WeeklyTimesheets candidateId={data.id} />
      ) : (
        <section className="tf-list-card tf-profile-section">
          <header>
            <div>
              <h2>{tabs.find(([key]) => key === tab)[1]}</h2>
              <p>
                {tab === "personal"
                  ? "Your login username and Candidate ID remain unchanged."
                  : "Keep your information and supporting documents up to date."}
              </p>
            </div>
            {caps.edit && !editing && (
              <button type="button" onClick={() => setEditing(true)}>
                <FaPen />
                {tab === "documents" ? "Add documents" : "Edit / Add details"}
              </button>
            )}
          </header>
          <form onSubmit={save}>
            {tab === "personal" && !editing ? (
              <dl className="tf-personal-view">
                {[...personal, ...professional].map(([key, label]) => (
                  <div key={key}>
                    <dt>{label}</dt>
                    <dd>
                      {data[key] || data.profile?.[key] || (
                        <span className="tf-missing-detail">Not provided</span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : tab === "personal" ? (
              <>
                <div className="tf-form-grid">
                  {personal.map(([key, label, type]) => (
                    <label key={key}>
                      {label}
                      {type === "textarea" ? (
                        <textarea
                          rows="3"
                          disabled={!editing}
                          value={form[key] || ""}
                          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                        />
                      ) : (
                        <input
                          disabled={!editing}
                          type={type}
                          maxLength={100}
                          value={form[key] || ""}
                          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                        />
                      )}
                    </label>
                  ))}
                  {professional.map(([key, label, type]) => (
                    <label key={key}>
                      {label}
                      {type === "textarea" ? (
                        <textarea
                          rows="3"
                          disabled={!editing}
                          value={form.profile[key] || ""}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              profile: { ...form.profile, [key]: e.target.value },
                            })
                          }
                        />
                      ) : (
                        <input
                          disabled={!editing}
                          type={type}
                          maxLength={500}
                          value={form.profile[key] || ""}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              profile: { ...form.profile, [key]: e.target.value },
                            })
                          }
                        />
                      )}
                    </label>
                  ))}
                </div>
              </>
            ) : (
              <EmployeeCollectionFields
                value={collection}
                onChange={(value) => setForm({ ...form, collection: value })}
                files={files}
                onFilesChange={setFiles}
                readOnly={!editing}
                admin={caps.manage}
                visibleSection={tab}
                onDownloadDocument={async (doc) =>
                  saveTeamflowBlob(await teamflowApi.document(data.id, doc.id), doc.name)
                }
              />
            )}
            {editing && (
              <footer className="tf-modal-footer">
                <button type="button" className="tf-secondary" disabled={busy} onClick={cancel}>
                  Cancel
                </button>
                <button disabled={busy}>
                  <FaSave />
                  {busy ? "Saving…" : "Save profile"}
                </button>
              </footer>
            )}
          </form>
        </section>
      )}
      {removePhoto && (
        <TeamflowModal
          title="Remove profile photo?"
          busy={busy}
          onClose={() => setRemovePhoto(false)}
        >
          <p>Your profile will display your initial until you add another photo.</p>
          <footer className="tf-modal-footer">
            <button
              type="button"
              className="tf-secondary"
              disabled={busy}
              onClick={() => setRemovePhoto(false)}
            >
              Cancel
            </button>
            <button type="button" disabled={busy} onClick={() => changePhoto(null, true)}>
              Remove photo
            </button>
          </footer>
        </TeamflowModal>
      )}
    </main>
  );
}
