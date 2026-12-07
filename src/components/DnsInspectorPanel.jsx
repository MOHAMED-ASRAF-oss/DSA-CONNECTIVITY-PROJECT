import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Database, FileCode2, Plus, Trash2, XCircle } from 'lucide-react';

export default function DnsInspectorPanel({
  lastDnsResult,
  dnsRecords,
  onAddDnsRecord,
  onDeleteDnsRecord,
  onQuickLookup,
}) {
  const [selectedServer, setSelectedServer] = useState('DNS1');
  const [newDomain, setNewDomain] = useState('');
  const [newType, setNewType] = useState('A');
  const [newValue, setNewValue] = useState('');

  const handleAddRecord = (e) => {
    e.preventDefault();
    if (!newDomain.trim() || !newValue.trim()) return;
    onAddDnsRecord(selectedServer, {
      domain: newDomain.trim().toLowerCase(),
      type: newType,
      value: newValue.trim(),
      ttl: 1800,
    });
    setNewDomain('');
    setNewValue('');
  };

  const records = dnsRecords[selectedServer] || [];

  return (
    <div className="dns-split-grid">
      {/* Left: DNS Request & Response Packet Viewer */}
      <div className="panel-card">
        <div className="panel-title-row">
          <div className="panel-title-group">
            <FileCode2 size={18} className="icon-cyan" />
            <h3>DNS Request &amp; Response Inspector</h3>
          </div>
          {lastDnsResult && (
            <span
              className={`status-pill ${
                lastDnsResult.success ? 'pill-success' : 'pill-error'
              }`}
            >
              {lastDnsResult.success ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
              {lastDnsResult.responsePacket?.rcode || 'ERROR'}
            </span>
          )}
        </div>

        {!lastDnsResult ? (
          <div className="empty-state">
            <p>
              Run any DNS Lookup or Ping by domain name to inspect the live UDP Port 53{' '}
              <strong>DNS Request</strong> and <strong>DNS Response</strong> packet structure.
            </p>
            <button
              type="button"
              className="btn btn-cyan"
              onClick={() => onQuickLookup('app.lan2.edu')}
            >
              Simulate Lookup: app.lan2.edu
            </button>
          </div>
        ) : (
          <div className="dns-packet-view">
            {/* Summary Banner */}
            <div className={`dns-summary-banner ${lastDnsResult.success ? 'ok' : 'fail'}`}>
              <div>
                <strong>{lastDnsResult.domain}</strong>
                <span className="mono"> &rarr; {lastDnsResult.resolvedIp || 'Unresolved'}</span>
              </div>
              <span className="mono">{lastDnsResult.responsePacket?.statusText}</span>
            </div>

            {/* Request Block */}
            {lastDnsResult.requestPacket && (
              <div className="packet-box">
                <div className="packet-box-header request">
                  <span>DNS REQUEST (Query &bull; QR=0)</span>
                  <span className="mono">TxID: {lastDnsResult.requestPacket.txId}</span>
                </div>
                <div className="packet-box-body mono">
                  <div>
                    <span className="pk-key">Transport:</span> {lastDnsResult.requestPacket.protocol}{' '}
                    {lastDnsResult.requestPacket.srcIp}:{lastDnsResult.requestPacket.srcPort}{' '}
                    <ArrowRight size={12} style={{ display: 'inline', verticalAlign: 'middle' }} />{' '}
                    {lastDnsResult.requestPacket.dstIp}:{lastDnsResult.requestPacket.dstPort}
                  </div>
                  <div>
                    <span className="pk-key">Flags:</span> Opcode={lastDnsResult.requestPacket.flags.Opcode}, RD=
                    {lastDnsResult.requestPacket.flags.RD} (Recursion Desired)
                  </div>
                  <div>
                    <span className="pk-key">Question:</span> {lastDnsResult.requestPacket.question.name} | Class:{' '}
                    {lastDnsResult.requestPacket.question.class} | Type:{' '}
                    {lastDnsResult.requestPacket.question.type}
                  </div>
                </div>
              </div>
            )}

            {/* Response Block */}
            {lastDnsResult.responsePacket && (
              <div className="packet-box">
                <div className="packet-box-header response">
                  <span>DNS RESPONSE (QR=1)</span>
                  <span className="mono">
                    RCODE: {lastDnsResult.responsePacket.rcode}
                    {lastDnsResult.responsePacket.rttMs ? ` (${lastDnsResult.responsePacket.rttMs} ms)` : ''}
                  </span>
                </div>
                <div className="packet-box-body mono">
                  <div>
                    <span className="pk-key">Responder:</span> {lastDnsResult.responsePacket.srcIp}:53 &rarr;{' '}
                    {lastDnsResult.responsePacket.dstIp}
                    {lastDnsResult.forwardedTo ? ` (Forwarded to ${lastDnsResult.forwardedTo})` : ''}
                  </div>
                  {lastDnsResult.responsePacket.flags && (
                    <div>
                      <span className="pk-key">Flags:</span> AA={lastDnsResult.responsePacket.flags.AA}, RD=
                      {lastDnsResult.responsePacket.flags.RD}, RA={lastDnsResult.responsePacket.flags.RA}
                    </div>
                  )}
                  <div className="answers-block">
                    <span className="pk-key">Answer Section ({lastDnsResult.responsePacket.answers?.length || 0}):</span>
                    {lastDnsResult.responsePacket.answers?.length > 0 ? (
                      <ul className="answer-list">
                        {lastDnsResult.responsePacket.answers.map((ans, idx) => (
                          <li key={idx}>
                            {ans.name} &nbsp; {ans.ttl} &nbsp; {ans.class} &nbsp;{' '}
                            <span className="text-cyan">{ans.type}</span> &nbsp;{' '}
                            <span className="text-emerald">{ans.rdata}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="text-rose">{lastDnsResult.error}</div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right: DNS Zone Records Table & Custom Editor */}
      <div className="panel-card">
        <div className="panel-title-row">
          <div className="panel-title-group">
            <Database size={18} className="icon-teal" />
            <h3>DNS Server Zone Records</h3>
          </div>
          <div className="segmented-tabs">
            <button
              type="button"
              className={selectedServer === 'DNS1' ? 'active' : ''}
              onClick={() => setSelectedServer('DNS1')}
            >
              DNS1 (10.0.0.100)
            </button>
            <button
              type="button"
              className={selectedServer === 'DNS2' ? 'active' : ''}
              onClick={() => setSelectedServer('DNS2')}
            >
              DNS2 (20.0.0.100)
            </button>
          </div>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Domain Name</th>
                <th>Type</th>
                <th>Target / IP</th>
                <th>Source</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {records.map((rec) => (
                <tr key={rec.id}>
                  <td className="mono">{rec.domain}</td>
                  <td>
                    <span className="type-badge">{rec.type}</span>
                  </td>
                  <td className="mono text-cyan">{rec.value}</td>
                  <td>
                    <span className="source-tag">{rec.source}</span>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="tiny-btn"
                        title="Test lookup for this domain"
                        onClick={() => onQuickLookup(rec.domain)}
                      >
                        Test
                      </button>
                      <button
                        type="button"
                        className="tiny-btn danger"
                        title="Delete record"
                        onClick={() => onDeleteDnsRecord(selectedServer, rec.id)}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <form className="add-record-form" onSubmit={handleAddRecord}>
          <input
            type="text"
            value={newDomain}
            onChange={(e) => setNewDomain(e.target.value)}
            placeholder={selectedServer === 'DNS1' ? 'e.g. lab.lan1.edu' : 'e.g. api.lan2.edu'}
          />
          <select value={newType} onChange={(e) => setNewType(e.target.value)}>
            <option value="A">A</option>
            <option value="CNAME">CNAME</option>
          </select>
          <input
            type="text"
            value={newValue}
            onChange={(e) => setNewValue(e.target.value)}
            placeholder={newType === 'A' ? 'IP (e.g. 10.0.0.12)' : 'Target domain'}
          />
          <button type="submit" className="btn btn-teal">
            <Plus size={14} />
            Add
          </button>
        </form>
      </div>
    </div>
  );
}
