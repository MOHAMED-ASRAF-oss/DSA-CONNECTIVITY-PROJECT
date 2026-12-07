import React from 'react';
import { LAN_CONFIGS } from '../simulation/networkConfig';

function getLinkStatus(link, devices) {
  if (!link.up) return false;
  const fromDev = devices[link.from];
  const toDev = devices[link.to];
  if (!fromDev?.online || !toDev?.online) return false;
  if (link.id === 'R1-SW1' && !devices.R1.interfaces.gig0_0.up) return false;
  if (link.id === 'R1-SW2' && !devices.R1.interfaces.gig0_1.up) return false;
  return true;
}

function getLinkMidpoint(a, b) {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  };
}

export default function NetworkTopology({
  devices,
  links,
  selectedDeviceId,
  sourcePcId,
  activePacket,
  highlightedPath,
  onSelectDevice,
  onToggleLink,
}) {
  const highlightedLinks = new Set();
  if (highlightedPath && highlightedPath.length > 1) {
    for (let i = 0; i < highlightedPath.length - 1; i++) {
      const a = highlightedPath[i];
      const b = highlightedPath[i + 1];
      const found = links.find((l) => (l.from === a && l.to === b) || (l.from === b && l.to === a));
      if (found) highlightedLinks.add(found.id);
    }
  }

  return (
    <div className="topology-card">
      <div className="topology-header">
        <div>
          <h2>Interactive Network Topology</h2>
          <p className="topology-subtitle">
            Click any device to inspect or configure &bull; Click any cable link to simulate link UP/DOWN
          </p>
        </div>
        <div className="topology-legend">
          <span className="legend-item">
            <span className="dot dot-up" /> Active Link
          </span>
          <span className="legend-item">
            <span className="dot dot-warn" /> No IP / DHCP Pending
          </span>
          <span className="legend-item">
            <span className="dot dot-down" /> Offline / Link Down
          </span>
        </div>
      </div>

      <div className="topology-svg-wrap">
        <svg viewBox="0 0 1060 520" className="topology-svg" role="img" aria-label="Dual-LAN DNS Network Topology">
          <defs>
            <pattern id="gridPattern" width="28" height="28" patternUnits="userSpaceOnUse">
              <path d="M 28 0 L 0 0 0 28" fill="none" stroke="rgba(56, 189, 248, 0.06)" strokeWidth="1" />
            </pattern>
            <filter id="glowCyan" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
            <linearGradient id="lan1Grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="rgba(14, 165, 233, 0.12)" />
              <stop offset="100%" stopColor="rgba(15, 23, 42, 0.35)" />
            </linearGradient>
            <linearGradient id="lan2Grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="rgba(99, 102, 241, 0.12)" />
              <stop offset="100%" stopColor="rgba(15, 23, 42, 0.35)" />
            </linearGradient>
          </defs>

          {/* Background Grid */}
          <rect width="1060" height="520" fill="url(#gridPattern)" rx="14" />

          {/* LAN 1 Zone Box */}
          <rect
            x="24"
            y="84"
            width="472"
            height="412"
            rx="16"
            fill="url(#lan1Grad)"
            stroke="rgba(56, 189, 248, 0.28)"
            strokeWidth="1.5"
            strokeDasharray="6 4"
          />
          <text x="42" y="112" className="zone-title zone-title-lan1">
            LAN 1 &bull; {LAN_CONFIGS.LAN1.network}{LAN_CONFIGS.LAN1.cidr}
          </text>
          <text x="42" y="130" className="zone-meta">
            GW: {LAN_CONFIGS.LAN1.gateway} &bull; DNS: {LAN_CONFIGS.LAN1.dnsServer} &bull; DHCP Pool: {LAN_CONFIGS.LAN1.dhcpPoolName}
          </text>

          {/* LAN 2 Zone Box */}
          <rect
            x="564"
            y="84"
            width="472"
            height="412"
            rx="16"
            fill="url(#lan2Grad)"
            stroke="rgba(129, 140, 248, 0.28)"
            strokeWidth="1.5"
            strokeDasharray="6 4"
          />
          <text x="582" y="112" className="zone-title zone-title-lan2">
            LAN 2 &bull; {LAN_CONFIGS.LAN2.network}{LAN_CONFIGS.LAN2.cidr}
          </text>
          <text x="582" y="130" className="zone-meta">
            GW: {LAN_CONFIGS.LAN2.gateway} &bull; DNS: {LAN_CONFIGS.LAN2.dnsServer} &bull; DHCP Pool: {LAN_CONFIGS.LAN2.dhcpPoolName}
          </text>

          {/* Links */}
          {links.map((link) => {
            const a = devices[link.from];
            const b = devices[link.to];
            const active = getLinkStatus(link, devices);
            const isHighlighted = highlightedLinks.has(link.id);
            const mid = getLinkMidpoint(a, b);
            const strokeColor = !active
              ? '#f43f5e'
              : isHighlighted
              ? '#22d3ee'
              : link.lan === 'LAN1'
              ? '#38bdf8'
              : '#818cf8';

            return (
              <g
                key={link.id}
                className="topology-link-group"
                onClick={() => onToggleLink(link.id)}
              >
                {/* Invisible wider hit target */}
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth="18" />

                {/* Base cable line */}
                <line
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={strokeColor}
                  strokeOpacity={active ? (isHighlighted ? 0.95 : 0.38) : 0.6}
                  strokeWidth={isHighlighted ? 3.5 : 2.2}
                  strokeDasharray={active ? 'none' : '6 6'}
                />

                {/* Animated signal flow overlay when link is active */}
                {active && (
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={isHighlighted ? '#a5f3fc' : strokeColor}
                    strokeWidth={isHighlighted ? 3 : 2}
                    strokeDasharray="6 14"
                    className={isHighlighted ? 'link-flow-fast' : 'link-flow'}
                    strokeOpacity={isHighlighted ? 1 : 0.75}
                  />
                )}

                {/* Link Port / Status Badge at midpoint for R1 links or down links */}
                {(link.from === 'R1' || !link.up) && (
                  <g transform={`translate(${mid.x}, ${mid.y})`}>
                    <rect
                      x="-52"
                      y="-11"
                      width="104"
                      height="22"
                      rx="6"
                      fill="#071226"
                      stroke={active ? strokeColor : '#f43f5e'}
                      strokeWidth="1"
                    />
                    <text
                      x="0"
                      y="3.5"
                      textAnchor="middle"
                      className="link-badge-text"
                      fill={active ? '#cbd5e1' : '#fda4af'}
                    >
                      {active ? link.label : `${link.id}: DOWN`}
                    </text>
                  </g>
                )}

                {/* Small port dots near endpoints */}
                <circle
                  cx={a.x + (b.x - a.x) * 0.2}
                  cy={a.y + (b.y - a.y) * 0.2}
                  r="3.2"
                  fill={active ? '#10b981' : '#f43f5e'}
                />
                <circle
                  cx={a.x + (b.x - a.x) * 0.8}
                  cy={a.y + (b.y - a.y) * 0.8}
                  r="3.2"
                  fill={active ? '#10b981' : '#f43f5e'}
                />
              </g>
            );
          })}

          {/* Devices */}
          {Object.values(devices).map((dev) => {
            const isSelected = selectedDeviceId === dev.id;
            const isSource = sourcePcId === dev.id;
            const isOnline = dev.online;
            const hasIp = dev.type !== 'pc' || Boolean(dev.ip);

            let statusColor = '#10b981';
            if (!isOnline) statusColor = '#f43f5e';
            else if (dev.type === 'pc' && !hasIp) statusColor = '#f59e0b';

            return (
              <g
                key={dev.id}
                transform={`translate(${dev.x}, ${dev.y})`}
                className="topology-node"
                onClick={() => onSelectDevice(dev.id)}
              >
                {/* Selection / Source Halo */}
                {(isSelected || isSource) && (
                  <circle
                    r={dev.type === 'router' ? 44 : 38}
                    fill="none"
                    stroke={isSource ? '#22d3ee' : '#60a5fa'}
                    strokeWidth="2"
                    strokeDasharray="5 4"
                    className="node-halo"
                  />
                )}

                {/* Router Node */}
                {dev.type === 'router' && (
                  <g>
                    <circle
                      r="34"
                      fill="#0b1d3d"
                      stroke={isOnline ? '#38bdf8' : '#f43f5e'}
                      strokeWidth="2.5"
                    />
                    {/* Router cross arrows */}
                    <path
                      d="M -14 -7 L -6 -7 L -6 -13 M 14 -7 L 6 -7 L 6 -13 M -14 7 L -6 7 L -6 13 M 14 7 L 6 7 L 6 13"
                      fill="none"
                      stroke="#7dd3fc"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                    <line x1="-15" y1="0" x2="15" y2="0" stroke="#38bdf8" strokeWidth="1.5" strokeOpacity="0.6" />
                    <line x1="0" y1="-15" x2="0" y2="15" stroke="#38bdf8" strokeWidth="1.5" strokeOpacity="0.6" />

                    {/* Top label */}
                    <rect x="-86" y="-66" width="172" height="24" rx="7" fill="#071226" stroke="#1e3a6d" />
                    <text x="0" y="-50" textAnchor="middle" className="node-title">
                      Central Router (R1) &bull; DHCP
                    </text>

                    {/* Interface indicators */}
                    <rect
                      x="-135"
                      y="38"
                      width="126"
                      height="20"
                      rx="5"
                      fill="#071226"
                      stroke={dev.interfaces.gig0_0.up ? '#0284c7' : '#f43f5e'}
                    />
                    <text x="-72" y="51.5" textAnchor="middle" className="node-ip-tag">
                      G0/0: 10.0.0.1 {dev.interfaces.gig0_0.up ? '' : '(DOWN)'}
                    </text>

                    <rect
                      x="9"
                      y="38"
                      width="126"
                      height="20"
                      rx="5"
                      fill="#071226"
                      stroke={dev.interfaces.gig0_1.up ? '#6366f1' : '#f43f5e'}
                    />
                    <text x="72" y="51.5" textAnchor="middle" className="node-ip-tag">
                      G0/1: 20.0.0.1 {dev.interfaces.gig0_1.up ? '' : '(DOWN)'}
                    </text>
                  </g>
                )}

                {/* Switch Node */}
                {dev.type === 'switch' && (
                  <g>
                    <rect
                      x="-40"
                      y="-22"
                      width="80"
                      height="44"
                      rx="10"
                      fill="#0b1d3d"
                      stroke={isOnline ? (dev.lan === 'LAN1' ? '#38bdf8' : '#818cf8') : '#f43f5e'}
                      strokeWidth="2.2"
                    />
                    <path
                      d="M -22 -7 H 20 M 14 -12 L 22 -7 L 14 -2 M 22 7 H -20 M -14 2 L -22 7 L -14 12"
                      fill="none"
                      stroke="#93c5fd"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <text x="0" y="38" textAnchor="middle" className="node-title">
                      {dev.shortName}
                    </text>
                    <text x="0" y="52" textAnchor="middle" className="node-sub">
                      Switch ({dev.lan})
                    </text>
                  </g>
                )}

                {/* DNS Server Node */}
                {dev.type === 'dns' && (
                  <g>
                    <rect
                      x="-32"
                      y="-28"
                      width="64"
                      height="56"
                      rx="10"
                      fill="#091a38"
                      stroke={isOnline ? '#2dd4bf' : '#f43f5e'}
                      strokeWidth="2.2"
                    />
                    {/* Server rack bars */}
                    <rect x="-20" y="-17" width="40" height="8" rx="2" fill="#134e4a" stroke="#2dd4bf" strokeWidth="1" />
                    <rect x="-20" y="-4" width="40" height="8" rx="2" fill="#134e4a" stroke="#2dd4bf" strokeWidth="1" />
                    <rect x="-20" y="9" width="40" height="8" rx="2" fill="#134e4a" stroke="#2dd4bf" strokeWidth="1" />
                    <circle cx="-13" cy="-13" r="1.7" fill="#5eead4" />
                    <circle cx="-13" cy="0" r="1.7" fill="#5eead4" />
                    <circle cx="-13" cy="13" r="1.7" fill="#5eead4" />

                    <text x="0" y="44" textAnchor="middle" className="node-title">
                      {dev.shortName}
                    </text>
                    <rect x="-46" y="49" width="92" height="19" rx="5" fill="#061224" stroke="#115e59" />
                    <text x="0" y="62" textAnchor="middle" className="node-ip-tag" fill="#5eead4">
                      {dev.ip}
                    </text>
                  </g>
                )}

                {/* PC Workstation Node */}
                {dev.type === 'pc' && (
                  <g>
                    {/* Monitor */}
                    <rect
                      x="-26"
                      y="-24"
                      width="52"
                      height="36"
                      rx="6"
                      fill="#0b1d3d"
                      stroke={statusColor}
                      strokeWidth="2.2"
                    />
                    <rect x="-20" y="-18" width="40" height="24" rx="3" fill="#061224" />
                    {/* Monitor code/terminal lines */}
                    <line x1="-14" y1="-10" x2="6" y2="-10" stroke={statusColor} strokeWidth="2" strokeLinecap="round" />
                    <line x1="-14" y1="-3" x2="12" y2="-3" stroke="#475569" strokeWidth="2" strokeLinecap="round" />
                    {/* Stand */}
                    <path d="M -8 12 L 8 12 L 12 20 L -12 20 Z" fill="#1e3a6d" />

                    {/* Source tag if selected as active sender */}
                    {isSource && (
                      <g transform="translate(0, -35)">
                        <rect x="-24" y="-9" width="48" height="16" rx="4" fill="#0284c7" />
                        <text x="0" y="2" textAnchor="middle" className="source-pill-text">
                          SOURCE
                        </text>
                      </g>
                    )}

                    {/* Name & IP */}
                    <text x="0" y="36" textAnchor="middle" className="node-title">
                      {dev.shortName}
                    </text>
                    <rect
                      x="-48"
                      y="42"
                      width="96"
                      height="20"
                      rx="5"
                      fill="#071226"
                      stroke={dev.ip ? (dev.lan === 'LAN1' ? '#0284c7' : '#6366f1') : '#b45309'}
                    />
                    <text
                      x="0"
                      y="55.5"
                      textAnchor="middle"
                      className="node-ip-tag"
                      fill={dev.ip ? '#e2e8f0' : '#fcd34d'}
                    >
                      {dev.ip ? dev.ip : 'No IP (DHCP)'}
                    </text>
                  </g>
                )}

                {/* Status LED */}
                <circle
                  cx={dev.type === 'router' ? 26 : dev.type === 'switch' ? 32 : 22}
                  cy={dev.type === 'router' ? -24 : dev.type === 'switch' ? -16 : -20}
                  r="5"
                  fill={statusColor}
                  stroke="#050c1b"
                  strokeWidth="1.5"
                />
              </g>
            );
          })}

          {/* Animated Traveling Packet */}
          {activePacket && (
            <g transform={`translate(${activePacket.x}, ${activePacket.y})`} filter="url(#glowCyan)">
              <circle r="9" fill={activePacket.color} stroke="#ffffff" strokeWidth="2" />
              <circle r="15" fill="none" stroke={activePacket.color} strokeWidth="1.5" strokeOpacity="0.6" />
              <g transform="translate(0, -22)">
                <rect
                  x="-76"
                  y="-12"
                  width="152"
                  height="22"
                  rx="6"
                  fill="#040d1e"
                  stroke={activePacket.color}
                  strokeWidth="1.5"
                />
                <text x="0" y="3" textAnchor="middle" className="packet-label-text" fill="#f8fafc">
                  {activePacket.label}
                </text>
              </g>
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}
