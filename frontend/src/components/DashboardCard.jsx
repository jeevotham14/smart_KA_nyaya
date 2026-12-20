const toneClasses = {
  navy: 'bg-paper-alt text-ink border-line',
  red: 'bg-[#FAF3F2] text-alertRed border-[#E5CECB]',
  gold: 'bg-paper-alt text-stoneAccent border-line',
  green: 'bg-[#F1F6F3] text-aidGreen border-[#CEE0D5]',
};

export default function DashboardCard({ label, value, icon: Icon, tone = 'navy' }) {
  return (
    <article className="rounded-xl border border-line bg-white p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-ink-subtle">{label}</p>
          <p className="mt-2 font-serif text-3xl font-medium text-ink">{value}</p>
        </div>
        <span className={`rounded-lg border p-2.5 ${toneClasses[tone] || toneClasses.navy}`}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
      </div>
    </article>
  );
}
