import type { ReactNode } from "react";

/** The top panel of every section: deliverable label, one headline to read aloud, and an optional lead line. */
export default function SectionHead({ step, title, children }: { step: string; title: string; children?: ReactNode }) {
  return (
    <div className="panel max-w-3xl space-y-3">
      <p className="eyebrow">{step}</p>
      <h2>{title}</h2>
      {children && <div className="lead">{children}</div>}
    </div>
  );
}
