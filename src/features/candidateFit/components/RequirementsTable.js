import { useMemo, useState } from 'react';
const statusMeta = {
  met: {
    label: 'Met',
    dot: '✅',
    chip: 'bg-emerald-50 text-emerald-700 border-emerald-200'
  },
  partial: {
    label: 'Partial',
    dot: '🟡',
    chip: 'bg-amber-50 text-amber-700 border-amber-200'
  },
  not_met: {
    label: 'Not met',
    dot: '❌',
    chip: 'bg-rose-50 text-rose-700 border-rose-200'
  }
};
export function RequirementsTable({
  items
}) {
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const filtered = useMemo(() => items.filter(i => (statusFilter === 'all' || i.status === statusFilter) && (priorityFilter === 'all' || i.priority === priorityFilter)), [items, statusFilter, priorityFilter]);
  const selectClass = 'rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition';
  return <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        <label className="flex items-center gap-2 text-sm text-slate-600">
          Status
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className={selectClass} aria-label="Filter requirements by status">
            <option value="all">All</option>
            <option value="met">Met</option>
            <option value="partial">Partial</option>
            <option value="not_met">Not met</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          Priority
          <select value={priorityFilter} onChange={e => setPriorityFilter(e.target.value)} className={selectClass} aria-label="Filter requirements by priority">
            <option value="all">All</option>
            <option value="must-have">Must-have</option>
            <option value="nice-to-have">Nice-to-have</option>
          </select>
        </label>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th scope="col" className="px-4 py-3 text-left font-semibold text-slate-700">Requirement</th>
              <th scope="col" className="px-4 py-3 text-left font-semibold text-slate-700">Priority</th>
              <th scope="col" className="px-4 py-3 text-left font-semibold text-slate-700">Status</th>
              <th scope="col" className="px-4 py-3 text-left font-semibold text-slate-700">Evidence</th>
              <th scope="col" className="px-4 py-3 text-left font-semibold text-slate-700">Source</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {filtered.map((item, i) => {
            const s = statusMeta[item.status];
            return <tr key={i} className="hover:bg-slate-50 transition-colors">
                  <td className="px-4 py-3 text-slate-900 max-w-xs">{item.requirement}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${item.priority === 'must-have' ? 'border-slate-300 bg-slate-100 text-slate-700' : 'border-slate-200 bg-white text-slate-500'}`}>
                      {item.priority}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${s.chip}`}>
                      <span aria-hidden="true">{s.dot}</span>
                      {s.label}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600 text-xs max-w-sm">{item.evidence || '—'}</td>
                  <td className="px-4 py-3 text-xs text-slate-500 capitalize">{item.source}</td>
                </tr>;
          })}
            {filtered.length === 0 && <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-sm text-slate-400">
                  No requirements match the selected filters.
                </td>
              </tr>}
          </tbody>
        </table>
      </div>
    </div>;
}
