import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle, StatCard } from '@/components/ui/card';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { saveExpenseAction, deleteExpenseAction } from './actions';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { money } from '@/lib/admin/calc';
import { one } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const cls = 'mt-1 block w-full rounded-lg border border-navy-100 bg-white px-3 py-2 text-sm';
const bahrainToday = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
const isDate = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

export default async function ExpensesPage({ params, searchParams }: { params: { locale: Locale }; searchParams: { from?: string; to?: string; cat?: string; ok?: string; err?: string } }) {
  const profile = await requireOffice(params.locale, 'expenses.view', 'expenses.manage');
  const t = await getT(params.locale); const L = params.locale; const sb = createClient();
  const manage = profile.permissions.includes('expenses.manage') || profile.role === 'super_admin';
  const today = bahrainToday(); const from = isDate(searchParams.from) ? searchParams.from! : `${today.slice(0, 7)}-01`; const to = isDate(searchParams.to) ? searchParams.to! : today;
  let q = sb.from('expenses').select('id,description,amount,expense_date,method,attachment_path,category_id,category:expense_categories(name_en)').gte('expense_date', from).lte('expense_date', to).order('expense_date', { ascending: false }).limit(500);
  if (searchParams.cat) q = q.eq('category_id', searchParams.cat);
  const [{ data: rows, error }, { data: cats }, pl] = await Promise.all([q, sb.from('expense_categories').select('id,name_en').eq('is_active', true).order('sort_order'), sb.rpc('profit_loss', { p_from: from, p_to: to })]);
  const p = (pl.data ?? {}) as Record<string, number & string & { category: string; amount: number }[]>;
  const n = (k: string) => Number((p as Record<string, unknown>)[k] ?? 0);
  const signed: Record<string, string> = {};
  for (const r of rows ?? []) if (r.attachment_path) { const { data } = await sb.storage.from('expense-files').createSignedUrl(r.attachment_path, 600); if (data) signed[r.id] = data.signedUrl; }
  const total = (rows ?? []).reduce((a, r) => a + Number(r.amount), 0);
  const methods = ['cash', 'bank_transfer', 'online', 'other'];
  const Form = ({ r }: { r?: NonNullable<typeof rows>[number] }) => (
    <form action={saveExpenseAction} encType="multipart/form-data" className="grid gap-3 sm:grid-cols-2"><input type="hidden" name="locale" value={L} />{r && <input type="hidden" name="id" value={r.id} />}
      <label className="text-sm font-medium">{t('a.f.category_id')} *<select name="category_id" defaultValue={r?.category_id ?? ''} required className={cls}><option value="" />{cats?.map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}</select></label>
      <label className="text-sm font-medium">{t('a.pay.amount')} *<input name="amount" type="number" step="0.001" min="0.001" defaultValue={r?.amount} required className={cls} dir="ltr" /></label>
      <label className="text-sm font-medium">{t('a.ex.date')} *<input name="expense_date" type="date" defaultValue={r?.expense_date ?? today} required className={cls} /></label>
      <label className="text-sm font-medium">{t('a.conv.method')}<select name="method" defaultValue={r?.method ?? 'cash'} className={cls}>{methods.map((m) => <option key={m} value={m}>{t(`a.method.${m}`)}</option>)}</select></label>
      <label className="text-sm font-medium sm:col-span-2">{t('a.ex.description')} *<input name="description" defaultValue={r?.description} required maxLength={200} className={cls} /></label>
      <label className="text-sm font-medium sm:col-span-2">{t('a.ex.attachment')}<input name="attachment" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className={cls} /></label>
      <div className="sm:col-span-2"><Button type="submit">{t('a.save')}</Button></div></form>);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">{t('a.nav.expenses')}</h1>{manage && <Link href={`/${L}/admin/manage/expense-categories`} className="rounded-lg border border-navy-100 px-3 py-2 text-sm font-medium">{t('a.res.expense-categories')}</Link>}</div>
      {searchParams.ok && <Alert variant="success">{t('a.saved')}</Alert>}{searchParams.err && <Alert variant="error">{t(`a.err.${searchParams.err}`)}</Alert>}{(error || pl.error) && <Alert variant="error">{t('common.somethingWrong')}</Alert>}
      <form method="get" className="flex flex-wrap items-end gap-2"><label className="text-sm">{t('a.bk.from')}<input type="date" name="from" defaultValue={from} className="mt-1 block h-9 rounded-lg border border-navy-100 px-2" /></label><label className="text-sm">{t('a.bk.to')}<input type="date" name="to" defaultValue={to} className="mt-1 block h-9 rounded-lg border border-navy-100 px-2" /></label>
        <select name="cat" defaultValue={searchParams.cat ?? ''} className="h-9 rounded-lg border border-navy-100 bg-white px-2 text-sm"><option value="">{t('a.ex.allCats')}</option>{cats?.map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}</select><button className="h-9 rounded-lg bg-royal-600 px-4 text-sm font-medium text-white">{t('a.bk.filter')}</button></form>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><StatCard label={t('a.ex.cargoRevenue')} value={money(n('cargo_revenue'))} /><StatCard label={t('a.ex.productRevenue')} value={money(n('product_revenue'))} /><StatCard label={t('a.ex.expenses')} value={money(n('expenses'))} /><StatCard label={t('a.ex.profit')} value={money(n('estimated_profit'))} /></div>
      <Card><CardHeader><CardTitle>{t('a.ex.plTitle')}</CardTitle></CardHeader><CardBody><dl className="grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
        <div className="flex justify-between"><dt>{t('a.ex.cargoRevenue')}</dt><dd dir="ltr">{money(n('cargo_revenue'))}</dd></div><div className="flex justify-between"><dt>{t('a.ex.cargoCollected')}</dt><dd dir="ltr">{money(n('cargo_collected'))}</dd></div>
        <div className="flex justify-between"><dt>{t('a.ex.productRevenue')}</dt><dd dir="ltr">{money(n('product_revenue'))}</dd></div><div className="flex justify-between"><dt>{t('a.ex.productCost')}</dt><dd dir="ltr">{money(n('product_cost'))}</dd></div>
        <div className="flex justify-between"><dt>{t('a.ex.productMargin')}</dt><dd dir="ltr">{money(n('product_margin'))}</dd></div><div className="flex justify-between"><dt>{t('a.ex.expenses')}</dt><dd dir="ltr">{money(n('expenses'))}</dd></div>
        <div className="flex justify-between font-bold"><dt>{t('a.ex.profit')}</dt><dd dir="ltr">{money(n('estimated_profit'))}</dd></div><div className="flex justify-between font-bold"><dt>{t('a.ex.collectedProfit')}</dt><dd dir="ltr">{money(n('collected_profit'))}</dd></div></dl>
        <p className="mt-3 text-xs text-navy-700/70">{t('a.ex.plNote')}</p></CardBody></Card>
      {manage && <Card><CardBody><details><summary className="cursor-pointer font-semibold text-royal-700">+ {t('a.ex.add')}</summary><div className="mt-4"><Form /></div></details></CardBody></Card>}
      {(rows?.length ?? 0) === 0 ? <Alert variant="info">{t('a.ex.none')}</Alert> : (
        <TableWrap><Table><THead><tr><TH>{t('a.ex.date')}</TH><TH>{t('a.f.category_id')}</TH><TH>{t('a.ex.description')}</TH><TH>{t('a.conv.method')}</TH><TH>{t('a.pay.amount')}</TH><TH>{t('a.ex.attachment')}</TH>{manage && <TH />}</tr></THead>
          <tbody>{rows!.map((r) => <TR key={r.id}><TD dir="ltr">{r.expense_date}</TD><TD>{one<{ name_en: string }>(r.category)?.name_en}</TD><TD>{r.description}</TD><TD>{t(`a.method.${r.method}`)}</TD><TD dir="ltr">{money(r.amount)}</TD><TD>{signed[r.id] ? <a className="text-royal-700 hover:underline" href={signed[r.id]} target="_blank" rel="noreferrer">{t('a.ex.open')}</a> : '—'}</TD>
            {manage && <TD className="w-32"><details><summary className="cursor-pointer text-royal-700">{t('a.edit')}</summary><div className="fixed inset-x-0 bottom-0 z-40 max-h-[80vh] overflow-y-auto border-t border-navy-100 bg-white p-5 shadow-2xl sm:inset-x-auto sm:end-6 sm:bottom-6 sm:w-[34rem] sm:rounded-xl sm:border"><Form r={r} />
              <form action={deleteExpenseAction} className="mt-3"><input type="hidden" name="locale" value={L} /><input type="hidden" name="id" value={r.id} /><Button type="submit" variant="danger" size="sm">{t('a.delete')}</Button></form></div></details></TD>}</TR>)}
            <TR><TD colSpan={4} className="font-semibold">{t('a.fin.total')}</TD><TD dir="ltr" className="font-bold">{money(total)}</TD><TD colSpan={manage ? 2 : 1} /></TR></tbody></Table></TableWrap>)}
    </div>
  );
}
