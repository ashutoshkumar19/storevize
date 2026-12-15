import { FileEdit, Gift, Pencil, Plus, Tag, Trash2 } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Modal, SectionHeader, StatusText } from '../../components/ui/Primitives';
import { apiRequest } from '../../lib/api';
import { formatMoney } from '../../../../shared/commerce-engine';
import type { CmsPage, Discount, GiftCard, Store } from '../../../../shared/types';
import { useAppStore } from '../../store/useAppStore';

export function MarketingContentSection({ store }: { store: Store }) {
  const { pushToast } = useAppStore();
  const [tab, setTab] = useState<'discounts' | 'giftcards' | 'cms'>('discounts');
  const [discounts, setDiscounts] = useState<Discount[]>([]);
  const [giftCards, setGiftCards] = useState<GiftCard[]>([]);
  const [pages, setPages] = useState<CmsPage[]>([]);

  const [discModal, setDiscModal] = useState(false);
  const [gcModal, setGcModal] = useState(false);
  const [cmsModal, setCmsModal] = useState(false);

  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [discType, setDiscType] = useState<Discount['type']>('percentage');
  const [discVal, setDiscVal] = useState('15');
  const [minOrder, setMinOrder] = useState('50');

  const [gcEmail, setGcEmail] = useState('');
  const [gcAmount, setGcAmount] = useState('100');

  const [editingPageId, setEditingPageId] = useState<string | null>(null);
  const [pageTitle, setPageTitle] = useState('');
  const [pageKind, setPageKind] = useState<'page' | 'blog'>('blog');
  const [pageContent, setPageContent] = useState('');

  const load = async () => {
    const res = await apiRequest<{ discounts: Discount[]; giftCards: GiftCard[]; cmsPages: CmsPage[] }>(
      `/stores/${store.id}/growth/marketing`,
    );
    setDiscounts(res.discounts);
    setGiftCards(res.giftCards);
    setPages(res.cmsPages);
  };

  useEffect(() => {
    load();
  }, [store.id]);

  const createDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(`/stores/${store.id}/growth/discounts`, {
        method: 'POST',
        body: JSON.stringify({ code, title, type: discType, value: Number(discVal), minOrderValue: Number(minOrder) }),
      });
      pushToast('success', `Created promotion code ${code.toUpperCase()}.`);
      setDiscModal(false);
      setCode('');
      setTitle('');
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to create discount.');
    }
  };

  const toggleDiscount = async (d: Discount) => {
    await apiRequest(`/stores/${store.id}/growth/discounts/${d.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ active: !d.active }),
    });
    await load();
  };

  const deleteDiscount = async (d: Discount) => {
    try {
      await apiRequest(`/stores/${store.id}/growth/discounts/${d.id}`, { method: 'DELETE' });
      pushToast('info', `Deleted coupon ${d.code}.`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to delete discount.');
    }
  };

  const issueGiftCard = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ giftCard: GiftCard }>(`/stores/${store.id}/growth/gift-cards`, {
        method: 'POST',
        body: JSON.stringify({ recipientEmail: gcEmail, amount: Number(gcAmount) }),
      });
      pushToast('success', `Issued gift card ${res.giftCard.code} to ${gcEmail}.`);
      setGcModal(false);
      setGcEmail('');
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to issue gift card.');
    }
  };

  const openNewCms = () => {
    setEditingPageId(null);
    setPageTitle('');
    setPageKind('blog');
    setPageContent('');
    setCmsModal(true);
  };

  const openEditCms = (p: CmsPage) => {
    setEditingPageId(p.id);
    setPageTitle(p.title);
    setPageKind(p.kind);
    setPageContent(p.content);
    setCmsModal(true);
  };

  const saveCms = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(`/stores/${store.id}/growth/cms`, {
        method: 'POST',
        body: JSON.stringify({
          id: editingPageId || undefined,
          title: pageTitle,
          kind: pageKind,
          content: pageContent,
          status: 'published',
        }),
      });
      pushToast('success', editingPageId ? `Updated "${pageTitle}".` : `Published "${pageTitle}".`);
      setCmsModal(false);
      setEditingPageId(null);
      setPageTitle('');
      setPageContent('');
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to publish content.');
    }
  };

  const deleteCms = async (p: CmsPage) => {
    try {
      await apiRequest(`/stores/${store.id}/growth/cms/${p.id}`, { method: 'DELETE' });
      pushToast('info', `Removed "${p.title}".`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to delete page.');
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Discounts, Gift Cards & Content CMS"
        description="Run percentage, fixed, free-shipping, and BOGO campaigns, issue digital gift cards, and manage storefront pages & blog posts."
        actions={
          <div className="flex items-center gap-2">
            {tab === 'discounts' && (
              <button type="button" onClick={() => setDiscModal(true)} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md">
                <Plus className="w-3.5 h-3.5" /> New Discount
              </button>
            )}
            {tab === 'giftcards' && (
              <button type="button" onClick={() => setGcModal(true)} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md">
                <Gift className="w-3.5 h-3.5" /> Issue Gift Card
              </button>
            )}
            {tab === 'cms' && (
              <button type="button" onClick={openNewCms} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md">
                <FileEdit className="w-3.5 h-3.5" /> New Page / Post
              </button>
            )}
          </div>
        }
      />

      <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg w-fit text-xs font-medium">
        <button type="button" onClick={() => setTab('discounts')} className={`px-3 py-1 rounded-md ${tab === 'discounts' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}>
          Discounts & Coupons ({discounts.length})
        </button>
        <button type="button" onClick={() => setTab('giftcards')} className={`px-3 py-1 rounded-md ${tab === 'giftcards' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}>
          Gift Cards ({giftCards.length})
        </button>
        <button type="button" onClick={() => setTab('cms')} className={`px-3 py-1 rounded-md ${tab === 'cms' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}>
          CMS Pages & Blog ({pages.length})
        </button>
      </div>

      {tab === 'discounts' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Code</th>
                <th className="text-left px-3 py-3 font-medium">Campaign</th>
                <th className="text-left px-3 py-3 font-medium">Rule</th>
                <th className="text-right px-3 py-3 font-medium">Redemptions</th>
                <th className="text-left px-3 py-3 font-medium">Status</th>
                <th className="text-right px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {discounts.map((d) => (
                <tr key={d.id}>
                  <td className="px-4 py-3 font-mono-tabular font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5" /> {d.code}
                  </td>
                  <td className="px-3 py-3">
                    <p className="font-medium">{d.title}</p>
                    <p className="text-xs text-slate-500">
                      {d.automatic ? 'Automatic at checkout' : 'Coupon code'} · Min order {formatMoney(d.minOrderValue, store.defaultCurrency)}
                    </p>
                  </td>
                  <td className="px-3 py-3 text-xs capitalize">
                    {d.type === 'percentage' ? `${d.value}% off` : d.type === 'fixed' ? `${formatMoney(d.value, store.defaultCurrency)} off` : d.type.replace(/_/g, ' ')}
                  </td>
                  <td className="px-3 py-3 text-right font-mono-tabular">
                    {d.usageCount}
                    {d.usageLimit ? ` / ${d.usageLimit}` : ''}
                  </td>
                  <td className="px-3 py-3">
                    <StatusText label={d.active ? 'active' : 'paused'} tone={d.active ? 'success' : 'neutral'} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button type="button" onClick={() => toggleDiscount(d)} className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800">
                        {d.active ? 'Pause' : 'Activate'}
                      </button>
                      <button type="button" onClick={() => deleteDiscount(d)} aria-label={`Delete ${d.code}`} className="p-1.5 text-slate-400 hover:text-rose-600">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'giftcards' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Gift Card Code</th>
                <th className="text-left px-3 py-3 font-medium">Recipient</th>
                <th className="text-right px-3 py-3 font-medium">Initial</th>
                <th className="text-right px-3 py-3 font-medium">Remaining Balance</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {giftCards.map((g) => (
                <tr key={g.id}>
                  <td className="px-4 py-3 font-mono-tabular font-semibold">{g.code}</td>
                  <td className="px-3 py-3 text-xs">{g.recipientEmail}</td>
                  <td className="px-3 py-3 text-right font-mono-tabular text-slate-500">{formatMoney(g.initialBalance, g.currency)}</td>
                  <td className="px-3 py-3 text-right font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">{formatMoney(g.currentBalance, g.currency)}</td>
                  <td className="px-4 py-3">
                    <StatusText label={g.active && g.currentBalance > 0 ? 'redeemable' : 'depleted'} tone={g.currentBalance > 0 ? 'success' : 'neutral'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'cms' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {pages.map((p) => (
            <div key={p.id} className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="capitalize">
                    {p.kind} · /{p.slug}
                  </span>
                  <StatusText label={p.status} tone={p.status === 'published' ? 'success' : 'warning'} />
                </div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mt-1.5">{p.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 line-clamp-3 leading-relaxed">{p.content}</p>
                <p className="text-[11px] text-slate-400 mt-3">SEO: {p.seoTitle}</p>
              </div>
              <div className="flex justify-end gap-2 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => openEditCms(p)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Pencil className="w-3 h-3" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => deleteCms(p)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-rose-600 border border-rose-200 dark:border-rose-900 rounded hover:bg-rose-50 dark:hover:bg-rose-950/30"
                >
                  <Trash2 className="w-3 h-3" /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={discModal} title="Create Discount Campaign" onClose={() => setDiscModal(false)}>
        <form onSubmit={createDiscount} className="space-y-4">
          <div>
            <label htmlFor="disc-code" className="block text-xs font-medium mb-1">Coupon Code</label>
            <input id="disc-code" required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="DIWALI20" className="w-full px-3 py-2 text-sm font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
          </div>
          <div>
            <label htmlFor="disc-title" className="block text-xs font-medium mb-1">Campaign Title</label>
            <input id="disc-title" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Festive 20% Off" className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="disc-type" className="block text-xs font-medium mb-1">Type</label>
              <select id="disc-type" value={discType} onChange={(e) => setDiscType(e.target.value as Discount['type'])} className="w-full px-2.5 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg">
                <option value="percentage">Percentage</option>
                <option value="fixed">Fixed Amount</option>
                <option value="free_shipping">Free Shipping</option>
                <option value="buy_x_get_y">Buy X Get Y</option>
              </select>
            </div>
            <div>
              <label htmlFor="disc-val" className="block text-xs font-medium mb-1">Value</label>
              <input id="disc-val" type="number" value={discVal} onChange={(e) => setDiscVal(e.target.value)} className="w-full px-3 py-2 text-sm font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
            </div>
            <div>
              <label htmlFor="disc-min" className="block text-xs font-medium mb-1">Min Order</label>
              <input id="disc-min" type="number" value={minOrder} onChange={(e) => setMinOrder(e.target.value)} className="w-full px-3 py-2 text-sm font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDiscModal(false)} className="px-4 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 text-xs font-medium bg-blue-600 text-white rounded-lg">Create Promotion</button>
          </div>
        </form>
      </Modal>

      <Modal open={gcModal} title="Issue Digital Gift Card" onClose={() => setGcModal(false)}>
        <form onSubmit={issueGiftCard} className="space-y-4">
          <div>
            <label htmlFor="gc-email" className="block text-xs font-medium mb-1">Recipient Email</label>
            <input id="gc-email" type="email" required value={gcEmail} onChange={(e) => setGcEmail(e.target.value)} placeholder="client@studio.com" className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
          </div>
          <div>
            <label htmlFor="gc-amt" className="block text-xs font-medium mb-1">Denomination ({store.defaultCurrency})</label>
            <input id="gc-amt" type="number" min="5" max="5000" required value={gcAmount} onChange={(e) => setGcAmount(e.target.value)} className="w-full px-3 py-2 text-sm font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setGcModal(false)} className="px-4 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 text-xs font-medium bg-blue-600 text-white rounded-lg">Issue & Email Code</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={cmsModal}
        title={editingPageId ? 'Edit CMS Page or Blog Post' : 'Create CMS Page or Blog Post'}
        onClose={() => setCmsModal(false)}
      >
        <form onSubmit={saveCms} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label htmlFor="cms-title" className="block text-xs font-medium mb-1">Title</label>
              <input id="cms-title" required value={pageTitle} onChange={(e) => setPageTitle(e.target.value)} placeholder="Studio Material Guide" className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
            </div>
            <div>
              <label htmlFor="cms-kind" className="block text-xs font-medium mb-1">Type</label>
              <select id="cms-kind" value={pageKind} onChange={(e) => setPageKind(e.target.value as 'page' | 'blog')} className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg">
                <option value="blog">Blog Post</option>
                <option value="page">Static Page</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="cms-body" className="block text-xs font-medium mb-1">Content</label>
            <textarea id="cms-body" rows={5} required value={pageContent} onChange={(e) => setPageContent(e.target.value)} className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCmsModal(false)} className="px-4 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 text-xs font-medium bg-blue-600 text-white rounded-lg">
              {editingPageId ? 'Save Changes' : 'Publish to Storefront'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
