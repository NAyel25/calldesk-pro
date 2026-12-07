export default function Loading() {
  return (
    <div className="flex min-h-[70svh] items-center justify-center" role="status" aria-label="Chargement">
      <div className="relative h-px w-40 overflow-hidden bg-line">
        <div className="absolute inset-y-0 left-0 w-1/3 animate-[loader_1.1s_cubic-bezier(.65,0,.35,1)_infinite] bg-ink" />
      </div>
    </div>
  );
}
