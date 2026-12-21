import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
export function DisclosureCard({
  title,
  summary,
  children,
  defaultOpen,
  badge,
  actions,
  id,
}: {
  title: string;
  summary?: string;
  children: ReactNode;
  defaultOpen?: boolean;
  badge?: string;
  actions?: ReactNode;
  id?: string;
}) {
  return (
    <details id={id} open={defaultOpen} className="ops-fold scroll-mt-24">
      <summary>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">{title}</h3>
          {summary && <p className="ops-small truncate">{summary}</p>}
        </div>
        {badge && <span className="text-sm text-dusk-aqua">{badge}</span>}
        <ChevronDown aria-hidden="true" size={20} />
      </summary>
      <div>
        {actions && <div className="mb-3 flex flex-wrap gap-2">{actions}</div>}
        {children}
      </div>
    </details>
  );
}
