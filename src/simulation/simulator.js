import { LAN_CONFIGS } from './networkConfig';

/**
 * Generates a realistic 16-bit hex DNS Transaction ID.
 */
export function createTxId() {
  return '0x' + Math.floor(Math.random() * 0xffff).toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Returns current time formatted as HH:MM:SS.mmm
 */
export function formatTimestamp() {
  const now = new Date();
  return now.toTimeString().slice(0, 8) + '.' + String(now.getMilliseconds()).padStart(3, '0');
}

/**
 * Checks if a node and its required router interface (when traversing R1) are operational.
 */
function canTraverseNode(node, prevId, nextId, devices) {
  if (!node || !node.online) return false;
  if (node.id === 'R1' && prevId && nextId) {
    const prevLan = devices[prevId]?.lan;
    const nextLan = devices[nextId]?.lan;
    if (prevLan === 'LAN1' && !node.interfaces.gig0_0.up) return false;
    if (prevLan === 'LAN2' && !node.interfaces.gig0_1.up) return false;
    if (nextLan === 'LAN1' && !node.interfaces.gig0_0.up) return false;
    if (nextLan === 'LAN2' && !node.interfaces.gig0_1.up) return false;
  }
  return true;
}

/**
 * Computes shortest valid network path (array of device IDs) between sourceId and targetId.
 * Returns { reachable: boolean, path: string[], reason?: string, linkIds: string[] }
 */
export function findNetworkPath(sourceId, targetId, devices, links) {
  if (sourceId === targetId) {
    return { reachable: true, path: [sourceId], linkIds: [] };
  }
  const src = devices[sourceId];
  const dst = devices[targetId];
  if (!src?.online) {
    return { reachable: false, path: [], linkIds: [], reason: `${sourceId} is powered off or offline.` };
  }
  if (!dst?.online) {
    return { reachable: false, path: [], linkIds: [], reason: `Destination ${targetId} is powered off or offline.` };
  }

  const adj = {};
  for (const link of links) {
    if (!link.up) continue;
    if (!adj[link.from]) adj[link.from] = [];
    if (!adj[link.to]) adj[link.to] = [];
    adj[link.from].push({ to: link.to, linkId: link.id });
    adj[link.to].push({ to: link.from, linkId: link.id });
  }

  const queue = [[sourceId]];
  const visited = new Set([sourceId]);

  while (queue.length > 0) {
    const path = queue.shift();
    const curr = path[path.length - 1];
    const prev = path.length > 1 ? path[path.length - 2] : null;

    if (curr === targetId) {
      const linkIds = [];
      for (let i = 0; i < path.length - 1; i++) {
        const a = path[i];
        const b = path[i + 1];
        const found = links.find((l) => (l.from === a && l.to === b) || (l.from === b && l.to === a));
        if (found) linkIds.push(found.id);
      }
      return { reachable: true, path, linkIds };
    }

    const neighbors = adj[curr] || [];
    for (const edge of neighbors) {
      if (visited.has(edge.to)) continue;
      if (curr === 'R1' && !canTraverseNode(devices.R1, prev, edge.to, devices)) {
        continue;
      }
      if (!devices[edge.to]?.online) continue;
      visited.add(edge.to);
      queue.push([...path, edge.to]);
    }
  }

  // Provide an accurate diagnostic reason
  const r1 = devices.R1;
  if (src.lan !== dst.lan) {
    if (!r1.online) return { reachable: false, path: [], linkIds: [], reason: 'Central Router (R1) is offline.' };
    if (!r1.interfaces.gig0_0.up) return { reachable: false, path: [], linkIds: [], reason: 'Router interface Gig0/0 (10.0.0.1) is DOWN.' };
    if (!r1.interfaces.gig0_1.up) return { reachable: false, path: [], linkIds: [], reason: 'Router interface Gig0/1 (20.0.0.1) is DOWN.' };
  }
  return {
    reachable: false,
    path: [],
    linkIds: [],
    reason: `No active physical link path between ${sourceId} and ${targetId}.`,
  };
}

/**
 * Finds the next available IP in the DHCP pool (P1 for LAN1, P2 for LAN2).
 */
export function allocateNextDhcpIp(lanId, devices) {
  const cfg = LAN_CONFIGS[lanId];
  const prefix = lanId === 'LAN1' ? '10.0.0.' : '20.0.0.';
  const usedIps = new Set(
    Object.values(devices)
      .map((d) => d.ip)
      .filter(Boolean)
  );
  for (let host = cfg.dhcpRangeStart; host <= cfg.dhcpRangeEnd; host++) {
    const candidate = `${prefix}${host}`;
    if (!usedIps.has(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Simulates DHCP DORA process for a single PC.
 */
export function simulateDhcpForDevice(pcId, devices, links) {
  const pc = devices[pcId];
  if (!pc || pc.type !== 'pc') {
    return { success: false, error: 'Target must be a workstation PC.' };
  }
  const lanCfg = LAN_CONFIGS[pc.lan];
  const pathCheck = findNetworkPath(pcId, 'R1', devices, links);

  if (!pathCheck.reachable) {
    return {
      success: false,
      error: `DHCP DISCOVER failed for ${pc.shortName}: ${pathCheck.reason}`,
      path: [],
      doraSteps: [
        { stage: 'DISCOVER', direction: 'out', detail: `${pc.shortName} (${pc.mac}) broadcasts DHCPDISCOVER on ${lanCfg.network}` },
        { stage: 'FAILED', direction: 'err', detail: `Unable to reach DHCP Server on R1 (${lanCfg.gateway}): ${pathCheck.reason}` },
      ],
    };
  }

  if (!devices.R1.dhcpServiceEnabled) {
    return {
      success: false,
      error: `DHCP Service on Router R1 is currently disabled (Pool ${lanCfg.dhcpPoolName} inactive).`,
      path: pathCheck.path,
      doraSteps: [
        { stage: 'DISCOVER', direction: 'out', detail: `${pc.shortName} broadcasts DHCPDISCOVER` },
        { stage: 'FAILED', direction: 'err', detail: `R1 DHCP service disabled for Pool ${lanCfg.dhcpPoolName}` },
      ],
    };
  }

  // Reuse existing IP if renewing, else allocate next available IP
  const assignedIp = pc.ip || allocateNextDhcpIp(pc.lan, devices);
  if (!assignedIp) {
    return {
      success: false,
      error: `DHCP Pool ${lanCfg.dhcpPoolName} exhausted! No free IP addresses left.`,
      path: pathCheck.path,
    };
  }

  const doraSteps = [
    {
      stage: 'DISCOVER',
      from: pc.shortName,
      to: 'Broadcast (255.255.255.255)',
      detail: `${pc.shortName} [${pc.mac}] sends DHCPDISCOVER -> 0.0.0.0:68 to 255.255.255.255:67`,
    },
    {
      stage: 'OFFER',
      from: `R1 (${lanCfg.gateway})`,
      to: pc.shortName,
      detail: `R1 Pool ${lanCfg.dhcpPoolName} sends DHCPOFFER: IP ${assignedIp}, Mask ${lanCfg.subnetMask}, GW ${lanCfg.gateway}, DNS ${lanCfg.dnsServer}`,
    },
    {
      stage: 'REQUEST',
      from: pc.shortName,
      to: `R1 (${lanCfg.gateway})`,
      detail: `${pc.shortName} sends DHCPREQUEST accepting ${assignedIp} from Pool ${lanCfg.dhcpPoolName}`,
    },
    {
      stage: 'ACK',
      from: `R1 (${lanCfg.gateway})`,
      to: pc.shortName,
      detail: `R1 sends DHCPACK: Lease committed for ${assignedIp}${lanCfg.cidr} (86400s)`,
    },
  ];

  return {
    success: true,
    pcId,
    ip: assignedIp,
    subnetMask: lanCfg.subnetMask,
    gateway: lanCfg.gateway,
    dnsServer: lanCfg.dnsServer,
    dhcpPool: lanCfg.dhcpPoolName,
    path: pathCheck.path,
    reversePath: [...pathCheck.path].reverse(),
    doraSteps,
  };
}

/**
 * Resolves a record inside a single DNS server's zone table (supports CNAME chaining).
 */
function lookupInZone(domain, records, depth = 0) {
  if (depth > 4) return null;
  const normalized = domain.trim().toLowerCase();
  const exact = records.find((r) => r.domain.toLowerCase() === normalized);
  if (!exact) return null;
  if (exact.type === 'CNAME') {
    const target = lookupInZone(exact.value, records, depth + 1);
    return {
      resolvedIp: target ? target.resolvedIp : null,
      chain: [exact, ...(target ? target.chain : [])],
    };
  }
  return {
    resolvedIp: exact.value,
    chain: [exact],
  };
}

/**
 * Simulates a full DNS lookup from sourcePcId for domainName.
 * Returns structured DNS Request & Response packets, hops, and status.
 */
export function simulateDnsLookup(sourcePcId, domainName, devices, links, dnsRecords) {
  const pc = devices[sourcePcId];
  const cleanDomain = domainName.trim().toLowerCase();
  const txId = createTxId();
  const timestamp = formatTimestamp();

  if (!pc || pc.type !== 'pc') {
    return { success: false, error: 'Select a valid workstation PC to initiate DNS lookup.', txId, timestamp };
  }

  if (!pc.ip) {
    return {
      success: false,
      txId,
      timestamp,
      domain: cleanDomain,
      sourcePcId,
      error: `${pc.shortName} has no IP address assigned! Run DHCP (Pool ${LAN_CONFIGS[pc.lan].dhcpPoolName}) first.`,
      requestPacket: null,
      responsePacket: {
        txId,
        rcode: 'CLIENT_NO_IP',
        statusText: 'Local Interface Unconfigured (0.0.0.0)',
      },
      animations: [],
    };
  }

  const primaryDnsId = pc.lan === 'LAN1' ? 'DNS1' : 'DNS2';
  const secondaryDnsId = pc.lan === 'LAN1' ? 'DNS2' : 'DNS1';
  const primaryDns = devices[primaryDnsId];
  const secondaryDns = devices[secondaryDnsId];

  const requestPacket = {
    txId,
    timestamp,
    protocol: 'UDP',
    srcIp: pc.ip,
    srcPort: 49152 + Math.floor(Math.random() * 10000),
    dstIp: primaryDns.ip,
    dstPort: 53,
    flags: { QR: 0, Opcode: 'QUERY', RD: 1, RA: 0 },
    question: { name: cleanDomain, type: 'A', class: 'IN' },
  };

  const toPrimary = findNetworkPath(sourcePcId, primaryDnsId, devices, links);
  if (!toPrimary.reachable) {
    return {
      success: false,
      txId,
      timestamp,
      domain: cleanDomain,
      sourcePcId,
      primaryDnsId,
      error: `DNS Query Timeout: Cannot reach ${primaryDnsId} (${primaryDns.ip}) — ${toPrimary.reason}`,
      requestPacket,
      responsePacket: {
        txId,
        timestamp: formatTimestamp(),
        srcIp: primaryDns.ip,
        dstIp: pc.ip,
        rcode: 'TIMEOUT',
        statusText: 'Request Timed Out (DNS Server Unreachable)',
        answers: [],
        rttMs: 2000,
      },
      animations: [],
    };
  }

  // Check primary DNS zone first
  const localMatch = lookupInZone(cleanDomain, dnsRecords[primaryDnsId] || []);
  if (localMatch && localMatch.resolvedIp) {
    const rttMs = +(1.2 + Math.random() * 2.1).toFixed(2);
    return {
      success: true,
      txId,
      timestamp,
      domain: cleanDomain,
      resolvedIp: localMatch.resolvedIp,
      sourcePcId,
      primaryDnsId,
      forwardedTo: null,
      requestPacket,
      responsePacket: {
        txId,
        timestamp: formatTimestamp(),
        protocol: 'UDP',
        srcIp: primaryDns.ip,
        srcPort: 53,
        dstIp: pc.ip,
        dstPort: requestPacket.srcPort,
        flags: { QR: 1, Opcode: 'QUERY', AA: 1, RD: 1, RA: 1 },
        rcode: 'NOERROR',
        statusText: 'Authoritative Answer (Local Zone)',
        answers: localMatch.chain.map((rec) => ({
          name: rec.domain,
          type: rec.type,
          class: 'IN',
          ttl: rec.ttl,
          rdata: rec.value,
        })),
        rttMs,
      },
      animations: [
        { path: toPrimary.path, label: `DNS Query: ${cleanDomain}`, color: '#38bdf8' },
        { path: [...toPrimary.path].reverse(), label: `DNS Resp: ${localMatch.resolvedIp}`, color: '#10b981' },
      ],
    };
  }

  // Try forwarding from primaryDns -> secondaryDns if forwarding is enabled
  if (primaryDns.forwardingEnabled) {
    const forwardPath = findNetworkPath(primaryDnsId, secondaryDnsId, devices, links);
    if (forwardPath.reachable) {
      const remoteMatch = lookupInZone(cleanDomain, dnsRecords[secondaryDnsId] || []);
      if (remoteMatch && remoteMatch.resolvedIp) {
        const rttMs = +(4.5 + Math.random() * 4.2).toFixed(2);
        return {
          success: true,
          txId,
          timestamp,
          domain: cleanDomain,
          resolvedIp: remoteMatch.resolvedIp,
          sourcePcId,
          primaryDnsId,
          forwardedTo: secondaryDnsId,
          requestPacket,
          responsePacket: {
            txId,
            timestamp: formatTimestamp(),
            protocol: 'UDP',
            srcIp: primaryDns.ip,
            srcPort: 53,
            dstIp: pc.ip,
            dstPort: requestPacket.srcPort,
            flags: { QR: 1, Opcode: 'QUERY', AA: 0, RD: 1, RA: 1 },
            rcode: 'NOERROR',
            statusText: `Recursive Forward via R1 -> ${secondaryDnsId} (${secondaryDns.ip})`,
            answers: remoteMatch.chain.map((rec) => ({
              name: rec.domain,
              type: rec.type,
              class: 'IN',
              ttl: rec.ttl,
              rdata: rec.value,
            })),
            rttMs,
          },
          animations: [
            { path: toPrimary.path, label: `DNS Query: ${cleanDomain}`, color: '#38bdf8' },
            { path: forwardPath.path, label: `Forward -> ${secondaryDnsId}`, color: '#818cf8' },
            { path: [...forwardPath.path].reverse(), label: `Answer: ${remoteMatch.resolvedIp}`, color: '#a78bfa' },
            { path: [...toPrimary.path].reverse(), label: `DNS Resp: ${remoteMatch.resolvedIp}`, color: '#10b981' },
          ],
        };
      }
    } else {
      // Check if domain exists on secondary DNS, so we can report accurate forwarding failure
      const remoteExists = lookupInZone(cleanDomain, dnsRecords[secondaryDnsId] || []);
      if (remoteExists) {
        return {
          success: false,
          txId,
          timestamp,
          domain: cleanDomain,
          sourcePcId,
          primaryDnsId,
          forwardedTo: secondaryDnsId,
          error: `${primaryDnsId} attempted to forward query to ${secondaryDnsId} (${secondaryDns.ip}), but cross-LAN path failed: ${forwardPath.reason}`,
          requestPacket,
          responsePacket: {
            txId,
            timestamp: formatTimestamp(),
            srcIp: primaryDns.ip,
            dstIp: pc.ip,
            flags: { QR: 1, Opcode: 'QUERY', AA: 0, RD: 1, RA: 1 },
            rcode: 'SERVFAIL',
            statusText: `SERVFAIL (Forwarder ${secondaryDnsId} Unreachable)`,
            answers: [],
            rttMs: 1200,
          },
          animations: [
            { path: toPrimary.path, label: `DNS Query: ${cleanDomain}`, color: '#38bdf8' },
            { path: [...toPrimary.path].reverse(), label: `SERVFAIL`, color: '#f43f5e' },
          ],
        };
      }
    }
  }

  // Otherwise NXDOMAIN
  const rttMs = +(1.8 + Math.random() * 2.0).toFixed(2);
  return {
    success: false,
    txId,
    timestamp,
    domain: cleanDomain,
    sourcePcId,
    primaryDnsId,
    error: `Non-existent domain (NXDOMAIN): "${cleanDomain}" was not found on ${primaryDnsId} or ${secondaryDnsId}.`,
    requestPacket,
    responsePacket: {
      txId,
      timestamp: formatTimestamp(),
      protocol: 'UDP',
      srcIp: primaryDns.ip,
      srcPort: 53,
      dstIp: pc.ip,
      dstPort: requestPacket.srcPort,
      flags: { QR: 1, Opcode: 'QUERY', AA: 1, RD: 1, RA: 1 },
      rcode: 'NXDOMAIN',
      statusText: 'Name Error — Domain Not Found (RCODE 3)',
      answers: [],
      rttMs,
    },
    animations: [
      { path: toPrimary.path, label: `DNS Query: ${cleanDomain}`, color: '#38bdf8' },
      { path: [...toPrimary.path].reverse(), label: `NXDOMAIN`, color: '#f43f5e' },
    ],
  };
}

/**
 * Resolves a target input (IP address or domain name) to a device ID if one exists.
 */
export function findDeviceByIp(ip, devices) {
  const clean = ip.trim();
  for (const dev of Object.values(devices)) {
    if (dev.ip === clean) return dev;
    if (dev.type === 'router') {
      if (dev.interfaces.gig0_0.ip === clean || dev.interfaces.gig0_1.ip === clean) {
        return dev;
      }
    }
  }
  return null;
}

/**
 * Simulates an ICMP Ping from sourcePcId to targetInput (IP or domain name).
 */
export function simulatePing(sourcePcId, targetInput, devices, links, dnsRecords) {
  const srcPc = devices[sourcePcId];
  const cleanTarget = targetInput.trim();
  const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(cleanTarget);

  if (!srcPc || srcPc.type !== 'pc') {
    return { success: false, error: 'Please select a source PC.' };
  }

  if (!srcPc.ip) {
    return {
      success: false,
      error: `Ping failed: ${srcPc.shortName} has no IP address. Assign an IP via DHCP Pool ${LAN_CONFIGS[srcPc.lan].dhcpPoolName} first.`,
      dnsLookup: null,
      icmpPackets: [],
      animations: [],
    };
  }

  let resolvedIp = cleanTarget;
  let dnsLookup = null;
  const animations = [];

  if (!isIp) {
    dnsLookup = simulateDnsLookup(sourcePcId, cleanTarget, devices, links, dnsRecords);
    if (!dnsLookup.success) {
      return {
        success: false,
        error: `Ping request could not find host "${cleanTarget}". (${dnsLookup.error})`,
        dnsLookup,
        icmpPackets: [],
        animations: dnsLookup.animations || [],
      };
    }
    resolvedIp = dnsLookup.resolvedIp;
    animations.push(...dnsLookup.animations);
  }

  const targetDevice = findDeviceByIp(resolvedIp, devices);
  if (!targetDevice) {
    return {
      success: false,
      resolvedIp,
      dnsLookup,
      error: `Request timed out. Host ${resolvedIp} does not exist on LAN 1 (10.0.0.0/24) or LAN 2 (20.0.0.0/24).`,
      icmpPackets: [
        { seq: 1, status: 'timeout', detail: `Request timed out.` },
        { seq: 2, status: 'timeout', detail: `Request timed out.` },
        { seq: 3, status: 'timeout', detail: `Request timed out.` },
        { seq: 4, status: 'timeout', detail: `Request timed out.` },
      ],
      animations,
    };
  }

  const pathCheck = findNetworkPath(sourcePcId, targetDevice.id, devices, links);
  if (!pathCheck.reachable) {
    return {
      success: false,
      resolvedIp,
      targetDeviceId: targetDevice.id,
      dnsLookup,
      error: `Destination host unreachable (${resolvedIp}): ${pathCheck.reason}`,
      icmpPackets: [
        { seq: 1, status: 'unreachable', detail: `Reply from ${srcPc.gateway}: Destination host unreachable.` },
        { seq: 2, status: 'unreachable', detail: `Reply from ${srcPc.gateway}: Destination host unreachable.` },
        { seq: 3, status: 'unreachable', detail: `Reply from ${srcPc.gateway}: Destination host unreachable.` },
        { seq: 4, status: 'unreachable', detail: `Reply from ${srcPc.gateway}: Destination host unreachable.` },
      ],
      animations,
    };
  }

  const crossesRouter = pathCheck.path.includes('R1') && targetDevice.id !== 'R1';
  const ttl = crossesRouter ? 127 : 128;
  const baseRtt = crossesRouter ? 3.4 : 0.9;

  const icmpPackets = [1, 2, 3, 4].map((seq) => {
    const time = +(baseRtt + Math.random() * 1.4).toFixed(2);
    return {
      seq,
      status: 'reply',
      bytes: 32,
      time,
      ttl,
      detail: `Reply from ${resolvedIp}: bytes=32 time=${time}ms TTL=${ttl}`,
    };
  });

  animations.push(
    { path: pathCheck.path, label: `ICMP Echo Req -> ${resolvedIp}`, color: '#22d3ee' },
    { path: [...pathCheck.path].reverse(), label: `ICMP Echo Reply <- ${resolvedIp}`, color: '#10b981' }
  );

  const avgRtt = +(icmpPackets.reduce((sum, p) => sum + p.time, 0) / icmpPackets.length).toFixed(2);

  return {
    success: true,
    sourceIp: srcPc.ip,
    resolvedIp,
    targetLabel: isIp ? resolvedIp : `${cleanTarget} [${resolvedIp}]`,
    targetDeviceId: targetDevice.id,
    crossesRouter,
    path: pathCheck.path,
    ttl,
    avgRtt,
    dnsLookup,
    icmpPackets,
    animations,
  };
}
