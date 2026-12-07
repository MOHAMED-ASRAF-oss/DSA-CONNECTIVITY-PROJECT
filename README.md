# DNS Connectivity Project

An interactive college mini project built with **React, JavaScript, and CSS** that simulates a dual-LAN enterprise network with automatic DHCP IP assignment, DNS resolution (including cross-LAN forwarding), and ICMP Ping connectivity testing.

## Network Configuration

- **LAN 1**
  - Network: `10.0.0.0/24` (`255.255.255.0`)
  - Router Gateway: `10.0.0.1` (`Gig0/0`)
  - DNS Server (`DNS1`): `10.0.0.100`
  - DHCP Pool Name: `P1` (`10.0.0.10` – `10.0.0.50`)

- **LAN 2**
  - Network: `20.0.0.0/24` (`255.255.255.0`)
  - Router Gateway: `20.0.0.1` (`Gig0/1`)
  - DNS Server (`DNS2`): `20.0.0.100`
  - DHCP Pool Name: `P2` (`20.0.0.10` – `20.0.0.50`)

## Features

1. **Interactive Animated Topology Diagram**: Central Router `R1`, Switches `SW1` & `SW2`, `DNS1` & `DNS2`, and 6 Workstations (`PC1`–`PC6`). Click devices to inspect/power-toggle or click cable links to simulate outages.
2. **Automatic IP Assignment (DHCP)**: Simulates DHCP DORA (`DISCOVER`, `OFFER`, `REQUEST`, `ACK`) for Pools `P1` and `P2`, and dynamically registers host FQDNs with DNS.
3. **DNS Domain Name Lookup & Packet Inspector**: Inspect UDP port 53 DNS Request & Response packets (`TxID`, `QR`, `RCODE`, `Answer` records) and add custom `A` / `CNAME` records to `DNS1` or `DNS2`.
4. **Ping Connectivity Test**: Ping any IP address or domain name across the topology with animated ICMP Echo Request/Reply packets, RTT, and TTL.

## How to Run

```bash
npm install
npm run dev
```

Then open the URL printed by Vite (typically `http://localhost:5173`) in your browser.
