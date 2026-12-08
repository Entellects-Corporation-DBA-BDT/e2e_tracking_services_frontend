import { useEffect, useState } from 'react';
export function MatchGauge({
  score,
  label
}) {
  const [animated, setAnimated] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setAnimated(score), 100);
    return () => clearTimeout(timer);
  }, [score]);
  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - animated / 100 * circumference;
  const color = score >= 80 ? '#059669' : score >= 65 ? '#2563eb' : score >= 50 ? '#d97706' : '#dc2626';
  return <div className="flex flex-col items-center gap-3">
      <div className="relative w-40 h-40 sm:w-44 sm:h-44" role="img" aria-label={`Overall match score ${score} percent. Recommendation: ${label}.`}>
        <svg className="w-full h-full -rotate-90" viewBox="0 0 160 160">
          <circle cx="80" cy="80" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="12" />
          <circle cx="80" cy="80" r={radius} fill="none" stroke={color} strokeWidth="12" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={offset} style={{
          transition: 'stroke-dashoffset 1.2s ease-out, stroke 0.3s'
        }} />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-4xl font-bold text-slate-900" style={{
          color
        }}>
            {score}%
          </span>
          <span className="text-xs font-medium text-slate-500 uppercase tracking-wide mt-1">match</span>
        </div>
      </div>
      <span className="inline-flex items-center rounded-full px-4 py-1.5 text-sm font-semibold text-white shadow-sm" style={{
      backgroundColor: color
    }}>
        {label}
      </span>
    </div>;
}
