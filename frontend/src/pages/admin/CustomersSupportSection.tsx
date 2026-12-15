import { Heart, MessageSquare, Plus, Send, Wallet } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Modal, SectionHeader, StatusText } from '../../components/ui/Primitives';
import { apiRequest } from '../../lib/api';
import { formatMoney } from '../../../../shared/commerce-engine';
import type { Customer, Store, SupportTicket, WishlistRecord } from '../../../../shared/types';
import { useAppStore } from '../../store/useAppStore';

export function CustomersSupportSection({ store }: { store: Store }) {
  const { pushToast } = useAppStore();
  const [tab, setTab] = useState<'customers' | 'support' | 'wishlists'>('customers');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [wishlists, setWishlists] = useState<WishlistRecord[]>([]);
  const [replyText, setReplyText] = useState<Record<string, string>>({});

  const [addModal, setAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newGroup, setNewGroup] = useState<Customer['group']>('retail');
  const [newNotes, setNewNotes] = useState('');

  const load = async () => {
    const res = await apiRequest<{ customers: Customer[]; supportTickets: SupportTicket[]; wishlists: WishlistRecord[] }>(
      `/stores/${store.id}/operations/customers`,
    );
    setCustomers(res.customers);
    setTickets(res.supportTickets);
    setWishlists(res.wishlists);
  };

  useEffect(() => {
    load();
  }, [store.id]);

  const createCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(`/stores/${store.id}/operations/customers`, {
        method: 'POST',
        body: JSON.stringify({
          name: newName,
          email: newEmail,
          phone: newPhone,
          group: newGroup,
          notes: newNotes,
        }),
      });
      pushToast('success', `Customer "${newName}" added.`);
      setAddModal(false);
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      setNewNotes('');
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to add customer.');
    }
  };

  const updateSegment = async (c: Customer, group: Customer['group']) => {
    try {
      await apiRequest(`/stores/${store.id}/operations/customers/${c.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ group }),
      });
      pushToast('success', `${c.name} moved to ${group.toUpperCase()} segment.`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to update segment.');
    }
  };

  const creditStep = store.defaultCurrency === 'INR' ? 500 : 25;

  const grantCredit = async (c: Customer, delta: number) => {
    try {
      await apiRequest(`/stores/${store.id}/operations/customers/${c.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ creditDelta: delta }),
      });
      pushToast('success', `Added ${formatMoney(delta, store.defaultCurrency)} store credit to ${c.name}.`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to adjust store credit.');
    }
  };

  const replyTicket = async (t: SupportTicket, resolve = false) => {
    const body = (replyText[t.id] || '').trim();
    if (!body && !resolve) return;
    try {
      await apiRequest(`/stores/${store.id}/operations/support/${t.id}/reply`, {
        method: 'POST',
        body: JSON.stringify({ body: body || 'Marked resolved by support team.', status: resolve ? 'resolved' : 'pending' }),
      });
      setReplyText((prev) => ({ ...prev, [t.id]: '' }));
      pushToast('success', resolve ? `Ticket ${t.ticketNumber} resolved.` : `Reply posted to ${t.ticketNumber}.`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to update ticket.');
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Customers, Loyalty & Support Inbox"
        description="Customer lifetime value, CRM segments, store credit accounts, loyalty points, shared wishlists, and order-linked support tickets."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {tab === 'customers' && (
              <button
                type="button"
                onClick={() => setAddModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Customer
              </button>
            )}
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg text-xs font-medium">
              <button
                type="button"
                onClick={() => setTab('customers')}
                className={`px-3 py-1 rounded-md ${tab === 'customers' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}
              >
                Customers ({customers.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('support')}
                className={`px-3 py-1 rounded-md ${tab === 'support' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}
              >
                Support Inbox ({tickets.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('wishlists')}
                className={`px-3 py-1 rounded-md ${tab === 'wishlists' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}
              >
                Wishlists ({wishlists.length})
              </button>
            </div>
          </div>
        }
      />

      {tab === 'customers' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">Customer</th>
                  <th className="text-left px-3 py-3 font-medium">Segment</th>
                  <th className="text-right px-3 py-3 font-medium">Orders</th>
                  <th className="text-right px-3 py-3 font-medium">Lifetime Value</th>
                  <th className="text-right px-3 py-3 font-medium">Loyalty Pts</th>
                  <th className="text-right px-3 py-3 font-medium">Store Credit</th>
                  <th className="text-right px-4 py-3 font-medium">Credit Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-white">{c.name}</p>
                      <p className="text-xs text-slate-500">
                        {c.email}
                        {c.phone ? ` · ${c.phone}` : ''}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <select
                        aria-label={`Segment for ${c.name}`}
                        value={c.group}
                        onChange={(e) => updateSegment(c, e.target.value as Customer['group'])}
                        className="px-2 py-1 text-xs font-medium bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded capitalize"
                      >
                        <option value="retail">Retail</option>
                        <option value="vip">VIP</option>
                        <option value="wholesale">Wholesale</option>
                      </select>
                      {c.tags.length > 0 && <div className="text-xs text-slate-500 mt-0.5">{c.tags.join(' · ')}</div>}
                    </td>
                    <td className="px-3 py-3 text-right font-mono-tabular">{c.orderCount}</td>
                    <td className="px-3 py-3 text-right font-mono-tabular font-medium">{formatMoney(c.totalSpent, store.defaultCurrency)}</td>
                    <td className="px-3 py-3 text-right font-mono-tabular text-blue-600 dark:text-blue-400">{c.loyaltyPoints.toLocaleString()}</td>
                    <td className="px-3 py-3 text-right font-mono-tabular font-medium text-emerald-700 dark:text-emerald-400">
                      {formatMoney(c.storeCredit, store.defaultCurrency)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => grantCredit(c, creditStep)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded"
                      >
                        <Wallet className="w-3 h-3" />
                        +{formatMoney(creditStep, store.defaultCurrency)}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'support' && (
        <div className="space-y-4">
          {tickets.map((t) => (
            <div key={t.id} className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium text-slate-900 dark:text-white flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-blue-600" />
                    <span className="font-mono-tabular text-xs text-slate-500">{t.ticketNumber}</span>
                    <span>{t.subject}</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {t.customerName} ({t.customerEmail}) {t.orderNumber ? `· Order ${t.orderNumber}` : ''} · Assigned to {t.assignee}
                  </p>
                </div>
                <StatusText label={t.status} tone={t.status === 'resolved' ? 'success' : t.status === 'open' ? 'warning' : 'info'} />
              </div>

              <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                {t.messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-md text-xs ${
                      m.sender === 'internal'
                        ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                        : 'bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                      <span className="font-medium">
                        {m.author} ({m.sender})
                      </span>
                      <span className="font-mono-tabular">{m.at.slice(0, 16).replace('T', ' ')}</span>
                    </div>
                    <p>{m.body}</p>
                  </div>
                ))}
              </div>

              {t.status !== 'resolved' && (
                <div className="flex gap-2 pt-2">
                  <input
                    value={replyText[t.id] || ''}
                    onChange={(e) => setReplyText((prev) => ({ ...prev, [t.id]: e.target.value }))}
                    placeholder="Write reply to customer..."
                    className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                  <button
                    type="button"
                    onClick={() => replyTicket(t, false)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-md"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Reply
                  </button>
                  <button
                    type="button"
                    onClick={() => replyTicket(t, true)}
                    className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md"
                  >
                    Resolve
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'wishlists' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {wishlists.map((w) => (
            <div key={w.id} className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
              <div className="flex items-center justify-between">
                <p className="font-medium text-sm flex items-center gap-1.5">
                  <Heart className="w-4 h-4 text-rose-500" />
                  {w.name}
                </p>
                <span className="font-mono-tabular text-xs text-slate-500">{w.productIds.length} saved items</span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {w.customerEmail} · Share token: <code className="font-mono-tabular">{w.shareToken}</code>
              </p>
              <p className="text-xs text-slate-500 mt-2">
                Price-drop alerts: {w.priceDropAlerts ? 'On' : 'Off'} · Back-in-stock alerts: {w.backInStockAlerts ? 'On' : 'Off'}
              </p>
            </div>
          ))}
        </div>
      )}

      <Modal open={addModal} title="Add Customer to CRM" onClose={() => setAddModal(false)}>
        <form onSubmit={createCustomer} className="space-y-3 text-xs">
          <div>
            <label htmlFor="cust-name" className="block font-medium mb-1">Full Name</label>
            <input id="cust-name" required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Priya Nair" className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cust-email" className="block font-medium mb-1">Email</label>
              <input id="cust-email" type="email" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="priya@studio.in" className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
            </div>
            <div>
              <label htmlFor="cust-phone" className="block font-medium mb-1">Phone</label>
              <input id="cust-phone" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="+91 98765 00000" className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
            </div>
          </div>
          <div>
            <label htmlFor="cust-group" className="block font-medium mb-1">Customer Segment</label>
            <select id="cust-group" value={newGroup} onChange={(e) => setNewGroup(e.target.value as Customer['group'])} className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg">
              <option value="retail">Retail</option>
              <option value="vip">VIP</option>
              <option value="wholesale">Wholesale / B2B</option>
            </select>
          </div>
          <div>
            <label htmlFor="cust-notes" className="block font-medium mb-1">CRM Notes</label>
            <textarea id="cust-notes" rows={2} value={newNotes} onChange={(e) => setNewNotes(e.target.value)} placeholder="Preferred GST invoice or delivery instructions" className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddModal(false)} className="px-4 py-2 border border-slate-300 dark:border-slate-700 rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 font-medium bg-blue-600 text-white rounded-lg">Save Customer</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
