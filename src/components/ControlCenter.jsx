import React from 'react';
import { Globe, Play, RefreshCw, Send, Server, Trash2, Wifi } from 'lucide-react';

const QUICK_DOMAINS = [
  'portal.lan1.edu',
  'app.lan2.edu',
  'pc1.lan1.local',
  'pc4.lan2.local',
  'www.lan1.local',
  'db.lan2.local',
];

const QUICK_PING_TARGETS = [
  { label: '20.0.0.10 (PC4)', value: '20.0.0.10' },
  { label: '10.0.0.100 (DNS1)', value: '10.0.0.100' },
  { label: '20.0.0.100 (DNS2)', value: '20.0.0.100' },
  { label: 'app.lan2.edu', value: 'app.lan2.edu' },
  { label: '10.0.0.1 (GW1)', value: '10.0.0.1' },
];

export default function ControlCenter({
  devices,
  sourcePcId,
  onChangeSourcePc,
  dnsQueryInput,
  onChangeDnsQuery,
  pingTargetInput,
  onChangePingTarget,
  onRunDhcpSingle,
  onRunDhcpAll,
  onReleaseAllIps,
  onRunDnsLookup,
  onRunPing,
  isAnimating,
}) {
  const pcs = Object.values(devices).filter((d) => d.type === 'pc');
  const activeSource = devices[sourcePcId];

  return (
    <div className="control-center">
      {/* Row 1: Source Selection & DHCP Automation */}
      <div className="panel-card">
        <div className="panel-title-row">
          <div className="panel-title-group">
            <Server size={18} className="icon-cyan" />
            <h3>1. DHCP Auto-IP Assignment (Pools P1 &amp; P2)</h3>
          </div>
          <span className="pill-badge">
            Active Source: {activeSource?.shortName} ({activeSource?.ip || 'No IP'})
          </span>
        </div>

        <div className="control-row">
          <div className="field-group">
            <label htmlFor="source-pc-select">Source Workstation</label>
            <select
              id="source-pc-select"
              value={sourcePcId}
              onChange={(e) => onChangeSourcePc(e.target.value)}
            >
              {pcs.map((pc) => (
                <option key={pc.id} value={pc.id}>
                  {pc.shortName} ({pc.lan}) — {pc.ip ? pc.ip : 'Unassigned'}
                </option>
              ))}
            </select>
          </div>

          <div className="btn-group">
            <button
              type="button"
              className="btn btn-primary"
              disabled={isAnimating}
              onClick={() => onRunDhcpSingle(sourcePcId)}
            >
              <RefreshCw size={15} />
              Request DHCP ({sourcePcId})
            </button>
            <button
              type="button"
              className="btn btn-emerald"
              disabled={isAnimating}
              onClick={onRunDhcpAll}
            >
              <Wifi size={15} />
              Assign All PCs (DHCP)
            </button>
            <button
              type="button"
              className="btn btn-ghost-danger"
              disabled={isAnimating}
              onClick={onReleaseAllIps}
            >
              <Trash2 size={15} />
              Release All IPs
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: DNS Lookup & Ping Test */}
      <div className="control-two-col">
        {/* DNS Lookup Card */}
        <div className="panel-card">
          <div className="panel-title-row">
            <div className="panel-title-group">
              <Globe size={18} className="icon-teal" />
              <h3>2. DNS Domain Lookup</h3>
            </div>
            <span className="mini-hint">
              DNS: {activeSource?.dnsServer || (activeSource?.lan === 'LAN1' ? '10.0.0.100' : '20.0.0.100')}
            </span>
          </div>

          <form
            className="input-action-form"
            onSubmit={(e) => {
              e.preventDefault();
              onRunDnsLookup();
            }}
          >
            <input
              type="text"
              value={dnsQueryInput}
              onChange={(e) => onChangeDnsQuery(e.target.value)}
              placeholder="e.g. app.lan2.edu or portal.lan1.edu"
              aria-label="Domain name to resolve"
            />
            <button type="submit" className="btn btn-cyan" disabled={isAnimating || !dnsQueryInput.trim()}>
              <Send size={15} />
              Lookup DNS
            </button>
          </form>

          <div className="quick-chips">
            {QUICK_DOMAINS.map((dom) => (
              <button
                key={dom}
                type="button"
                className="chip-btn"
                onClick={() => onChangeDnsQuery(dom)}
              >
                {dom}
              </button>
            ))}
          </div>
        </div>

        {/* Ping Test Card */}
        <div className="panel-card">
          <div className="panel-title-row">
            <div className="panel-title-group">
              <Play size={18} className="icon-indigo" />
              <h3>3. Ping Connectivity Test</h3>
            </div>
            <span className="mini-hint">Supports IP or Domain Name</span>
          </div>

          <form
            className="input-action-form"
            onSubmit={(e) => {
              e.preventDefault();
              onRunPing();
            }}
          >
            <input
              type="text"
              value={pingTargetInput}
              onChange={(e) => onChangePingTarget(e.target.value)}
              placeholder="e.g. 20.0.0.10 or app.lan2.edu"
              aria-label="Ping target IP or hostname"
            />
            <button type="submit" className="btn btn-indigo" disabled={isAnimating || !pingTargetInput.trim()}>
              <Play size={15} />
              Ping Target
            </button>
          </form>

          <div className="quick-chips">
            {QUICK_PING_TARGETS.map((item) => (
              <button
                key={item.value}
                type="button"
                className="chip-btn"
                onClick={() => onChangePingTarget(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
