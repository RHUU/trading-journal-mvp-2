
import React, { useState, useMemo, useEffect } from "react";

export default function App() {
  const defaultAccounts = [
    { id: "acc-USD", name: "Live USD Account", currency: "USD", startingBalance: 10000 },
    { id: "acc-ZAR", name: "Kasi Plate P&L (ZAR)", currency: "ZAR", startingBalance: 50000 },
    { id: "acc-EUR", name: "EU Account", currency: "EUR", startingBalance: 8000 },
    { id: "acc-GBP", name: "UK Prop", currency: "GBP", startingBalance: 7000 },
    { id: "acc-JPY", name: "JPY Test", currency: "JPY", startingBalance: 1000000 },
    { id: "acc-AUD", name: "AUD Test", currency: "AUD", startingBalance: 12000 },
    { id: "acc-CAD", name: "CAD Prop", currency: "CAD", startingBalance: 15000 },
    { id: "acc-NZD", name: "NZD", currency: "NZD", startingBalance: 9000 },
    { id: "acc-CHF", name: "CHF", currency: "CHF", startingBalance: 11000 },
    { id: "acc-SGD", name: "SGD", currency: "SGD", startingBalance: 6000 }
  ];

  const [accounts] = useState(defaultAccounts);
  const [activeAccountId, setActiveAccountId] = useState(accounts[0].id);

  const sampleTradesSeed = {
    "acc-USD": [
      { id: 1, symbol: "EURUSD", side: "BUY", size: 0.5, entry: 1.09, exit: 1.095, pnl: 250, time: "2025-08-01T09:15:00Z" },
      { id: 2, symbol: "GBPUSD", side: "SELL", size: 0.2, entry: 1.27, exit: 1.268, pnl: 40, time: "2025-08-02T11:30:00Z" },
      { id: 3, symbol: "USDJPY", side: "BUY", size: 1, entry: 142.5, exit: 143.1, pnl: 600, time: "2025-08-03T07:05:00Z" },
      { id: 4, symbol: "EURUSD", side: "SELL", size: 0.3, entry: 1.100, exit: 1.095, pnl: -150, time: "2025-08-04T10:00:00Z" }
    ],
    "acc-ZAR": [
      { id: 11, symbol: "USDZAR", side: "SELL", size: 1, entry: 18.45, exit: 18.30, pnl: 1500, time: "2025-08-02T10:00:00Z" },
      { id: 12, symbol: "EURZAR", side: "BUY", size: 0.2, entry: 20.5, exit: 20.7, pnl: 400, time: "2025-08-05T12:00:00Z" }
    ]
  };

  const [tradesByAccount, setTradesByAccount] = useState(() => {
    const map = {};
    accounts.forEach((a) => {
      map[a.id] = sampleTradesSeed[a.id] ? sampleTradesSeed[a.id] : [];
    });
    return map;
  });

  const [propRules, setPropRules] = useState({ max_daily_drawdown_pct: 5 });
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editorTrade, setEditorTrade] = useState(null);

  const activeAccount = useMemo(() => accounts.find((a) => a.id === activeAccountId), [activeAccountId, accounts]);
  const trades = useMemo(() => tradesByAccount[activeAccountId] || [], [tradesByAccount, activeAccountId]);

  const equitySeries = useMemo(() => {
    const base = activeAccount.startingBalance;
    const sorted = [...trades].sort((a, b) => new Date(a.time) - new Date(b.time));
    let running = base;
    const series = [{ time: null, equity: base }];
    sorted.forEach((t) => {
      running += t.pnl;
      series.push({ time: t.time, equity: running });
    });
    return series;
  }, [trades, activeAccount]);

  const drawdownPct = useMemo(() => {
    let peak = -Infinity;
    let maxDD = 0;
    equitySeries.forEach((p) => {
      peak = Math.max(peak, p.equity);
      const dd = peak - p.equity;
      const pct = peak > 0 ? (dd / peak) * 100 : 0;
      maxDD = Math.max(maxDD, pct);
    });
    return Number(maxDD.toFixed(2));
  }, [equitySeries]);

  const complianceStatus = useMemo(() => {
    const maxAllowed = propRules.max_daily_drawdown_pct;
    if (drawdownPct === 0) return { status: "OK", color: "green", reason: "No drawdown yet" };
    if (drawdownPct >= maxAllowed) return { status: "VIOLATION", color: "red", reason: `Drawdown ${drawdownPct}% ≥ allowed ${maxAllowed}%` };
    if (drawdownPct >= maxAllowed * 0.75) return { status: "WARNING", color: "yellow", reason: `Drawdown ${drawdownPct}% approaching ${maxAllowed}%` };
    return { status: "OK", color: "green", reason: `Drawdown ${drawdownPct}% within ${maxAllowed}%` };
  }, [drawdownPct, propRules]);

  function openNewTrade() {
    setEditorTrade({ symbol: "EURUSD", side: "BUY", size: 0.1, entry: 1.1, exit: 1.1, pnl: 0, time: new Date().toISOString() });
    setIsEditorOpen(true);
  }

  function saveEditorTrade(t) {
    const newTrade = { ...t, id: Date.now() };
    setTradesByAccount((prev) => ({ ...prev, [activeAccountId]: [...(prev[activeAccountId] || []), newTrade] }));
    setIsEditorOpen(false);
  }

  const heatmap = useMemo(() => {
    const map = {};
    trades.forEach((t) => {
      const dt = new Date(t.time);
      const hour = dt.getUTCHours();
      const key = `${t.symbol}|${hour}`;
      map[key] = (map[key] || 0) + t.pnl;
    });
    const symbols = Array.from(new Set(trades.map((t) => t.symbol))).slice(0, 8);
    const rows = symbols.map((s) => {
      const row = { symbol: s };
      for (let h = 0; h < 24; h++) row[h] = map[`${s}|${h}`] || 0;
      return row;
    });
    return rows;
  }, [trades]);

  function EquitySVG({ data = [], width = 520, height = 160 }) {
    if (!data.length) return <div className="text-sm text-[#94a3b8]">No equity data</div>;
    const min = Math.min(...data.map((p) => p.equity));
    const max = Math.max(...data.map((p) => p.equity));
    const pad = 8;
    const xStep = (width - pad * 2) / Math.max(1, data.length - 1);
    const yScale = (val) => {
      if (max === min) return height / 2;
      return ((max - val) / (max - min)) * (height - pad * 2) + pad;
    };
    const points = data.map((p, i) => `${pad + i * xStep},${yScale(p.equity)}`).join(" ");
    return (
      <svg width={width} height={height} className="bg-white/5 rounded">
        <polyline fill="none" stroke="#60a5fa" strokeWidth="2" points={points} />
        {data.map((p, i) => (
          <circle key={i} cx={pad + i * xStep} cy={yScale(p.equity)} r={2} fill="#60a5fa" />
        ))}
      </svg>
    );
  }

  return (
    <div style={{fontFamily: 'Inter, system-ui, -apple-system, Segoe UI, Roboto, Arial'}} className="min-h-screen bg-[#0f1724] text-white p-6">
      <div className="max-w-6xl mx-auto">
        <header className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold">Kasi Trader — Journal MVP</h1>
            <p className="text-sm text-[#94a3b8]">Multi-account · Prop-firm compliance · Multi-currency</p>
          </div>
          <div className="flex items-center gap-3">
            <select value={activeAccountId} onChange={(e) => setActiveAccountId(e.target.value)} className="bg-[#0b1220] px-3 py-2 rounded text-sm">
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>{`${a.name} — ${a.currency}`}</option>
              ))}
            </select>
            <button onClick={openNewTrade} style={{background:'#4f46e5'}} className="px-4 py-2 rounded text-sm">New Trade</button>
          </div>
        </header>

        <main className="grid grid-cols-12 gap-6">
          <section className="col-span-8 bg-[#071029] p-4 rounded">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-semibold">Dashboard — {activeAccount.name}</h2>
                <p className="text-sm text-[#94a3b8]">Starting: {activeAccount.startingBalance.toLocaleString()} {activeAccount.currency}</p>
              </div>
              <div className="text-right">
                <div className="text-sm text-[#94a3b8]">Compliance</div>
                <div className={`px-3 py-1 rounded font-semibold`} style={{background: complianceStatus.color === 'green' ? '#065f46' : complianceStatus.color === 'yellow' ? '#b45309' : '#b91c1c'}}>{complianceStatus.status}</div>
                <div className="text-xs text-[#94a3b8] mt-1">{complianceStatus.reason}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="p-3 bg-[#031026] rounded">
                <h3 className="text-sm text-[#94a3b8] mb-2">Equity Curve</h3>
                <EquitySVG data={equitySeries} width={520} height={160} />
              </div>

              <div className="p-3 bg-[#031026] rounded">
                <h3 className="text-sm text-[#94a3b8] mb-2">Quick Stats</h3>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="p-2 bg-[#051227] rounded">
                    <div className="text-xs text-[#94a3b8]">P&L (since start)</div>
                    <div className="text-lg font-semibold">{(equitySeries.at(-1).equity - activeAccount.startingBalance).toLocaleString()} {activeAccount.currency}</div>
                  </div>
                  <div className="p-2 bg-[#051227] rounded">
                    <div className="text-xs text-[#94a3b8]">Max Drawdown</div>
                    <div className="text-lg font-semibold">{drawdownPct}%</div>
                  </div>
                  <div className="p-2 bg-[#051227] rounded">
                    <div className="text-xs text-[#94a3b8]">Trades</div>
                    <div className="text-lg font-semibold">{trades.length}</div>
                  </div>
                  <div className="p-2 bg-[#051227] rounded">
                    <div className="text-xs text-[#94a3b8]">Win Rate</div>
                    <div className="text-lg font-semibold">{`${Math.round((trades.filter(t => t.pnl>0).length / Math.max(1,trades.length)) * 100)}%`}</div>
                  </div>
                </div>
              </div>

              <div className="col-span-2 p-3 bg-[#031026] rounded">
                <h3 className="text-sm text-[#94a3b8] mb-2">Heatmap (symbol × UTC hour)</h3>
                <div style={{overflow:'auto'}}>
                  <table style={{width:'100%', borderCollapse:'collapse', fontSize:'12px'}}>
                    <thead>
                      <tr>
                        <th style={{position:'sticky', left:0, background:'#071029', padding:'6px'}}>Symbol</th>
                        {Array.from({ length: 24 }).map((_, h) => (
                          <th key={h} style={{padding:'4px', textAlign:'center'}}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {heatmap.length === 0 && (
                        <tr><td colSpan={25} style={{textAlign:'center', padding:'12px', color:'#94a3b8'}}>No trades yet for heatmap</td></tr>
                      )}
                      {heatmap.map((r) => (
                        <tr key={r.symbol} style={{verticalAlign:'top'}}>
                          <td style={{padding:'6px', fontWeight:600, background:'#071029'}}>{r.symbol}</td>
                          {Array.from({ length: 24 }).map((_, h) => {
                            const v = r[h];
                            const bg = v > 0 ? '#065f46' : v < 0 ? '#7f1d1d' : '#021021';
                            return <td key={h} style={{padding:'4px', textAlign:'center', background:bg}}>{v !== 0 ? v : ''}</td>;
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>

          </section>

          <aside className="col-span-4 space-y-4">
            <div className="bg-[#071029] p-3 rounded">
              <h3 className="text-sm font-semibold">Trades — {activeAccount.currency}</h3>
              <div className="mt-2 space-y-2" style={{maxHeight:'290px', overflow:'auto'}}>
                {trades.length === 0 && <div style={{color:'#94a3b8'}}>No trades yet — add your first trade.</div>}
                {trades.map((t) => (
                  <div key={t.id} style={{padding:'10px', background:'#021026', borderRadius:6, display:'flex', justifyContent:'space-between', alignItems:'center'}}>
                    <div>
                      <div style={{fontWeight:600}}>{t.symbol} <span style={{color:'#94a3b8', fontSize:12}}>{t.side} x{t.size}</span></div>
                      <div style={{fontSize:12, color:'#94a3b8'}}>{new Date(t.time).toLocaleString()}</div>
                    </div>
                    <div style={{fontWeight:700, color: t.pnl>=0 ? '#16a34a' : '#ef4444'}}>{t.pnl} {activeAccount.currency}</div>
                  </div>
                ))}
              </div>
              <div style={{marginTop:12, display:'flex', gap:8}}>
                <button onClick={() => setPropRules((r) => ({ ...r, max_daily_drawdown_pct: Math.max(1, r.max_daily_drawdown_pct - 1) }))} style={{flex:1, background:'#021026', padding:8, borderRadius:6}}> - Rule</button>
                <button onClick={() => setPropRules((r) => ({ ...r, max_daily_drawdown_pct: r.max_daily_drawdown_pct + 1 }))} style={{flex:1, background:'#021026', padding:8, borderRadius:6}}> + Rule</button>
              </div>
              <div style={{fontSize:12, color:'#94a3b8', marginTop:8}}>Max daily drawdown allowed: {propRules.max_daily_drawdown_pct}%</div>
            </div>

            <div className="bg-[#071029] p-3 rounded">
              <h3 className="text-sm font-semibold">Quick Insights</h3>
              <div style={{marginTop:8, fontSize:13, color:'#cbd5e1', display:'grid', gap:6}}>
                <div>Consolidated P&L: <strong>{(equitySeries.at(-1).equity - activeAccount.startingBalance).toLocaleString()} {activeAccount.currency}</strong></div>
                <div>Trades count: <strong>{trades.length}</strong></div>
                <div>Max DD: <strong>{drawdownPct}%</strong></div>
                <div>Compliance: <strong style={{color: complianceStatus.color === 'green' ? '#34d399' : complianceStatus.color === 'yellow' ? '#f59e0b' : '#fb7185'}}>{complianceStatus.status}</strong></div>
              </div>
            </div>

            <div className="bg-[#071029] p-3 rounded">
              <h3 className="text-sm font-semibold">Prop-Firm Simulation</h3>
              <p style={{fontSize:12, color:'#94a3b8', marginTop:8}}>Simulate the current account against the active rule set. Useful before taking a challenge.</p>
              <div style={{marginTop:12, display:'flex', gap:8}}>
                <button onClick={() => alert('Simulation run — in full app this runs a backtest of rule set against historical trades')} style={{flex:1, background:'#4f46e5', padding:10, borderRadius:6}}>Run Simulation</button>
                <button onClick={() => { if (complianceStatus.status === 'VIOLATION') alert('This account would fail the prop firm rules (violation)'); else alert('This account currently passes the rule set'); }} style={{flex:1, background:'#021026', padding:10, borderRadius:6}}>Quick Check</button>
              </div>
            </div>

          </aside>

        </main>

        <footer style={{marginTop:28, textAlign:'center', color:'#94a3b8', fontSize:12}}>Preview MVP • React + Vite • Deploy to Vercel for free — next: I'll walk you through pushing to GitHub</footer>
      </div>

      {isEditorOpen && (
        <div style={{position:'fixed', inset:0, background:'rgba(0,0,0,0.6)', display:'flex', alignItems:'center', justifyContent:'center', padding:16}}>
          <div style={{width:'100%', maxWidth:720, background:'#071029', padding:16, borderRadius:8}}>
            <h3 style={{fontSize:18, fontWeight:700, marginBottom:8}}>New Trade</h3>
            <TradeEditor trade={editorTrade} onCancel={() => setIsEditorOpen(false)} onSave={saveEditorTrade} />
          </div>
        </div>
      )}
    </div>
  );
}

function TradeEditor({ trade, onCancel, onSave }) {
  const [t, setT] = useState(trade);
  useEffect(() => setT(trade), [trade]);
  if (!t) return null;
  return (
    <div style={{display:'grid', gap:8}}>
      <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:8}}>
        <input style={{padding:8, background:'#021026', borderRadius:6, color:'#cbd5e1'}} value={t.symbol} onChange={(e) => setT({ ...t, symbol: e.target.value })} />
        <select style={{padding:8, background:'#021026', borderRadius:6, color:'#cbd5e1'}} value={t.side} onChange={(e) => setT({ ...t, side: e.target.value })}>
          <option>BUY</option>
          <option>SELL</option>
        </select>
      </div>
      <div style={{display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:8}}>
        <input style={{padding:8, background:'#021026', borderRadius:6, color:'#cbd5e1'}} value={t.size} onChange={(e) => setT({ ...t, size: Number(e.target.value) })} />
        <input style={{padding:8, background:'#021026', borderRadius:6, color:'#cbd5e1'}} value={t.entry} onChange={(e) => setT({ ...t, entry: Number(e.target.value) })} />
        <input style={{padding:8, background:'#021026', borderRadius:6, color:'#cbd5e1'}} value={t.exit} onChange={(e) => setT({ ...t, exit: Number(e.target.value) })} />
      </div>
      <div>
        <input style={{width:'100%', padding:8, background:'#021026', borderRadius:6, color:'#cbd5e1'}} value={t.time} onChange={(e) => setT({ ...t, time: e.target.value })} />
      </div>
      <div style={{display:'flex', gap:8, justifyContent:'flex-end'}}>
        <button onClick={onCancel} style={{padding:'8px 12px', borderRadius:6, background:'#021026'}}>Cancel</button>
        <button onClick={() => { const approxPnl = Math.round(((t.exit - t.entry) || 0) * (t.size * 100)); onSave({ ...t, pnl: approxPnl }); }} style={{padding:'8px 12px', borderRadius:6, background:'#16a34a', color:'#021026', fontWeight:700}}>Save Trade</button>
      </div>
    </div>
  );
}
