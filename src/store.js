import { useSyncExternalStore } from 'react'
const KEY = 'billmeter-v1'
export const PLANS = {
  starter:    { id: 'starter',    name: 'Starter',    price: 49,   calls: 10000,   seats: 3,  storage: 10,  rate: 0.01 },
  growth:     { id: 'growth',     name: 'Growth',     price: 399,  calls: 100000,  seats: 10, storage: 50,  rate: 0.008 },
  enterprise: { id: 'enterprise', name: 'Enterprise', price: 1499, calls: 1000000, seats: 50, storage: 500, rate: 0.005 },
}
export const usd = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const uid = () => Math.random().toString(36).slice(2, 9)
const iso = () => new Date().toISOString()
const mem = (name, email, role, status = 'active') => ({ name, email, role, status })
const mk = (id, name, planId, api, storage, members, daily) => ({
  id, name, planId, usage: { api, storage }, daily, members, payment: 'Visa ending in 4417',
  coupon: null, keys: [], twofa: false, profile: { name: members[0].name, tz: 'Asia/Kolkata' },
})

function seed() {
  const d = (id, res, amount, date) => ({ id: uid(), tenantId: id, resource: res, amount, date })
  return {
    tenants: [
      mk('acme', 'Acme corp', 'growth', 82300, 18.2,
        [mem('Atharva Jha', 'atharva@acme.com', 'Owner'), mem('J. Fernandes', 'j.fernandes@acme.com', 'Admin'), mem('R. Shah', 'r.shah@acme.com', 'Member'), mem('priya', 'priya@acme.com', 'Member', 'invited')],
        [9800, 11200, 10400, 14100, 15600, 10900, 10300]),
      mk('nimbus', 'Nimbus labs', 'enterprise', 310000, 120, [mem('Neha Rao', 'neha@nimbus.io', 'Owner')], [40000, 42000, 39000, 51000, 47000, 44000, 47000]),
      mk('fenwick', 'Fenwick co', 'starter', 7400, 2.1, [mem('Sam Fenwick', 'sam@fenwick.co', 'Owner')], [900, 1200, 1000, 1300, 1100, 900, 1000]),
    ],
    logs: [d('acme', 'api', 4120, '2026-09-21'), d('acme', 'storage', 0.4, '2026-09-20'), d('acme', 'api', 3890, '2026-09-19'), d('acme', 'api', 5210, '2026-09-18')],
    invoices: [
      { id: 1042, tenantId: 'acme', date: '2026-09-01', status: 'paid', lines: [{ label: 'Growth plan (base fee)', amount: 399 }, { label: 'API overage (10,375 calls × $0.008)', amount: 83 }], total: 482 },
      { id: 1017, tenantId: 'acme', date: '2026-08-01', status: 'paid', lines: [{ label: 'Growth plan (base fee)', amount: 399 }], total: 399 },
      { id: 1030, tenantId: 'nimbus', date: '2026-09-01', status: 'paid', lines: [{ label: 'Enterprise plan (base fee)', amount: 1499 }], total: 1499 },
      { id: 1025, tenantId: 'fenwick', date: '2026-09-01', status: 'failed', lines: [{ label: 'Starter plan (base fee)', amount: 49 }], total: 49 },
    ],
    ledger: [], tamper: null, session: null, nextInv: 1043, coupons: [{ code: 'WELCOME10', pct: 10 }],
    notes: [
      { id: uid(), tenantId: 'acme', type: 'warn', text: 'API calls at 80% of plan limit', ts: iso(), read: false },
      { id: uid(), tenantId: 'acme', type: 'ok', text: 'Invoice #1042 paid successfully', ts: iso(), read: true },
      { id: uid(), tenantId: 'fenwick', type: 'bad', text: 'Payment failed for invoice #1025', ts: iso(), read: false },
    ],
  }
}

let state; try { state = JSON.parse(localStorage.getItem(KEY)) } catch { state = null }
state = state || seed()
const subs = new Set()
const set = fn => { state = fn(state); localStorage.setItem(KEY, JSON.stringify(state)); subs.forEach(f => f()) }
export const useStore = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => state)

/* ---- hash-chained ledger ---- */
export async function sha256(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('')
}
const body = e => JSON.stringify({ type: e.type, tenantId: e.tenantId, data: e.data, ts: e.ts })
let queue = Promise.resolve()
const addLedger = (type, tenantId, data) => (queue = queue.then(async () => {
  const l = state.ledger, prev = l.length ? l[l.length - 1].hash : 'GENESIS'
  const e = { type, tenantId, data, ts: iso() }
  const hash = await sha256(prev + body(e))
  set(s => ({ ...s, ledger: [...s.ledger, { id: l.length + 1, ...e, prev, hash }] }))
}))
export async function verifyChain(l) {
  let prev = 'GENESIS'
  for (const e of l) {
    if (e.prev !== prev || e.hash !== await sha256(prev + body(e))) return { ok: false, bad: e.id }
    prev = e.hash
  }
  return { ok: true }
}
function seedLedger() {
  addLedger('tenant_created', 'acme', { name: 'Acme corp' })
  addLedger('plan_changed', 'acme', { from: 'starter', to: 'growth' })
  addLedger('usage_aggregated', 'acme', { api: 110375, storage: 17.8 })
  addLedger('invoice_generated', 'acme', { invoice: 1042, total: 482 })
  addLedger('payment_succeeded', 'acme', { invoice: 1042 })
}
if (!state.ledger.length) seedLedger()

/* ---- billing ---- */
export function calcInvoice(t) {
  const p = PLANS[t.planId], lines = [{ label: `${p.name} plan (base fee)`, amount: p.price }]
  const over = Math.max(0, t.usage.api - p.calls), os = Math.max(0, t.usage.storage - p.storage)
  if (over) lines.push({ label: `API overage (${over.toLocaleString()} calls × $${p.rate})`, amount: +(over * p.rate).toFixed(2) })
  if (os) lines.push({ label: `Storage overage (${os.toFixed(1)} GB × $0.50)`, amount: +(os * 0.5).toFixed(2) })
  const sub = lines.reduce((a, l) => a + l.amount, 0)
  if (t.coupon) lines.push({ label: `Coupon ${t.coupon.code} (${t.coupon.pct}% off)`, amount: -+(sub * t.coupon.pct / 100).toFixed(2) })
  return { lines, total: +lines.reduce((a, l) => a + l.amount, 0).toFixed(2) }
}
export const tenantStatus = (s, id) => s.invoices.some(i => i.tenantId === id && i.status === 'failed') ? 'past_due' : 'active'

const note = (s, tenantId, type, text) => ({ ...s, notes: [{ id: uid(), tenantId, type, text, ts: iso(), read: false }, ...s.notes] })
const upd = (s, id, fn) => ({ ...s, tenants: s.tenants.map(t => t.id === id ? fn(t) : t) })
const get = id => state.tenants.find(t => t.id === id)

export const A = {
  login: (role, tenantId) => set(s => ({ ...s, session: { role, tenantId } })),
  logout: () => set(s => ({ ...s, session: null })),
  signup(name, email) {
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + uid().slice(0, 3)
    set(s => ({ ...s, tenants: [...s.tenants, mk(id, name, 'starter', 0, 0, [mem(email.split('@')[0], email, 'Owner')], [0, 0, 0, 0, 0, 0, 0])], session: { role: 'tenant', tenantId: id } }))
    addLedger('tenant_created', id, { name })
  },
  viewTenant: id => set(s => ({ ...s, session: { role: 'admin', tenantId: id, admin: true } })),
  backToAdmin: () => set(s => ({ ...s, session: { role: 'admin' } })),
  usage(id, res, amt) {
    const label = res === 'api' ? 'API calls' : 'Storage'
    set(s => {
      let n = upd(s, id, t => { const d = [...t.daily]; if (res === 'api') d[6] += amt; return { ...t, daily: d, usage: { ...t.usage, [res]: +(t.usage[res] + amt).toFixed(2) } } })
      n = { ...n, logs: [{ id: uid(), tenantId: id, resource: res, amount: amt, date: iso().slice(0, 10) }, ...n.logs] }
      const t = n.tenants.find(x => x.id === id), p = PLANS[t.planId], lim = res === 'api' ? p.calls : p.storage
      const now = t.usage[res] / lim, before = (t.usage[res] - amt) / lim
      if (now >= 1 && before < 1) n = note(n, id, 'bad', `${label} exceeded plan limit — overage charges apply`)
      else if (now >= 0.8 && before < 0.8) n = note(n, id, 'warn', `${label} at 80% of plan limit`)
      return n
    })
  },
  generateInvoice(id) {
    const t = get(id), c = calcInvoice(t), inv = { id: state.nextInv, tenantId: id, date: iso().slice(0, 10), status: 'pending', lines: c.lines, total: c.total }
    set(s => note(upd({ ...s, invoices: [inv, ...s.invoices], nextInv: s.nextInv + 1 }, id, x => ({ ...x, usage: { ...x.usage, api: 0 }, coupon: null })), id, 'info', `Invoice #${inv.id} generated for ${usd(inv.total)}`))
    addLedger('usage_aggregated', id, { api: t.usage.api, storage: t.usage.storage })
    addLedger('invoice_generated', id, { invoice: inv.id, total: inv.total })
  },
  pay(invId, ok) {
    const inv = state.invoices.find(i => i.id === invId)
    set(s => note({ ...s, invoices: s.invoices.map(i => i.id === invId ? { ...i, status: ok ? 'paid' : 'failed' } : i) }, inv.tenantId, ok ? 'ok' : 'bad', ok ? `Invoice #${invId} paid successfully` : `Payment failed for invoice #${invId}`))
    addLedger(ok ? 'payment_succeeded' : 'payment_failed', inv.tenantId, { invoice: invId })
  },
  changePlan(id, planId) {
    const from = get(id).planId
    set(s => note(upd(s, id, t => ({ ...t, planId })), id, 'info', `Plan changed: ${PLANS[from].name} → ${PLANS[planId].name}`))
    addLedger('plan_changed', id, { from, to: planId })
  },
  invite(id, email, role) {
    const t = get(id)
    if (t.members.length >= PLANS[t.planId].seats) return false
    set(s => upd(s, id, x => ({ ...x, members: [...x.members, mem(email.split('@')[0], email, role, 'invited')] })))
    addLedger('seat_added', id, { email }); return true
  },
  remove(id, email) { set(s => upd(s, id, t => ({ ...t, members: t.members.filter(m => m.email !== email) }))); addLedger('seat_removed', id, { email }) },
  applyCoupon(id, code) {
    const c = state.coupons.find(x => x.code === code.trim().toUpperCase()); if (!c) return false
    set(s => upd(s, id, t => ({ ...t, coupon: c }))); return true
  },
  addCoupon: (code, pct) => set(s => ({ ...s, coupons: [...s.coupons, { code: code.toUpperCase(), pct: +pct }] })),
  patch: (id, p) => set(s => upd(s, id, t => ({ ...t, ...p }))),
  newKey: id => set(s => upd(s, id, t => ({ ...t, keys: [...t.keys, 'sk_live_' + uid() + uid() + uid()] }))),
  revoke: (id, k) => set(s => upd(s, id, t => ({ ...t, keys: t.keys.filter(x => x !== k) }))),
  readAll: id => set(s => ({ ...s, notes: s.notes.map(n => n.tenantId === id ? { ...n, read: true } : n) })),
  tamper: () => set(s => { const e = s.ledger[Math.min(2, s.ledger.length - 1)]; return { ...s, tamper: { id: e.id, orig: e.data }, ledger: s.ledger.map(x => x.id === e.id ? { ...x, data: { ...x.data, api: 1, ALTERED: true } } : x) } }),
  restore: () => set(s => ({ ...s, tamper: null, ledger: s.ledger.map(x => x.id === s.tamper?.id ? { ...x, data: s.tamper.orig } : x) })),
  reset() { localStorage.removeItem(KEY); state = seed(); subs.forEach(f => f()); seedLedger() },
}
