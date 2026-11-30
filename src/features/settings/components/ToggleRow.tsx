import { useId } from 'react';

export interface ToggleRowProps { label: string; desc?: string; checked: boolean; onChange: (v: boolean) => void; }

export function ToggleRow({ label, desc, checked, onChange }: ToggleRowProps) {
  const labelId = useId();
  const descId  = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-3 border-b border-surface-3 last:border-0">
      <div>
        <p id={labelId} className="text-sm font-medium text-white">{label}</p>
        {desc && <p id={descId} className="text-xs text-gray-500">{desc}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        aria-describedby={desc ? descId : undefined}
        onClick={() => onChange(!checked)}
        className={`h-5 w-9 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 focus-visible:ring-offset-2 ${checked ? 'bg-potato-600' : 'bg-surface-3'}`}
      >
        <span className={`block h-4 w-4 translate-x-0.5 rounded-full shadow transition-transform ${checked ? "translate-x-4 bg-on-primary" : "bg-[#ffffff]"}`} />
      </button>
    </div>
  );
}
