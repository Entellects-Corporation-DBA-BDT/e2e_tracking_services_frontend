import { useEffect, useState } from "react";
import { FaComments, FaSearch, FaTimes } from "react-icons/fa";
import { getBenchSalesData } from "../../api/applicationApi";
import { getCandidateData } from "../../api/candidateApi";
import { createConversation } from "../../api/chatApi";
export default function NewDiscussionModal({ open, onClose, onCreated }) {
  const [kind, setKind] = useState("submission"),
    [q, setQ] = useState(""),
    [rows, setRows] = useState([]),
    [loading, setLoading] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    if (!open) {
      setQ("");
      setRows([]);
      return undefined;
    }
    const term = q.trim();
    const timer = setTimeout(
      async () => {
        setLoading(true);
        setError("");
        try {
          const response =
            kind === "submission"
              ? await getBenchSalesData(1, 20, term)
              : await getCandidateData(1, 20, term);
          setRows(response?.data || []);
        } catch (e) {
          setError(e?.response?.data?.message || "Records could not be loaded.");
        } finally {
          setLoading(false);
        }
      },
      term ? 250 : 0
    );
    return () => clearTimeout(timer);
  }, [open, kind, q]);
  if (!open) return null;
  const choose = async (row) => {
    setLoading(true);
    try {
      const id = row.id,
        title =
          kind === "submission"
            ? `${row.candidate_name || "Candidate"} → ${row.role || row.client || `Submission #${id}`}`
            : row.name || `Candidate #${id}`,
        url =
          kind === "submission" ? `/dashboard/bench-sales/${id}` : `/dashboard/candidates/${id}`;
      const result = await createConversation({
        type: "contextual",
        name: `${kind === "submission" ? "Submission" : "Candidate"} Discussion`,
        member_ids: [],
        context: { type: kind, id: String(id), title, url },
      });
      onCreated(result.id);
    } catch (e) {
      setError(e?.response?.data?.message || "Discussion could not be opened.");
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="chat-modal discussion-modal" onMouseDown={onClose}>
      <section role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
        <header>
          <div>
            <small>BUSINESS DISCUSSION</small>
            <h2>
              <FaComments /> New discussion
            </h2>
          </div>
          <button onClick={onClose}>
            <FaTimes />
          </button>
        </header>
        <div className="discussion-tabs">
          <button
            className={kind === "submission" ? "active" : ""}
            onClick={() => {
              setKind("submission");
              setRows([]);
            }}
          >
            Submission
          </button>
          <button
            className={kind === "candidate" ? "active" : ""}
            onClick={() => {
              setKind("candidate");
              setRows([]);
            }}
          >
            Candidate
          </button>
        </div>
        <label className="discussion-search">
          <FaSearch />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={`Search ${kind}s by name${kind === "submission" ? ", role or client" : ""}`}
          />
        </label>
        {error && <p className="chat-error">{error}</p>}
        <div className="discussion-results">
          {loading && !rows.length ? (
            <p className="chat-empty">Loading records...</p>
          ) : rows.length ? (
            rows.map((row) => (
              <button key={row.id} onClick={() => choose(row)}>
                <span className="chat-avatar">
                  {String(kind === "submission" ? row.candidate_name || "S" : row.name || "C")[0]}
                </span>
                <span>
                  <strong>
                    {kind === "submission"
                      ? row.candidate_name || `Submission #${row.id}`
                      : row.name || `Candidate #${row.id}`}
                  </strong>
                  <small>
                    {kind === "submission"
                      ? [row.role, row.client, row.vendor].filter(Boolean).join(" · ")
                      : [row.email, row.skills].filter(Boolean).join(" · ")}
                  </small>
                </span>
                <FaComments />
              </button>
            ))
          ) : (
            <p className="chat-empty">No matching {kind}s.</p>
          )}
        </div>
      </section>
    </div>
  );
}
