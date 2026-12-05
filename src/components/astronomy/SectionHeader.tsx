import type { ComponentType, ReactNode } from "react";

export default function SectionHeader({
  icon: Icon,
  label,
  color,
  trailing,
}: {
  icon: ComponentType<{ size?: number; className?: string }>;
  label: string;
  color?: string;
  trailing?: ReactNode;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-base-content flex items-center gap-2 text-base font-semibold">
        <Icon size={16} className={color || "text-primary"} />
        {label}
      </h3>
      {trailing ?? null}
    </div>
  );
}
