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
    <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1">
      <h3 className="text-base-content flex min-w-0 items-center gap-2 text-base font-semibold">
        <Icon size={16} className={color || "text-primary"} aria-hidden="true" />
        <span className="min-w-0 break-words">{label}</span>
      </h3>
      <span
        className="bg-base-content/10 hidden h-px min-w-4 flex-1 sm:block"
        aria-hidden="true"
      />
      {trailing ?? null}
    </div>
  );
}
