import React, { useCallback, useRef, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Network,
  RotateCcw,
  Server,
  ShieldAlert,
  Wifi,
} from 'lucide-react';
import {
  INITIAL_DEVICES,
  INITIAL_DNS_RECORDS,
  INITIAL_LINKS,
  LAN_CONFIGS,
} from './simulation/networkConfig';
import {
  formatTimestamp,
  simulateDhcpForDevice,
  simulateDnsLookup,
  simulatePing,
} from './simulation/simulator';
import NetworkTopology from './components/NetworkTopology';
import ControlCenter from './components/ControlCenter';
import DeviceInspector from './components/DeviceInspector';
import DnsInspectorPanel from './components/DnsInspectorPanel';
import IpTableAndLogs from './components/IpTableAndLogs';

function cloneInitialDevices() {
  return JSON.parse(JSON.stringify(INITIAL_DEVICES));
}

function cloneInitialLinks() {
  return JSON.parse(JSON.stringify(INITIAL_LINKS));
}

function cloneInitialDns() {
  return JSON.parse(JSON.stringify(INITIAL_DNS_RECORDS));
}

export default function App() {
  const [devices, setDevices] = useState(cloneInitialDevices);
  const [links, setLinks] = useState(cloneInitialLinks);
  const [dnsRecords, setDnsRecords] = useState(cloneInitialDns);

  const [selectedDeviceId, setSelectedDeviceId] = useState('PC1');
  const [sourcePcId, setSourcePcId] = useState('PC1');
  const [dnsQueryInput, setDnsQueryInput] = useState('app.lan2.edu');
  const [pingTargetInput, setPingTargetInput] = useState('20.0.0.10');

  const [lastDnsResult, setLastDnsResult] = useState(null);
  const [lastPingResult, setLastPingResult] = useState(null);

  const [activePacket, setActivePacket] = useState(null);
  const [highlightedPath, setHighlightedPath] = useState([]);
  const [isAnimating, setIsAnimating] = useState(false);

  const [logs, setLogs] = useState([
    {
      id: 'boot-1',
      time: formatTimestamp(),
      tag: 'SYSTEM',
      level: 'info',
      message:
        'Topology initialized: Central Router R1 (10.0.0.1 / 20.0.0.1), Switches SW1 & SW2, DNS1 (10.0.0.100), DNS2 (20.0.0.100).',
    },
    {
      id: 'boot-2',
      time: formatTimestamp(),
      tag: 'DHCP',
      level: 'success',
      message:
        'Pre-leased PC1 (10.0.0.10 via Pool P1) and PC4 (20.0.0.10 via Pool P2). Assign remaining PCs using DHCP!',
    },
  ]);

  const animCancelRef = useRef(false);

  const appendLogs = useCallback((entries) => {
    setLogs((prev) => {
      const next = [
        ...entries.map((e, i) => ({
          id: `${Date.now()}-${Math.random()}-${i}`,
          time: formatTimestamp(),
          ...e,
        })),
        ...prev,
      ];
      return next.slice(0, 120);
    });
  }, []);

  /**
   * Animates a sequence of packet hops across the SVG topology.
   * Each item in sequence: { path: string[], label: string, color: string }
   */
  const playPacketSequence = useCallback((sequence, currentDevices, hopMs = 260) => {
    return new Promise((resolve) => {
      if (!sequence || sequence.length === 0) {
        resolve();
        return;
      }

      animCancelRef.current = false;
      setIsAnimating(true);

      let seqIdx = 0;

      const runNextLeg = () => {
        if (animCancelRef.current || seqIdx >= sequence.length) {
          setActivePacket(null);
          setHighlightedPath([]);
          setIsAnimating(false);
          resolve();
          return;
        }

        const item = sequence[seqIdx];
        const path = item.path;
        if (!path || path.length < 2) {
          seqIdx += 1;
          runNextLeg();
          return;
        }

        setHighlightedPath(path);
        const totalSegments = path.length - 1;
        const totalDuration = totalSegments * hopMs;
        const startTime = performance.now();

        const stepFrame = (now) => {
          if (animCancelRef.current) {
            setActivePacket(null);
            setHighlightedPath([]);
            setIsAnimating(false);
            resolve();
            return;
          }

          const elapsed = now - startTime;
          const progress = Math.min(1, elapsed / totalDuration);
          const scaled = progress * totalSegments;
          const segIndex = Math.min(totalSegments - 1, Math.floor(scaled));
          const localT = scaled - segIndex;

          const fromNode = currentDevices[path[segIndex]];
          const toNode = currentDevices[path[segIndex + 1]];

          if (fromNode && toNode) {
            setActivePacket({
              x: fromNode.x + (toNode.x - fromNode.x) * localT,
              y: fromNode.y + (toNode.y - fromNode.y) * localT,
              label: item.label,
              color: item.color,
            });
          }

          if (progress < 1) {
            requestAnimationFrame(stepFrame);
          } else {
            seqIdx += 1;
            runNextLeg();
          }
        };

        requestAnimationFrame(stepFrame);
      };

      runNextLeg();
    });
  }, []);

  /**
   * Registers or updates a PC's A record in its local LAN DNS server upon DHCP lease.
   */
  const syncDhcpDnsRecord = useCallback((pc, assignedIp) => {
    const dnsId = pc.lan === 'LAN1' ? 'DNS1' : 'DNS2';
    setDnsRecords((prev) => {
      const existing = prev[dnsId].filter((r) => r.domain !== pc.fqdn);
      return {
        ...prev,
        [dnsId]: [
          ...existing,
          {
            id: `ddns-${pc.id}`,
            domain: pc.fqdn,
            type: 'A',
            value: assignedIp,
            ttl: 600,
            source: 'DHCP-DDNS',
          },
        ],
      };
    });
  }, []);

  /**
   * Remove PC's dynamic DHCP DNS record when IP is released.
   */
  const removeDhcpDnsRecord = useCallback((pc) => {
    const dnsId = pc.lan === 'LAN1' ? 'DNS1' : 'DNS2';
    setDnsRecords((prev) => ({
      ...prev,
      [dnsId]: prev[dnsId].filter((r) => r.domain !== pc.fqdn),
    }));
  }, []);

  const handleRunDhcpSingle = async (pcId) => {
    const result = simulateDhcpForDevice(pcId, devices, links);
    if (!result.success) {
      appendLogs([{ tag: 'DHCP', level: 'error', message: result.error }]);
      return;
    }

    const animSeq = [
      { path: result.path, label: `DHCP DISCOVER (${pcId})`, color: '#f59e0b' },
      { path: result.reversePath, label: `DHCP OFFER: ${result.ip}`, color: '#38bdf8' },
      { path: result.path, label: `DHCP REQUEST (${result.dhcpPool})`, color: '#818cf8' },
      { path: result.reversePath, label: `DHCP ACK: ${result.ip}`, color: '#10b981' },
    ];

    await playPacketSequence(animSeq, devices, 210);

    setDevices((prev) => {
      const updatedPc = {
        ...prev[pcId],
        ip: result.ip,
        subnetMask: result.subnetMask,
        gateway: result.gateway,
        dnsServer: result.dnsServer,
        dhcpPool: result.dhcpPool,
        ipStatus: 'DHCP Leased',
        leaseTime: 86400,
      };
      syncDhcpDnsRecord(updatedPc, result.ip);
      return { ...prev, [pcId]: updatedPc };
    });

    appendLogs(
      result.doraSteps.map((s) => ({
        tag: `DHCP-${s.stage}`,
        level: 'success',
        message: s.detail,
      }))
    );
  };

  const handleRunDhcpAll = async () => {
    let workingDevices = JSON.parse(JSON.stringify(devices));
    const pcIds = Object.values(workingDevices)
      .filter((d) => d.type === 'pc')
      .map((d) => d.id);

    const newLogs = [];
    const animSeq = [];
    const leasedList = [];

    for (const pcId of pcIds) {
      if (workingDevices[pcId].ip) continue;
      const res = simulateDhcpForDevice(pcId, workingDevices, links);
      if (res.success) {
        workingDevices[pcId] = {
          ...workingDevices[pcId],
          ip: res.ip,
          subnetMask: res.subnetMask,
          gateway: res.gateway,
          dnsServer: res.dnsServer,
          dhcpPool: res.dhcpPool,
          ipStatus: 'DHCP Leased',
          leaseTime: 86400,
        };
        leasedList.push({ pc: workingDevices[pcId], ip: res.ip });
        animSeq.push(
          { path: res.path, label: `DHCP Req: ${pcId}`, color: '#f59e0b' },
          { path: res.reversePath, label: `ACK: ${res.ip} (${res.dhcpPool})`, color: '#10b981' }
        );
        newLogs.push({
          tag: 'DHCP',
          level: 'success',
          message: `Pool ${res.dhcpPool} assigned ${res.ip}/24 -> ${pcId} (GW: ${res.gateway}, DNS: ${res.dnsServer})`,
        });
      } else {
        newLogs.push({ tag: 'DHCP', level: 'error', message: res.error });
      }
    }

    if (leasedList.length === 0) {
      appendLogs([
        {
          tag: 'DHCP',
          level: 'info',
          message: 'All reachable workstations already hold active DHCP leases.',
        },
      ]);
      return;
    }

    await playPacketSequence(animSeq, workingDevices, 170);

    setDevices(workingDevices);
    leasedList.forEach(({ pc, ip }) => syncDhcpDnsRecord(pc, ip));
    appendLogs(newLogs);
  };

  const handleReleaseSingleIp = (pcId) => {
    const pc = devices[pcId];
    if (!pc || !pc.ip) return;
    const oldIp = pc.ip;
    removeDhcpDnsRecord(pc);
    setDevices((prev) => ({
      ...prev,
      [pcId]: {
        ...prev[pcId],
        ip: null,
        subnetMask: null,
        gateway: null,
        dnsServer: null,
        dhcpPool: null,
        ipStatus: 'Unassigned',
        leaseTime: 0,
      },
    }));
    appendLogs([
      {
        tag: 'DHCP',
        level: 'warn',
        message: `${pcId} released IP ${oldIp} back to Pool ${LAN_CONFIGS[pc.lan].dhcpPoolName}.`,
      },
    ]);
  };

  const handleReleaseAllIps = () => {
    const nextDevices = { ...devices };
    Object.values(nextDevices).forEach((dev) => {
      if (dev.type === 'pc' && dev.ip) {
        removeDhcpDnsRecord(dev);
        nextDevices[dev.id] = {
          ...dev,
          ip: null,
          subnetMask: null,
          gateway: null,
          dnsServer: null,
          dhcpPool: null,
          ipStatus: 'Unassigned',
          leaseTime: 0,
        };
      }
    });
    setDevices(nextDevices);
    appendLogs([
      {
        tag: 'DHCP',
        level: 'warn',
        message: 'Released all workstation IP leases across Pools P1 and P2.',
      },
    ]);
  };

  const executeDnsLookup = async (domainOverride) => {
    const domain = (domainOverride ?? dnsQueryInput).trim();
    if (!domain) return;
    if (domainOverride) setDnsQueryInput(domainOverride);

    const res = simulateDnsLookup(sourcePcId, domain, devices, links, dnsRecords);
    setLastDnsResult(res);

    if (res.animations && res.animations.length > 0) {
      await playPacketSequence(res.animations, devices, 260);
    }

    if (res.success) {
      appendLogs([
        {
          tag: 'DNS',
          level: 'success',
          message: `[${res.txId}] ${sourcePcId} queried "${res.domain}" -> ${res.resolvedIp} via ${res.primaryDnsId}${
            res.forwardedTo ? ` -> ${res.forwardedTo}` : ''
          } (${res.responsePacket.rttMs} ms)`,
        },
      ]);
    } else {
      appendLogs([
        {
          tag: 'DNS',
          level: 'error',
          message: `[${res.txId}] ${sourcePcId} lookup "${domain}" failed: ${res.error}`,
        },
      ]);
    }
  };

  const handleRunPing = async () => {
    const target = pingTargetInput.trim();
    if (!target) return;

    const res = simulatePing(sourcePcId, target, devices, links, dnsRecords);
    setLastPingResult(res);
    if (res.dnsLookup) {
      setLastDnsResult(res.dnsLookup);
    }

    if (res.animations && res.animations.length > 0) {
      await playPacketSequence(res.animations, devices, 240);
    }

    if (res.success) {
      appendLogs([
        {
          tag: 'PING',
          level: 'success',
          message: `Ping ${sourcePcId} (${res.sourceIp}) -> ${res.targetLabel}: 4/4 replies, avg RTT=${res.avgRtt}ms, TTL=${res.ttl} [Path: ${res.path.join(' -> ')}]`,
        },
      ]);
    } else {
      appendLogs([
        {
          tag: 'PING',
          level: 'error',
          message: `Ping ${sourcePcId} -> ${target} failed: ${res.error}`,
        },
      ]);
    }
  };

  const handleToggleLink = (linkId) => {
    setLinks((prev) =>
      prev.map((l) => {
        if (l.id !== linkId) return l;
        const nextUp = !l.up;
        appendLogs([
          {
            tag: 'LINK',
            level: nextUp ? 'success' : 'warn',
            message: `Link ${l.id} (${l.from} <-> ${l.to}) set to ${nextUp ? 'UP' : 'DOWN'}.`,
          },
        ]);
        return { ...l, up: nextUp };
      })
    );
  };

  const handleToggleDevicePower = (devId) => {
    setDevices((prev) => {
      const target = prev[devId];
      const nextOnline = !target.online;
      appendLogs([
        {
          tag: 'DEVICE',
          level: nextOnline ? 'success' : 'warn',
          message: `${target.name} (${devId}) is now ${nextOnline ? 'ONLINE' : 'OFFLINE'}.`,
        },
      ]);
      return {
        ...prev,
        [devId]: { ...target, online: nextOnline },
      };
    });
  };

  const handleToggleRouterInterface = (ifKey) => {
    setDevices((prev) => {
      const iface = prev.R1.interfaces[ifKey];
      const nextUp = !iface.up;
      appendLogs([
        {
          tag: 'ROUTER',
          level: nextUp ? 'success' : 'warn',
          message: `Router R1 interface ${iface.name} (${iface.ip}) set to ${nextUp ? 'UP' : 'DOWN'}.`,
        },
      ]);
      return {
        ...prev,
        R1: {
          ...prev.R1,
          interfaces: {
            ...prev.R1.interfaces,
            [ifKey]: { ...iface, up: nextUp },
          },
        },
      };
    });
  };

  const handleToggleDhcpService = () => {
    setDevices((prev) => {
      const next = !prev.R1.dhcpServiceEnabled;
      appendLogs([
        {
          tag: 'DHCP',
          level: next ? 'success' : 'warn',
          message: `Router R1 DHCP Server (Pools P1 & P2) ${next ? 'ENABLED' : 'DISABLED'}.`,
        },
      ]);
      return { ...prev, R1: { ...prev.R1, dhcpServiceEnabled: next } };
    });
  };

  const handleToggleDnsForwarding = (dnsId) => {
    setDevices((prev) => {
      const next = !prev[dnsId].forwardingEnabled;
      appendLogs([
        {
          tag: 'DNS',
          level: 'info',
          message: `${dnsId} cross-LAN forwarding set to ${next ? 'ON' : 'OFF'}.`,
        },
      ]);
      return { ...prev, [dnsId]: { ...prev[dnsId], forwardingEnabled: next } };
    });
  };

  const handleAddDnsRecord = (serverId, record) => {
    setDnsRecords((prev) => ({
      ...prev,
      [serverId]: [
        ...prev[serverId],
        {
          id: `custom-${Date.now()}`,
          ...record,
          source: 'Custom',
        },
      ],
    }));
    appendLogs([
      {
        tag: 'DNS-ZONE',
        level: 'info',
        message: `Added ${record.type} record on ${serverId}: ${record.domain} -> ${record.value}`,
      },
    ]);
  };

  const handleDeleteDnsRecord = (serverId, recordId) => {
    setDnsRecords((prev) => ({
      ...prev,
      [serverId]: prev[serverId].filter((r) => r.id !== recordId),
    }));
  };

  const handleResetAll = () => {
    animCancelRef.current = true;
    setDevices(cloneInitialDevices());
    setLinks(cloneInitialLinks());
    setDnsRecords(cloneInitialDns());
    setSelectedDeviceId('PC1');
    setSourcePcId('PC1');
    setLastDnsResult(null);
    setLastPingResult(null);
    setActivePacket(null);
    setHighlightedPath([]);
    setIsAnimating(false);
    appendLogs([
      {
        tag: 'SYSTEM',
        level: 'info',
        message: 'Network simulation reset to default configuration.',
      },
    ]);
  };

  // Compute live network health summary metrics
  const pcs = Object.values(devices).filter((d) => d.type === 'pc');
  const assignedCount = pcs.filter((p) => Boolean(p.ip)).length;
  const r1 = devices.R1;
  const r1Sw1Up = links.find((l) => l.id === 'R1-SW1')?.up;
  const r1Sw2Up = links.find((l) => l.id === 'R1-SW2')?.up;
  const lan1Healthy = r1.online && r1.interfaces.gig0_0.up && devices.SW1.online && r1Sw1Up;
  const lan2Healthy = r1.online && r1.interfaces.gig0_1.up && devices.SW2.online && r1Sw2Up;
  const interLanRouting = lan1Healthy && lan2Healthy;

  return (
    <div className="app-shell">
      {/* Top Navbar */}
      <header className="top-header">
        <div className="brand-block">
          <div className="brand-icon">
            <Network size={24} />
          </div>
          <div>
            <h1>DNS CONNECTIVITY PROJECT</h1>
            <p className="brand-subtitle">
              Interactive Dual-LAN Simulation &bull; DHCP (Pools P1 &amp; P2) &bull; DNS Resolution &amp; ICMP Ping
            </p>
          </div>
        </div>

        <div className="header-actions">
          <button type="button" className="btn btn-secondary" onClick={handleResetAll}>
            <RotateCcw size={15} />
            Reset Topology
          </button>
        </div>
      </header>

      {/* Network Status Summary Strip */}
      <section className="status-strip">
        <div className="stat-card">
          <div className="stat-icon cyan">
            <Wifi size={18} />
          </div>
          <div>
            <div className="stat-label">LAN 1 (10.0.0.0/24)</div>
            <div className="stat-value">
              <span className={`dot-inline ${lan1Healthy ? 'up' : 'down'}`} />
              {lan1Healthy ? 'Operational' : 'Degraded'} &bull; Pool P1
            </div>
            <div className="stat-meta">GW 10.0.0.1 &bull; DNS 10.0.0.100</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon indigo">
            <Wifi size={18} />
          </div>
          <div>
            <div className="stat-label">LAN 2 (20.0.0.0/24)</div>
            <div className="stat-value">
              <span className={`dot-inline ${lan2Healthy ? 'up' : 'down'}`} />
              {lan2Healthy ? 'Operational' : 'Degraded'} &bull; Pool P2
            </div>
            <div className="stat-meta">GW 20.0.0.1 &bull; DNS 20.0.0.100</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon emerald">
            <Activity size={18} />
          </div>
          <div>
            <div className="stat-label">Inter-LAN Routing (R1)</div>
            <div className="stat-value">
              <span className={`dot-inline ${interLanRouting ? 'up' : 'down'}`} />
              {interLanRouting ? 'Connected' : 'Disconnected'}
            </div>
            <div className="stat-meta">
              Gig0/0 ({r1.interfaces.gig0_0.up ? 'UP' : 'DOWN'}) &harr; Gig0/1 ({r1.interfaces.gig0_1.up ? 'UP' : 'DOWN'})
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon teal">
            <Server size={18} />
          </div>
          <div>
            <div className="stat-label">DHCP &amp; DNS Health</div>
            <div className="stat-value">
              {assignedCount}/{pcs.length} PCs Leased
            </div>
            <div className="stat-meta">
              DNS1: {devices.DNS1.online ? 'UP' : 'DOWN'} &bull; DNS2: {devices.DNS2.online ? 'UP' : 'DOWN'}
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Layout */}
      <main className="dashboard-main">
        {/* Topology + Device Inspector */}
        <section className="top-workspace">
          <NetworkTopology
            devices={devices}
            links={links}
            selectedDeviceId={selectedDeviceId}
            sourcePcId={sourcePcId}
            activePacket={activePacket}
            highlightedPath={highlightedPath}
            onSelectDevice={setSelectedDeviceId}
            onToggleLink={handleToggleLink}
          />

          <DeviceInspector
            device={devices[selectedDeviceId]}
            sourcePcId={sourcePcId}
            onToggleDevicePower={handleToggleDevicePower}
            onToggleRouterInterface={handleToggleRouterInterface}
            onToggleDhcpService={handleToggleDhcpService}
            onToggleDnsForwarding={handleToggleDnsForwarding}
            onRunDhcpSingle={handleRunDhcpSingle}
            onReleaseSingleIp={handleReleaseSingleIp}
            onSetSourcePc={setSourcePcId}
            isAnimating={isAnimating}
          />
        </section>

        {/* Interactive Controls */}
        <ControlCenter
          devices={devices}
          sourcePcId={sourcePcId}
          onChangeSourcePc={(id) => {
            setSourcePcId(id);
            setSelectedDeviceId(id);
          }}
          dnsQueryInput={dnsQueryInput}
          onChangeDnsQuery={setDnsQueryInput}
          pingTargetInput={pingTargetInput}
          onChangePingTarget={setPingTargetInput}
          onRunDhcpSingle={handleRunDhcpSingle}
          onRunDhcpAll={handleRunDhcpAll}
          onReleaseAllIps={handleReleaseAllIps}
          onRunDnsLookup={() => executeDnsLookup()}
          onRunPing={handleRunPing}
          isAnimating={isAnimating}
        />

        {/* Ping Connectivity Test Result Card (shown whenever a Ping has been executed) */}
        {lastPingResult && (
          <section className={`panel-card ping-result-card ${lastPingResult.success ? 'ok' : 'fail'}`}>
            <div className="panel-title-row">
              <div className="panel-title-group">
                {lastPingResult.success ? (
                  <CheckCircle2 size={19} className="icon-emerald" />
                ) : (
                  <ShieldAlert size={19} className="icon-rose" />
                )}
                <h3>
                  Ping Connectivity Report: {sourcePcId} &rarr; {lastPingResult.targetLabel || pingTargetInput}
                </h3>
              </div>
              {lastPingResult.success && (
                <span className="status-pill pill-success">
                  0% Packet Loss &bull; Avg RTT {lastPingResult.avgRtt} ms &bull; Path: {lastPingResult.path.join(' → ')}
                </span>
              )}
            </div>

            {!lastPingResult.success ? (
              <div className="ping-error-box mono">{lastPingResult.error}</div>
            ) : (
              <div className="ping-packets-grid mono">
                {lastPingResult.icmpPackets.map((pkt) => (
                  <div key={pkt.seq} className="ping-reply-line">
                    <span className="seq-tag">ICMP #{pkt.seq}</span>
                    <span>{pkt.detail}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* DNS Request & Response Inspector + DNS Server Records */}
        <DnsInspectorPanel
          lastDnsResult={lastDnsResult}
          dnsRecords={dnsRecords}
          onAddDnsRecord={handleAddDnsRecord}
          onDeleteDnsRecord={handleDeleteDnsRecord}
          onQuickLookup={(dom) => executeDnsLookup(dom)}
        />

        {/* IP Address Table, Console Logs, and Link Status */}
        <IpTableAndLogs
          devices={devices}
          links={links}
          logs={logs}
          onClearLogs={() => setLogs([])}
          onRunDhcpSingle={handleRunDhcpSingle}
          onReleaseSingleIp={handleReleaseSingleIp}
          onToggleLink={handleToggleLink}
          onSelectDevice={setSelectedDeviceId}
          isAnimating={isAnimating}
        />
      </main>
    </div>
  );
}
