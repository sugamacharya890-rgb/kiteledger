/**
 * The dashboard's outline while it loads, at the real sizes: header, scope
 * bar, the revenue hero, four KPI tiles, then Needs attention beside the
 * comparison. Static shapes (no shimmer loop), so nothing moves when figures arrive.
 */
export function DashboardSkeleton() {
  return (
    <div className="dash" aria-busy="true" aria-label="Loading dashboard">
      <header className="dash-head">
        <div>
          <span className="skel" style={{ width: 120, height: 12 }} />
          <span className="skel skel-title" style={{ width: 260 }} />
          <span className="skel" style={{ width: 220, height: 12 }} />
        </div>
      </header>
      <div className="scope-bar">
        <span className="skel" style={{ width: 260, height: 32, borderRadius: 9 }} />
        <span className="skel" style={{ width: 320, height: 32, borderRadius: 9 }} />
      </div>
      <section className="panel hero">
        <span className="skel" style={{ width: 130, height: 12 }} />
        <span className="skel" style={{ width: 220, height: 36, margin: '8px 0' }} />
        <span className="skel" style={{ width: 180, height: 12 }} />
        <div className="hero-chart-skel"><span className="skel" /></div>
      </section>
      <div className="kpi-grid">
        {[0, 1, 2, 3].map((i) => (
          <section key={i} className="kpi" style={{ animation: 'none' }}>
            <div className="kpi-head"><span className="skel" style={{ width: 96, height: 12 }} /></div>
            <span className="skel kpi-value-skel" />
            <div className="kpi-foot"><span className="skel" style={{ width: '45%', height: 10 }} /><span className="skel" style={{ width: 80, height: 26 }} /></div>
          </section>
        ))}
      </div>
      <div className="dash-pair">
        {[0, 1].map((p) => (
          <section key={p} className="panel">
            <header className="panel-head"><span className="skel" style={{ width: 140, height: 16 }} /></header>
            {[0, 1, 2].map((i) => (
              <div key={i} className="attn-row">
                <span className="skel attn-icon" />
                <span className="attn-main"><span className="skel skel-text" style={{ width: '60%' }} /><span className="skel skel-text" style={{ width: '35%' }} /></span>
              </div>
            ))}
          </section>
        ))}
      </div>
    </div>
  )
}
