interface Props { label: string; value: number | string; trend?: string; }

export function StatsCard({ label, value, trend }: Props) {
  return (
    <div className="rounded-xl border border-line bg-surface-1 p-4">
      <p className="text-xs text-fg-secondary">{label}</p>
      <p className="mt-1 text-2xl font-bold text-fg">{value}</p>
      {trend && <p className="mt-1 text-xs text-green-400">{trend} vs last month</p>}
    </div>
  );
}
