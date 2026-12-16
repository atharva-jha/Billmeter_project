import { useState, useEffect } from 'react'
import { HashRouter, Routes, Route, Navigate, NavLink, Link, useNavigate } from 'react-router-dom'
import { useStore, A, PLANS, calcInvoice, tenantStatus, verifyChain, usd } from './store'

const fmt = n => Number(n).toLocaleString('en-US')
const when = ts => new Date(ts).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
const BADGE = { paid: 'ok', active: 'ok', pending: 'warn', invited: 'warn', failed: 'bad', past_due: 'bad', Owner: 'pro', Admin: 'info' }
const Badge = ({ s }) => <span className={'badge ' + (BADGE[s] || '')}>{s.replace('_', ' ')}</span>
const Stat = ({ l, v, c }) => <div className="card stat"><div className="l">{l}</div><div className={'v ' + (c || '')}>{v}</div></div>
function Meter({ label, v, max, unit = '' }) {
  const p = Math.min(100, v / max * 100), c = v > max ? 'bad' : p >= 80 ? 'warn' : ''
  return <div className="card"><div className="row"><b>{label}</b><span className={'muted ' + c}>{fmt(v)}{unit} / {fmt(max)}{unit}</span></div><div className="track"><div className={'fill ' + c} style={{ width: p + '%' }} /></div></div>
}
function useT() { const s = useStore(); const t = s.tenants.find(x => x.id === s.session?.tenantId); return { s, t, p: t && PLANS[t.planId] } }

/* ---------- shell ---------- */
function Shell({ children }) {
  const { s, t } = useT(), nav = useNavigate()
  if (!s.session) return <Navigate to="/login" />
  const adminOnly = s.session.role === 'admin' && !s.session.tenantId
  if (!adminOnly && !t) return <Navigate to="/login" />
  const unread = t ? s.notes.filter(n => n.tenantId === t.id && !n.read).length : 0
  const items = adminOnly ? [['/admin', 'Admin overview'], ['/ledger', 'Audit ledger']] : [['/dashboard', 'Dashboard'], ['/usage', 'Usage'], ['/billing', 'Billing'], ['/invoices', 'Invoices'], ['/plans', 'Plans'], ['/team', 'Team'], ['/ledger', 'Audit ledger'], ['/notifications', 'Notifications' + (unread ? ` (${unread})` : '')], ['/settings', 'Settings']]
  return <div className="layout">
    <nav className="side"><div className="brand">BillMeter</div>
      {items.map(([to, l]) => <NavLink key={to} to={to}>{l}</NavLink>)}
      <div className="sp" /><div className="muted" style={{ padding: '0 10px', fontSize: 12 }}>{adminOnly ? 'Platform admin' : t.name}</div>
      <a href="#" onClick={e => { e.preventDefault(); A.logout(); nav('/login') }}>Sign out</a></nav>
    <main className="main">
      {s.session.admin && <div className="banner pro row">Viewing {t.name} as platform admin <button className="sm" onClick={() => { A.backToAdmin(); nav('/admin') }}>Back to admin</button></div>}
      {children}</main></div>
}
const Page = ({ title, sub, children }) => <Shell><h1>{title}</h1><p className="sub">{sub}</p>{children}</Shell>

/* ---------- auth ---------- */
function Login() {
  const s = useStore(), nav = useNavigate(), [tab, setTab] = useState('in'), [tid, setTid] = useState('acme'), [org, setOrg] = useState(''), [email, setEmail] = useState('')
  return <div className="auth"><div className="card">
    <h1 style={{ textAlign: 'center' }}>BillMeter</h1><p className="sub" style={{ textAlign: 'center' }}>Multi-tenant billing & usage tracker</p>
    <div className="tabs"><button className={tab === 'in' ? 'on' : ''} onClick={() => setTab('in')}>Sign in</button><button className={tab === 'up' ? 'on' : ''} onClick={() => setTab('up')}>Create workspace</button></div>
    {tab === 'in' ? <>
      <label>Demo workspace</label><select value={tid} onChange={e => setTid(e.target.value)}>{s.tenants.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
      <label>Email</label><input placeholder="you@company.com" /><label>Password</label><input type="password" placeholder="Demo: any value" />
      <button className="pri" style={{ width: '100%', marginTop: 14 }} onClick={() => { A.login('tenant', tid); nav('/dashboard') }}>Sign in</button>
      <button style={{ width: '100%', marginTop: 8 }} onClick={() => { A.login('admin'); nav('/admin') }}>Platform admin login</button>
    </> : <>
      <label>Organization name</label><input value={org} onChange={e => setOrg(e.target.value)} placeholder="Acme corp" />
      <label>Work email</label><input value={email} onChange={e => setEmail(e.target.value)} placeholder="you@company.com" />
      <button className="pri" style={{ width: '100%', marginTop: 14 }} disabled={!org || !email.includes('@')} onClick={() => { A.signup(org, email); nav('/dashboard') }}>Create workspace</button>
    </>}
    <p className="muted" style={{ fontSize: 12, marginTop: 14, textAlign: 'center' }}>Demo app: data is stored in your browser.</p></div></div>
}

/* ---------- tenant pages ---------- */
function Dashboard() {
  const { s, t, p } = useT(), inv = calcInvoice(t), max = Math.max(...t.daily, 1)
  const alerts = [['api', 'API usage', t.usage.api / p.calls], ['storage', 'Storage', t.usage.storage / p.storage]].filter(a => a[2] >= .8)
  const recent = s.ledger.filter(e => e.tenantId === t.id).slice(-4).reverse()
  return <Page title="Dashboard" sub={t.name}>
    {alerts.map(a => <div key={a[0]} className={'banner ' + (a[2] >= 1 ? 'bad' : 'warn')}>{a[1]} is at {Math.round(a[2] * 100)}% of your plan limit</div>)}
    <div className="grid"><Stat l="Current plan" v={p.name} /><Stat l="Next invoice (estimate)" v={usd(inv.total)} c="teal" /><Stat l="API calls this period" v={fmt(t.usage.api)} /><Stat l="Seats used" v={`${t.members.length} / ${p.seats}`} /></div>
    <div className="card"><div className="row"><b>API calls, last 7 days</b><button className="sm" onClick={() => A.usage(t.id, 'api', 5000)}>Simulate 5,000 API calls</button></div>
      <div className="bars" style={{ marginTop: 12 }}>{t.daily.map((d, i) => <div key={i} title={fmt(d)} style={{ height: d / max * 100 + '%' }} />)}</div></div>
    <h2>Recent activity</h2><div className="card">{recent.map(e => <div key={e.id} className="row" style={{ padding: '5px 0' }}><span>{e.type.replace(/_/g, ' ')}</span><span className="muted">{when(e.ts)}</span></div>)}</div>
  </Page>
}

function Usage() {
  const { s, t, p } = useT(), [f, setF] = useState('all')
  const logs = s.logs.filter(l => l.tenantId === t.id && (f === 'all' || l.resource === f)).slice(0, 15)
  return <Page title="Usage tracking" sub="Metered consumption for the current billing period">
    <Meter label="API calls" v={t.usage.api} max={p.calls} /><Meter label="Storage" v={t.usage.storage} max={p.storage} unit=" GB" /><Meter label="Seats" v={t.members.length} max={p.seats} />
    <div className="gap"><button onClick={() => A.usage(t.id, 'api', 5000)}>+ 5,000 API calls</button><button onClick={() => A.usage(t.id, 'storage', 2)}>+ 2 GB storage</button></div>
    <h2>Usage log</h2><div className="gap" style={{ marginBottom: 8 }}><select style={{ width: 160 }} value={f} onChange={e => setF(e.target.value)}><option value="all">All resources</option><option value="api">API calls</option><option value="storage">Storage</option></select></div>
    <div className="card"><table><thead><tr><th>Date</th><th>Resource</th><th className="r">Amount</th></tr></thead><tbody>
      {logs.map(l => <tr key={l.id}><td>{l.date}</td><td>{l.resource === 'api' ? 'API calls' : 'Storage'}</td><td className="r">{fmt(l.amount)}{l.resource === 'storage' ? ' GB' : ''}</td></tr>)}
      {!logs.length && <tr><td colSpan="3" className="muted">No usage recorded yet.</td></tr>}</tbody></table></div>
  </Page>
}

function Billing() {
  const { s, t, p } = useT(), [code, setCode] = useState(''), [msg, setMsg] = useState(''), [pay, setPay] = useState(t.payment), inv = calcInvoice(t)
  return <Page title="Billing and subscription" sub="Plan, payment method and upcoming charges">
    <div className="card row"><div><div className="muted">Current plan</div><b style={{ fontSize: 17 }}>{p.name} · {usd(p.price)}/mo</b></div><Link className="btn" to="/plans">Change plan</Link></div>
    <h2>Upcoming invoice</h2><div className="card">{inv.lines.map((l, i) => <div key={i} className="row" style={{ padding: '3px 0' }}><span className="muted">{l.label}</span><span>{usd(l.amount)}</span></div>)}
      <div className="row" style={{ borderTop: '1px solid var(--line)', marginTop: 8, paddingTop: 8 }}><b>Total</b><b>{usd(inv.total)}</b></div>
      <button className="pri" style={{ marginTop: 12 }} onClick={() => A.generateInvoice(t.id)}>Close period & generate invoice</button></div>
    <h2>Payment method</h2><div className="card gap"><input style={{ flex: 1, minWidth: 180 }} value={pay} onChange={e => setPay(e.target.value)} /><button onClick={() => A.patch(t.id, { payment: pay })}>Update</button></div>
    <h2>Coupon</h2><div className="card"><div className="gap"><input style={{ flex: 1, minWidth: 160 }} placeholder="Try WELCOME10" value={code} onChange={e => setCode(e.target.value)} /><button onClick={() => setMsg(A.applyCoupon(t.id, code) ? 'Coupon applied to next invoice.' : 'Invalid coupon code.')}>Apply</button></div>{(msg || t.coupon) && <p className="muted" style={{ marginTop: 8 }}>{msg || `Active: ${t.coupon.code} (${t.coupon.pct}% off)`}</p>}</div>
  </Page>
}

function dl(inv, t) {
  const html = `<h2>Invoice #${inv.id}</h2><p>${t.name} — ${inv.date}</p><table border="1" cellpadding="6">${inv.lines.map(l => `<tr><td>${l.label}</td><td>${usd(l.amount)}</td></tr>`).join('')}<tr><th>Total</th><th>${usd(inv.total)}</th></tr></table>`
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' })); a.download = `invoice-${inv.id}.html`; a.click()
}
function Invoices() {
  const { s, t } = useT(), [st, setSt] = useState('all'), [sel, setSel] = useState(null)
  const list = s.invoices.filter(i => i.tenantId === t.id && (st === 'all' || i.status === st)), cur = list.find(i => i.id === sel) || list[0]
  return <Page title="Invoices" sub="Billing history">
    <select style={{ width: 160, marginBottom: 10 }} value={st} onChange={e => setSt(e.target.value)}><option value="all">All statuses</option><option value="paid">Paid</option><option value="pending">Pending</option><option value="failed">Failed</option></select>
    <div className="card"><table><thead><tr><th>Invoice</th><th>Date</th><th>Status</th><th className="r">Amount</th></tr></thead><tbody>
      {list.map(i => <tr key={i.id} onClick={() => setSel(i.id)} style={{ cursor: 'pointer', background: cur?.id === i.id ? 'var(--blue-bg)' : '' }}><td>#{i.id}</td><td>{i.date}</td><td><Badge s={i.status} /></td><td className="r">{usd(i.total)}</td></tr>)}
      {!list.length && <tr><td colSpan="4" className="muted">No invoices.</td></tr>}</tbody></table></div>
    {cur && <><h2>Invoice #{cur.id}</h2><div className="card">{cur.lines.map((l, i) => <div key={i} className="row" style={{ padding: '3px 0' }}><span className="muted">{l.label}</span><span>{usd(l.amount)}</span></div>)}
      <div className="row" style={{ borderTop: '1px solid var(--line)', marginTop: 8, paddingTop: 8 }}><b>Total</b><b>{usd(cur.total)}</b></div>
      <div className="gap" style={{ marginTop: 12 }}><button onClick={() => dl(cur, t)}>Download invoice</button>
        {cur.status !== 'paid' && <><button className="pri" onClick={() => A.pay(cur.id, true)}>Pay now</button><button onClick={() => A.pay(cur.id, false)}>Simulate failed payment</button></>}</div></div></>}
  </Page>
}

function Plans() {
  const { t } = useT(), nav = useNavigate()
  return <Page title="Choose a plan" sub="Switch anytime — charges are prorated automatically"><div className="plans">
    {Object.values(PLANS).map(p => <div key={p.id} className={'card plan ' + (p.id === t.planId ? 'cur' : '')}>
      <b>{p.name}</b>{p.id === 'growth' && <> <Badge s="info" /></>}<div className="price">{usd(p.price)}<span className="muted" style={{ fontSize: 12 }}>/mo</span></div>
      <p className="muted" style={{ margin: '6px 0 12px' }}>{fmt(p.calls)} API calls · {p.seats} seats · {p.storage} GB<br />Overage: ${p.rate} per extra call</p>
      <button className={p.id === t.planId ? '' : 'pri'} disabled={p.id === t.planId} style={{ width: '100%' }} onClick={() => { if (confirm(`Switch to ${p.name} (${usd(p.price)}/mo)? Takes effect immediately.`)) { A.changePlan(t.id, p.id); nav('/billing') } }}>{p.id === t.planId ? 'Current plan' : 'Select ' + p.name}</button></div>)}</div></Page>
}

function Team() {
  const { t, p } = useT(), [email, setEmail] = useState(''), [role, setRole] = useState('Member'), [err, setErr] = useState('')
  return <Page title="Team" sub={`${t.members.length} of ${p.seats} seats used on the ${p.name} plan`}>
    <div className="card"><table><tbody>{t.members.map(m => <tr key={m.email}><td><b>{m.name}</b><div className="muted">{m.email}</div></td><td><Badge s={m.role} /></td><td><Badge s={m.status} /></td>
      <td className="r">{m.role !== 'Owner' && <button className="sm" onClick={() => A.remove(t.id, m.email)}>Remove</button>}</td></tr>)}</tbody></table></div>
    <h2>Invite a member</h2><div className="card gap"><input style={{ flex: 2, minWidth: 180 }} placeholder="name@company.com" value={email} onChange={e => setEmail(e.target.value)} />
      <select style={{ flex: 1, minWidth: 100 }} value={role} onChange={e => setRole(e.target.value)}><option>Member</option><option>Admin</option></select>
      <button className="pri" disabled={!email.includes('@')} onClick={() => { if (A.invite(t.id, email, role)) { setEmail(''); setErr('') } else setErr('Seat limit reached — upgrade your plan to add more members.') }}>Invite</button></div>
    {err && <div className="banner warn">{err} <Link to="/plans">View plans</Link></div>}
  </Page>
}

function Ledger() {
  const { s, t } = useT(), [v, setV] = useState(null), list = s.ledger.filter(e => !t || e.tenantId === t.id)
  useEffect(() => { verifyChain(s.ledger).then(setV) }, [s.ledger])
  return <Page title="Audit ledger" sub="Every billing event is SHA-256 hash-chained, so any tampering is detectable">
    {v && <div className={'banner ' + (v.ok ? 'ok' : 'bad')}>{v.ok ? `Chain verified: ${s.ledger.length} blocks, no tampering detected` : `Tampering detected at block #${v.bad} — hash chain broken`}</div>}
    <div className="gap" style={{ marginBottom: 12 }}>{s.tamper ? <button onClick={A.restore}>Restore original</button> : <button onClick={A.tamper}>Simulate tampering (demo)</button>}</div>
    {[...list].reverse().map(e => <div key={e.id} className="card"><div className="row"><b>#{e.id} · {e.type.replace(/_/g, ' ')}</b><span className="muted">{when(e.ts)}</span></div>
      <div className="mono">data: {JSON.stringify(e.data)}</div><div className="mono">hash: {e.hash}</div><div className="mono">prev: {e.prev}</div></div>)}
  </Page>
}

function Notifications() {
  const { s, t } = useT(), list = s.notes.filter(n => n.tenantId === t.id)
  return <Page title="Notifications" sub="Billing alerts and usage warnings">
    <button style={{ marginBottom: 10 }} onClick={() => A.readAll(t.id)}>Mark all as read</button>
    <div className="card">{list.map(n => <div key={n.id} className={'note ' + (n.read ? '' : 'unread')}><Badge s={n.type === 'bad' ? 'failed' : n.type === 'warn' ? 'pending' : n.type === 'ok' ? 'paid' : 'active'} /><div style={{ flex: 1 }}>{n.text}</div><span className="muted">{when(n.ts)}</span></div>)}{!list.length && <p className="muted">No notifications.</p>}</div></Page>
}

function Settings() {
  const { t } = useT(), [name, setName] = useState(t.profile.name), [tz, setTz] = useState(t.profile.tz)
  return <Page title="Account settings" sub="Profile, security and API keys">
    <h2>Profile</h2><div className="card"><label>Full name</label><input value={name} onChange={e => setName(e.target.value)} /><label>Timezone</label>
      <select value={tz} onChange={e => setTz(e.target.value)}><option>Asia/Kolkata</option><option>UTC</option><option>America/New_York</option><option>Europe/London</option></select>
      <button style={{ marginTop: 12 }} onClick={() => A.patch(t.id, { profile: { name, tz } })}>Save profile</button></div>
    <h2>Security</h2><div className="card row"><span>Two-factor authentication</span><button onClick={() => A.patch(t.id, { twofa: !t.twofa })}>{t.twofa ? 'Disable' : 'Enable'}</button></div>
    <h2>API keys</h2><div className="card">{t.keys.map(k => <div key={k} className="row" style={{ padding: '6px 0' }}><span className="mono">{k.slice(0, 12)}••••{k.slice(-4)}</span><span className="gap"><button className="sm" onClick={() => navigator.clipboard?.writeText(k)}>Copy</button><button className="sm" onClick={() => A.revoke(t.id, k)}>Revoke</button></span></div>)}
      {!t.keys.length && <p className="muted" style={{ marginBottom: 8 }}>No keys yet.</p>}<button onClick={() => A.newKey(t.id)}>+ New key</button></div>
  </Page>
}

/* ---------- admin ---------- */
function Admin() {
  const { s } = useT(), nav = useNavigate(), [code, setCode] = useState(''), [pct, setPct] = useState(10)
  const mrr = s.tenants.reduce((a, t) => a + PLANS[t.planId].price, 0), past = s.tenants.filter(t => tenantStatus(s, t.id) === 'past_due').length
  return <Page title="Platform admin" sub="Cross-tenant overview (platform owner only)">
    <div className="grid"><Stat l="MRR" v={usd(mrr)} c="teal" /><Stat l="Active tenants" v={s.tenants.length} /><Stat l="Past due" v={past} /><Stat l="Invoices issued" v={s.invoices.length} /></div>
    <h2>Tenants</h2><div className="card"><table><thead><tr><th>Tenant</th><th>Plan</th><th>Status</th><th className="r">MRR</th><th /></tr></thead><tbody>
      {s.tenants.map(t => <tr key={t.id}><td>{t.name}</td><td>{PLANS[t.planId].name}</td><td><Badge s={tenantStatus(s, t.id)} /></td><td className="r">{usd(PLANS[t.planId].price)}</td><td className="r"><button className="sm" onClick={() => { A.viewTenant(t.id); nav('/billing') }}>View</button></td></tr>)}</tbody></table></div>
    <h2>Coupons</h2><div className="card">{s.coupons.map(c => <div key={c.code} className="row" style={{ padding: '3px 0' }}><b>{c.code}</b><span className="muted">{c.pct}% off</span></div>)}
      <div className="gap" style={{ marginTop: 10 }}><input style={{ flex: 2, minWidth: 120 }} placeholder="CODE" value={code} onChange={e => setCode(e.target.value)} /><input style={{ flex: 1, minWidth: 70 }} type="number" value={pct} onChange={e => setPct(e.target.value)} /><button disabled={!code} onClick={() => { A.addCoupon(code, pct); setCode('') }}>Add coupon</button></div></div>
    <h2>Plan configuration</h2><div className="card"><table><thead><tr><th>Plan</th><th>Price</th><th>Calls</th><th>Seats</th><th>Overage</th></tr></thead><tbody>
      {Object.values(PLANS).map(p => <tr key={p.id}><td>{p.name}</td><td>{usd(p.price)}</td><td>{fmt(p.calls)}</td><td>{p.seats}</td><td>${p.rate}/call</td></tr>)}</tbody></table></div>
    <button onClick={() => confirm('Reset all demo data?') && A.reset()}>Reset demo data</button>
  </Page>
}

export default function App() {
  return <HashRouter><Routes>
    <Route path="/login" element={<Login />} /><Route path="/dashboard" element={<Dashboard />} /><Route path="/usage" element={<Usage />} />
    <Route path="/billing" element={<Billing />} /><Route path="/invoices" element={<Invoices />} /><Route path="/plans" element={<Plans />} />
    <Route path="/team" element={<Team />} /><Route path="/ledger" element={<Ledger />} /><Route path="/notifications" element={<Notifications />} />
    <Route path="/settings" element={<Settings />} /><Route path="/admin" element={<Admin />} /><Route path="*" element={<Navigate to="/login" />} />
  </Routes></HashRouter>
}
