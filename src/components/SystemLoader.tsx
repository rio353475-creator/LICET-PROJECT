type SystemLoaderProps = {
  label?: string;
  sublabel?: string;
  fading?: boolean;
};

export function SystemLoader({
  label = "LICET X LEARN",
  sublabel = "Initializing study workspace...",
  fading = false,
}: SystemLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={sublabel}
      className={`sys-loader ${fading ? "sys-loader-fade" : ""}`}
    >
      <div className="sys-loader-card">
        <div className="sys-loader-rings" aria-hidden="true">
          <span className="sys-ring sys-ring-outer" />
          <span className="sys-ring sys-ring-mid" />
          <span className="sys-ring sys-ring-inner" />
          <span className="sys-core" />
        </div>

        <p className="sys-loader-title">{label}</p>
        <p className="sys-loader-sub">{sublabel}</p>

        <div className="sys-loader-bar" aria-hidden="true">
          <span className="sys-loader-fill" />
        </div>
      </div>
    </div>
  );
}

export function SkeletonRows({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="app-surface rounded-xl p-4 space-y-2.5">
          <div className="skeleton-bar h-3.5 w-1/3 rounded" />
          <div className="skeleton-bar h-3 w-4/5 rounded" />
          <div className="skeleton-bar h-2.5 w-1/2 rounded" />
        </div>
      ))}
    </div>
  );
}
