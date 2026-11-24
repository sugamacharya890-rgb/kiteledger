/**
 * The dashboard's outline while it loads: the same four KPI cards, filter bar
 * and outlet rows at their real sizes, so nothing moves when the figures arrive.
 */
export function DashboardSkeleton() {
  return (
    <div className="dash" aria-busy="true" aria-label="Loading dashboard">
      <header className="dash-head">
        <span className="shimmer" style={{ width: 280, height: 32 }} />
        <span className="shimmer" style={{ width: 220, height: 14, marginTop: 10 }} />
      </header>
      <div className="kpi-grid">
        {[0, 1, 2, 3].map((i) => (
          <section key={i} className="kpi">
            <div className="kpi-head"><span className="shimmer" style={{ width: 110, height: 12 }} /></div>
            <span className="shimmer" style={{ width: '72%', height: 30 }} />
            <div className="kpi-foot"><span className="shimmer" style={{ width: '45%', height: 10 }} /><span className="shimmer" style={{ width: 96, height: 28 }} /></div>
          </section>
        ))}
      </div>
      <div className="filter-strip"><span className="shimmer" style={{ width: 300, height: 34, borderRadius: 9 }} /></div>
      <div className="workbench">
        <section className="panel outlets">
          <header className="panel-head"><span className="shimmer" style={{ width: 90, height: 16 }} /></header>
          {[0, 1, 2].map((i) => (
            <div key={i} className="outlet-row skel-row-shape">
              <span className="shimmer" style={{ height: 24 }} />
              <span><span className="shimmer" style={{ width: '60%', height: 13 }} /><span className="shimmer" style={{ width: '35%', height: 10, marginTop: 8 }} /></span>
              <span className="shimmer" style={{ width: 90, height: 14 }} />
            </div>
          ))}
        </section>
        <section className="panel inspector inspector-skel"><span className="shimmer dark" style={{ width: '55%', height: 18 }} /><span className="shimmer dark" style={{ width: '40%', height: 34, marginTop: 28 }} /></section>
      </div>
    </div>
  )
}
