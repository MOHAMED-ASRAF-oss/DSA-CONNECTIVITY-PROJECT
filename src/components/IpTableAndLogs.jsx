import React, { useState } from 'react';
import { Activity, Cable, ListChecks, Terminal, Trash2 } from 'lucide-react';

export default function IpTableAndLogs({
  devices,
  links,
  logs,
  onClearLogs,
  onRunDhcpSingle,
  onReleaseSingleIp,
  onToggleLink,
  onSelectDevice,
  isAnimating,
}) {
  const [activeTab, setActiveTab] = useState('ip-table');

  const allNodes = Object.values(devices);

  return (
    <div className="panel-card">
      <div className="panel-title-row">
        <div className="segmented-tabs large">
          <button
            type="button"
            className={activeTab === 'ip-table' ? 'active' : ''}
            onClick={() => setActiveTab('ip-table')}
          >
            <ListChecks size={15} />
            Assigned IPs &amp; DHCP Table
          </button>
          <button
            type="button"
            className={activeTab === 'console' ? 'active' : ''}
            onClick={() => setActiveTab('console')}
          >
            <Terminal size={15} />
            Simulation Console ({logs.length})
          </button>
          <button
            type="button"
            className={activeTab === 'links' ? 'active' : ''}
            onClick={() => setActiveTab('links')}
          >
            <Cable size={15} />
            Link Status ({links.filter((l) => l.up).length}/{links.length} UP)
          </button>
        </div>

        {activeTab === 'console' && (
          <button type="button" className="tiny-btn" onClick={onClearLogs}>
            <Trash2 size={13} /> Clear Console
          </button>
        )}
      </div>

      {activeTab === 'ip-table' && (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Device</th>
                <th>LAN</th>
                <th>DHCP Pool</th>
                <th>IPv4 Address</th>
                <th>Subnet Mask</th>
                <th>Gateway</th>
                <th>DNS Server</th>
                <th>Status</th>
                <th>DHCP Action</th>
              </tr>
            </thead>
            <tbody>
              {allNodes.map((dev) => {
                if (dev.type === 'switch') return null;
                if (dev.type === 'router') {
                  return (
                    <React.Fragment key={dev.id}>
                      <tr onClick={() => onSelectDevice('R1')} className="clickable-row">
                        <td className="bold">R1 (Gig0/0)</td>
                        <td>LAN 1</td>
                        <td className="mono">Pool P1 Server</td>
                        <td className="mono text-cyan">{dev.interfaces.gig0_0.ip}</td>
                        <td className="mono">{dev.interfaces.gig0_0.mask}</td>
                        <td className="mono">—</td>
                        <td className="mono">10.0.0.100</td>
                        <td>
                          <span
                            className={`status-pill ${
                              dev.online && dev.interfaces.gig0_0.up ? 'pill-success' : 'pill-error'
                            }`}
                          >
                            {dev.online && dev.interfaces.gig0_0.up ? 'UP' : 'DOWN'}
                          </span>
                        </td>
                        <td className="mini-hint">Static Gateway</td>
                      </tr>
                      <tr onClick={() => onSelectDevice('R1')} className="clickable-row">
                        <td className="bold">R1 (Gig0/1)</td>
                        <td>LAN 2</td>
                        <td className="mono">Pool P2 Server</td>
                        <td className="mono text-indigo">{dev.interfaces.gig0_1.ip}</td>
                        <td className="mono">{dev.interfaces.gig0_1.mask}</td>
                        <td className="mono">—</td>
                        <td className="mono">20.0.0.100</td>
                        <td>
                          <span
                            className={`status-pill ${
                              dev.online && dev.interfaces.gig0_1.up ? 'pill-success' : 'pill-error'
                            }`}
                          >
                            {dev.online && dev.interfaces.gig0_1.up ? 'UP' : 'DOWN'}
                          </span>
                        </td>
                        <td className="mini-hint">Static Gateway</td>
                      </tr>
                    </React.Fragment>
                  );
                }

                const statusClass = !dev.online
                  ? 'pill-error'
                  : dev.type === 'pc' && !dev.ip
                  ? 'pill-warn'
                  : 'pill-success';
                const statusLabel = !dev.online
                  ? 'OFFLINE'
                  : dev.type === 'pc' && !dev.ip
                  ? 'NO IP'
                  : 'CONNECTED';

                return (
                  <tr key={dev.id} onClick={() => onSelectDevice(dev.id)} className="clickable-row">
                    <td className="bold">{dev.shortName}</td>
                    <td>{dev.lan}</td>
                    <td className="mono">{dev.type === 'dns' ? 'Static' : dev.dhcpPool || 'Pending'}</td>
                    <td className={`mono ${dev.ip ? 'text-cyan' : 'text-amber'}`}>
                      {dev.ip || 'Unassigned'}
                    </td>
                    <td className="mono">{dev.subnetMask || '—'}</td>
                    <td className="mono">{dev.gateway || '—'}</td>
                    <td className="mono">{dev.type === 'dns' ? dev.ip : dev.dnsServer || '—'}</td>
                    <td>
                      <span className={`status-pill ${statusClass}`}>{statusLabel}</span>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      {dev.type === 'pc' ? (
                        <div className="row-actions">
                          <button
                            type="button"
                            className="tiny-btn"
                            disabled={isAnimating}
                            onClick={() => onRunDhcpSingle(dev.id)}
                          >
                            {dev.ip ? 'Renew' : 'DHCP'}
                          </button>
                          {dev.ip && (
                            <button
                              type="button"
                              className="tiny-btn danger"
                              disabled={isAnimating}
                              onClick={() => onReleaseSingleIp(dev.id)}
                            >
                              Release
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="mini-hint">Authoritative DNS</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'console' && (
        <div className="terminal-console">
          {logs.length === 0 ? (
            <div className="terminal-empty">
              Console ready. Trigger DHCP, DNS Lookup, or Ping to observe live protocol activity.
            </div>
          ) : (
            logs.map((entry) => (
              <div key={entry.id} className={`log-line log-${entry.level}`}>
                <span className="log-time">[{entry.time}]</span>
                <span className="log-tag">[{entry.tag}]</span>
                <span className="log-msg">{entry.message}</span>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'links' && (
        <div className="links-grid">
          {links.map((link) => (
            <div key={link.id} className="link-status-card">
              <div>
                <div className="bold mono">
                  {link.from} &harr; {link.to}
                </div>
                <div className="mini-hint">
                  {link.lan} &bull; Interface {link.label}
                </div>
              </div>
              <button
                type="button"
                className={`mini-toggle ${link.up ? 'up' : 'down'}`}
                onClick={() => onToggleLink(link.id)}
              >
                <Activity size={13} />
                {link.up ? 'LINK UP' : 'LINK DOWN'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
