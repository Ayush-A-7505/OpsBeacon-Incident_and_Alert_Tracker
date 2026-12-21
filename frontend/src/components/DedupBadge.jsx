import { Layers } from "lucide-react";

export function DedupBadge({ count }) {
  if (!count || count <= 1) return null;
  return (
    <span
      className="badge badge-dedup"
      title={`${count} total alerts grouped into this incident`}
    >
      <Layers size={11} />
      ×{count}
    </span>
  );
}
