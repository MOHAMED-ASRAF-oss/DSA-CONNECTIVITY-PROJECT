import React from 'react';
import { Cpu, Network, Power, RefreshCw, Server, ShieldCheck, Trash2 } from 'lucide-react';

export default function DeviceInspector({
  device,
  onToggleDevicePower,
  onToggleRouterInterface,
  onToggleDhcpService,
  onToggleDnsForwarding,
  onRunDhcpSingle,
  onReleaseSingleIp,
  onSetSourcePc,
  sourcePcId,
  isAnimating,
}) {
  if (!device) return null;

  return (
    <div className="panel-card inspector-card">
      <div className="panel-title-row">
        <div className="panel-title-group">
          <Cpu size={18} className="icon-cyan" />
          <h3>Device Inspector: {device.name}</h3>
        </div>
        <button
          type="button"
          className={`status-toggle-btn ${device.online ? 'is-up' : 'is-down'}`}
          onClick={() => onToggleDevicePower(device.id)}
        >
          <Power size={14} />
          {device.online ? 'ONLINE' : 'OFFLINE'}
        </button>
      </div>

      <p className="inspector-desc">{device.description || `Workstation in ${device.lan}`}</p>

      <div className="kv-grid">
        <div className="kv-item">
          <span className="kv-label">Device ID</span>
          <span className="kv-val mono">{device.id}</span>
        </div>
        <div className="kv-item">
          <span className="kv-label">Network Zone</span>
          <span className="kv-val">{device.lan}</span>
        </div>
        <div className="kv-item">
          <span className="kv-label">MAC Address</span>
          <span className="kv-val mono">{device.mac}</span>
        </div>
        <div className="kv-item">
          <span className="kv-label">Status</span>
          <span className={`kv-val ${device.online ? 'text-emerald' : 'text-rose'}`}>
            {device.online ? 'Connected / Up' : 'Powered Off'}
          </span>
        </div>
      </div>

      {/* Router Specific Controls */}
      {device.type === 'router' && (
        <div className="inspector-section">
          <h4>Router Interfaces &amp; DHCP Pools</h4>
          <div className="router-if-list">
            <div className="router-if-row">
              <div>
                <div className="mono bold">Gig0/0 &bull; {device.interfaces.gig0_0.ip}</div>
                <div className="mini-hint">Gateway for LAN 1 (10.0.0.0/24) &bull; Pool P1</div>
              </div>
              <button
                type="button"
                className={`mini-toggle ${device.interfaces.gig0_0.up ? 'up' : 'down'}`}
                onClick={() => onToggleRouterInterface('gig0_0')}
              >
                {device.interfaces.gig0_0.up ? 'UP' : 'DOWN'}
              </button>
            </div>

            <div className="router-if-row">
              <div>
                <div className="mono bold">Gig0/1 &bull; {device.interfaces.gig0_1.ip}</div>
                <div className="mini-hint">Gateway for LAN 2 (20.0.0.0/24) &bull; Pool P2</div>
              </div>
              <button
                type="button"
                className={`mini-toggle ${device.interfaces.gig0_1.up ? 'up' : 'down'}`}
                onClick={() => onToggleRouterInterface('gig0_1')}
              >
                {device.interfaces.gig0_1.up ? 'UP' : 'DOWN'}
              </button>
            </div>

            <div className="router-if-row">
              <div>
                <div className="bold">DHCP Server Service (P1 &amp; P2)</div>
                <div className="mini-hint">Automatically assigns IPs, Gateways &amp; DNS</div>
              </div>
              <button
                type="button"
                className={`mini-toggle ${device.dhcpServiceEnabled ? 'up' : 'down'}`}
                onClick={onToggleDhcpService}
              >
                {device.dhcpServiceEnabled ? 'ENABLED' : 'DISABLED'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DNS Server Specific Controls */}
      {device.type === 'dns' && (
        <div className="inspector-section">
          <h4>DNS Server Configuration</h4>
          <div className="kv-grid">
            <div className="kv-item">
              <span className="kv-label">IP Address</span>
              <span className="kv-val mono text-teal">{device.ip}</span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Subnet Mask</span>
              <span className="kv-val mono">{device.subnetMask}</span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Default Gateway</span>
              <span className="kv-val mono">{device.gateway}</span>
            </div>
            <div className="kv-item">
              <span className="kv-label">FQDN</span>
              <span className="kv-val mono">{device.fqdn}</span>
            </div>
          </div>
          <div className="router-if-row" style={{ marginTop: '10px' }}>
            <div>
              <div className="bold">Cross-LAN DNS Forwarding</div>
              <div className="mini-hint">Forward unknown queries via R1 to peer DNS</div>
            </div>
            <button
              type="button"
              className={`mini-toggle ${device.forwardingEnabled ? 'up' : 'down'}`}
              onClick={() => onToggleDnsForwarding(device.id)}
            >
              {device.forwardingEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      )}

      {/* PC Specific Controls */}
      {device.type === 'pc' && (
        <div className="inspector-section">
          <h4>IP Configuration ({device.ipStatus})</h4>
          <div className="kv-grid">
            <div className="kv-item">
              <span className="kv-label">IPv4 Address</span>
              <span className={`kv-val mono ${device.ip ? 'text-cyan' : 'text-amber'}`}>
                {device.ip || 'Unassigned'}
              </span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Subnet Mask</span>
              <span className="kv-val mono">{device.subnetMask || '—'}</span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Default Gateway</span>
              <span className="kv-val mono">{device.gateway || '—'}</span>
            </div>
            <div className="kv-item">
              <span className="kv-label">DNS Server</span>
              <span className="kv-val mono">{device.dnsServer || '—'}</span>
            </div>
            <div className="kv-item">
              <span className="kv-label">DHCP Pool</span>
              <span className="kv-val mono">{device.dhcpPool || 'None'}</span>
            </div>
            <div className="kv-item">
              <span className="kv-label">FQDN</span>
              <span className="kv-val mono">{device.fqdn}</span>
            </div>
          </div>

          <div className="btn-group" style={{ marginTop: '12px' }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={isAnimating}
              onClick={() => onRunDhcpSingle(device.id)}
            >
              <RefreshCw size={14} />
              {device.ip ? 'Renew DHCP' : 'Assign via DHCP'}
            </button>
            <button
              type="button"
              className="btn btn-ghost-danger"
              disabled={isAnimating || !device.ip}
              onClick={() => onReleaseSingleIp(device.id)}
            >
              <Trash2 size={14} />
              Release IP
            </button>
            {sourcePcId !== device.id && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => onSetSourcePc(device.id)}
              >
                <Network size={14} />
                Set as Source
              </button>
            )}
          </div>
        </div>
      )}

      {/* Switch Info */}
      {device.type === 'switch' && (
        <div className="inspector-section">
          <div className="switch-note">
            <ShieldCheck size={16} className="icon-cyan" />
            <span>
              Layer-2 forwarding active for {device.lan}. Forwards frames between connected PCs, DNS server, and Router R1.
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
