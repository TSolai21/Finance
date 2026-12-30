type View = 'dashboard' | 'form' | 'detail' | 'list' | 'rows' | 'summary' | 'session'

export function SkeletonText({ label }: { label: string }) {
  return <span className="sk-line sk-inline" role="status"><span className="sr-only">{label}</span></span>
}

function Rows() {
  return <div className="sk-rows">
    {Array.from({length: 6}, (_, i) => (
      <div key={i}>
        <i className="sk-line sk-avatar" />
        <i className="sk-line" style={{width: i % 2 ? '58%' : '82%'}} />
        <i className="sk-line" />
        <i className="sk-line" />
        <i className="sk-line sk-chip" />
      </div>
    ))}
  </div>
}

function Summary() {
  return <div className="sk-summary">
    {[0,1,2].map(i => <div key={i} className="sk-panel">
      <i className="sk-line sk-short" />
      <i className="sk-line sk-amount" />
      {i === 1 ? <div className="sk-bars">
        {[40,72,59,82,49,94,68].map((h,j)=><i key={j} className="sk-line" style={{height:h+'%'}} />)}
      </div> : <i className="sk-line sk-block" />}
    </div>)}
  </div>
}

export function ContentLoader({view='list', label='Loading content'}: {view?: View; label?: string}) {
  const form = view === 'form'
  const session = view === 'session'
  return <div role="status" className={'sk-loader sk-view-'+view}>
    <span className="sr-only">{label}</span>
    <div aria-hidden="true">
      {session && <div className="sk-toolbar"><i className="sk-line sk-avatar"/><i className="sk-line sk-short"/></div>}
      {view !== 'rows' && view !== 'summary' && <div className="sk-heading">
        <i className="sk-line"/><i className="sk-line sk-chip"/>
      </div>}
      {(session || view === 'dashboard' || view === 'summary') && <Summary/>}
      {view === 'detail' && <div className="sk-panel sk-record">
        <i className="sk-line sk-avatar"/><i className="sk-line sk-short"/><i className="sk-line sk-amount"/>
      </div>}
      {form ? <div className="sk-panel sk-fields">
        {Array.from({length:6}, (_,i)=><div key={i}><i className="sk-line sk-short"/><i className="sk-line sk-input"/></div>)}
      </div> : view !== 'summary' && <Rows/>}
    </div>
  </div>
}
