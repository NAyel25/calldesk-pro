export default function Loading() {
  return (
    <div className="container-page pt-28" aria-busy="true" aria-label="Chargement de l'annonce">
      <div className="skeleton h-4 w-40 rounded" />
      <div className="skeleton mt-10 h-14 w-2/3 rounded" />
      <div className="skeleton mt-4 h-5 w-1/3 rounded" />
      <div className="mt-10 grid gap-2 md:grid-cols-4 md:grid-rows-2">
        <div className="skeleton aspect-[4/3] rounded-[var(--radius-card)] md:col-span-2 md:row-span-2 md:aspect-auto md:min-h-[520px]" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton hidden aspect-[4/3] rounded md:block" />
        ))}
      </div>
    </div>
  );
}
