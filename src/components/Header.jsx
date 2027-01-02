import logoImg from '../assets/image/logo.png';

export function Header({
  isTunedIn,
  isLive,
  listenersCount,
  activeView,
  isAdminAuthenticated,
  onToggleView,
}) {
  const statusLabel = isTunedIn
    ? 'ON AIR'
    : isLive
      ? 'EN VIVO'
      : 'OFFLINE';

  const statusClass = isTunedIn
    ? 'status-pill status-pill--live'
    : isLive
      ? 'status-pill status-pill--ready'
      : 'status-pill status-pill--offline';

  return (
    <header className="radio-header">
      <div className="radio-header__top">
        <div className="brand-group">
          <div className={`brand-logo-wrap ${isTunedIn ? 'brand-logo-wrap--live' : ''}`}>
            <img
              src={logoImg}
              alt="Logo oficial de Schizoid Radio"
              className="brand-logo"
            />
          </div>
          <div className="brand-copy">
            <p className="brand-eyebrow">LIVE BROADCASTING</p>
            <h1 className="brand-title">SCHIZOID RADIO</h1>
          </div>
        </div>

        <button
          type="button"
          className={`btn radio-header__nav-btn ${activeView === 'admin' ? 'btn--primary' : 'btn--ghost'}`}
          onClick={onToggleView}
        >
          {activeView === 'admin'
            ? 'Volver a Radio'
            : isAdminAuthenticated
              ? 'Cabina Admin ●'
              : 'Cabina Admin'}
        </button>
      </div>

      <div className="header-telemetry" aria-label="Estado de la emisora">
        <span className={statusClass}>
          <span className="status-pill__dot" aria-hidden="true" />
          {statusLabel}
        </span>

        <span className="meta-pill" title="Oyentes sintonizados en vivo">
          {listenersCount} {listenersCount === 1 ? 'oyente en línea' : 'oyentes en línea'}
        </span>
      </div>
    </header>
  );
}
