import { notFound } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { Card, CardBody } from '@/components/ui/card';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { ResourceForm } from '@/components/admin/resource-form';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { RESOURCES, type Field } from '@/lib/admin/resources';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

export default async function ManagePage({ params, searchParams }: { params: { locale: Locale; resource: string }; searchParams: { ok?: string; err?: string } }) {
  const res = RESOURCES[params.resource]; if (!res) notFound();
  const profile = await requireOffice(params.locale, res.manage, ...(res.view ?? []));
  const canManage = profile.permissions.includes(res.manage) || profile.role === 'super_admin';
  const t = await getT(params.locale); const sb = createClient();
  const { data, error } = await sb.from(res.table).select('*').order(res.order, { ascending: res.ascending ?? true }).limit(500);
  const rows = (data ?? []) as Record<string, unknown>[];
  const optionSets: Record<string, { value: string; label: string }[]> = {};
  for (const f of res.fields) if (f.options) {
    const { data: o } = await sb.from(f.options.table).select(`${f.options.value},${f.options.label}`).limit(500);
    optionSets[f.name] = ((o ?? []) as unknown as Record<string, string>[]).map((x) => ({ value: x[f.options!.value], label: x[f.options!.label] }));
  }
  const listFields = res.fields.filter((f) => f.list);
  const show = (f: Field, v: unknown) => {
    if (f.type === 'bool') return v ? '✓' : '—';
    if (f.type === 'datetime') return v ? new Date(String(v)).toLocaleString('en-GB', { timeZone: 'Asia/Bahrain' }) : '—';
    if (f.type === 'select') return optionSets[f.name]?.find((o) => o.value === v)?.label ?? '—';
    return v === null || v === undefined || v === '' ? '—' : String(v).slice(0, 80);
  };
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t(`a.res.${res.slug}`)}</h1>
      {searchParams.ok && <Alert variant="success">{t('a.saved')}</Alert>}
      {searchParams.err && <Alert variant="error">{t(`a.err.${searchParams.err}`)}</Alert>}
      {error && <Alert variant="error">{t('common.somethingWrong')}</Alert>}
      {canManage && <Card><CardBody><details><summary className="cursor-pointer font-semibold text-royal-700">+ {t('a.add')}</summary><div className="mt-4"><ResourceForm res={res} locale={params.locale} t={t} options={optionSets} /></div></details></CardBody></Card>}
      <TableWrap><Table><THead><tr>{listFields.map((f) => <TH key={f.name}>{t(`a.f.${f.name}`)}</TH>)}{canManage && <TH />}</tr></THead>
        <tbody>{rows.length === 0 && <TR><TD colSpan={listFields.length + 1}>{t('a.none')}</TD></TR>}
          {rows.map((r) => <TR key={String(r.id)}>{listFields.map((f) => <TD key={f.name} dir={f.ltr ? 'ltr' : undefined}>{show(f, r[f.name])}</TD>)}
            {canManage && <TD className="w-28"><details><summary className="cursor-pointer text-royal-700">{t('a.edit')}</summary>
              <div className="fixed inset-x-0 bottom-0 z-40 max-h-[80vh] overflow-y-auto border-t border-navy-100 bg-white p-5 shadow-2xl sm:inset-x-auto sm:end-6 sm:bottom-6 sm:w-[34rem] sm:rounded-xl sm:border"><ResourceForm res={res} locale={params.locale} t={t} options={optionSets} row={r} /></div></details></TD>}</TR>)}</tbody></Table></TableWrap>
    </div>
  );
}
