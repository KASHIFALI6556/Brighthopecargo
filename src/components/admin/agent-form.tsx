import { Button } from '@/components/ui/button';

type T = (k: string) => string;
const cls = 'mt-1 block w-full rounded-lg border border-navy-100 bg-white px-3 py-2 text-sm';
export const AGENT_PERMS = ['status', 'book', 'manifest', 'deliver', 'payments', 'notes'] as const;
export interface AgentRow { id: string; full_name: string | null; phone: string | null; address?: string | null; company_name: string | null; destination_id: string | null; commission_rate: number | string; is_all_hubs: boolean }

/** Shared by "create agent" (with account fields) and "edit agent". */
export function AgentForm({ action, locale, t, hubs, destinations, selectedHubs, a, perms, canEditPerms }: { action: (fd: FormData) => Promise<void>; locale: string; t: T; hubs: { id: string; code: string; name: string }[]; destinations: { id: string; name_en: string }[]; selectedHubs: string[]; a?: AgentRow; perms?: string[]; canEditPerms?: boolean }) {
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2"><input type="hidden" name="locale" value={locale} />{a && <input type="hidden" name="id" value={a.id} />}
      <label className="text-sm font-medium">{t('a.st.fullName')} *<input name="full_name" defaultValue={a?.full_name ?? ''} required className={cls} /></label>
      <label className="text-sm font-medium">{t('a.cu.col.mobile')}<input name="phone" defaultValue={a?.phone ?? ''} className={cls} dir="ltr" /></label>
      <label className="text-sm font-medium sm:col-span-2">{t('a.agp.address')}<input name="address" defaultValue={a?.address ?? ''} maxLength={300} className={cls} /></label>
      <label className="text-sm font-medium sm:col-span-2">{t('a.agp.photo')}<input name="avatar" type="file" accept="image/jpeg,image/png,image/webp" className={cls} /></label>
      {!a && <><label className="text-sm font-medium">{t('a.st.username')} *<input name="username" required pattern="[a-z0-9_.\-]{3,32}" className={cls} dir="ltr" /></label>
        <label className="text-sm font-medium">{t('a.cu.col.email')} *<input name="email" type="email" required className={cls} dir="ltr" /></label>
        <label className="text-sm font-medium sm:col-span-2">{t('a.st.tempPassword')} *<input name="password" required minLength={8} autoComplete="new-password" className={cls} dir="ltr" /><span className="text-xs text-navy-700/70">{t('a.st.tempHint')}</span></label></>}
      <label className="text-sm font-medium">{t('a.ag.company')}<input name="company_name" defaultValue={a?.company_name ?? ''} className={cls} /></label>
      <label className="text-sm font-medium">{t('a.ag.country')}<select name="destination_id" defaultValue={a?.destination_id ?? ''} className={cls}><option value="" />{destinations.map((d) => <option key={d.id} value={d.id}>{d.name_en}</option>)}</select></label>
      <label className="text-sm font-medium">{t('a.ag.commission')} %<input name="commission_rate" type="number" step="0.01" min="0" max="100" defaultValue={a?.commission_rate ?? 0} className={cls} dir="ltr" /></label>
      <label className="flex items-center gap-2 pt-6 text-sm font-medium"><input type="checkbox" name="is_all_hubs" defaultChecked={a?.is_all_hubs} />{t('a.ag.allHubs')}</label>
      <fieldset className="sm:col-span-2"><legend className="text-sm font-medium">{t('a.ag.hubs')}</legend><div className="mt-2 flex flex-wrap gap-4">{hubs.map((h) => <label key={h.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="hub_ids" value={h.id} defaultChecked={selectedHubs.includes(h.id)} />{h.name} <span className="text-xs text-navy-700/60" dir="ltr">{h.code}</span></label>)}</div></fieldset>
      {canEditPerms && <fieldset className="sm:col-span-2"><legend className="text-sm font-medium">{t('a.agp.perms')}</legend><input type="hidden" name="perms_present" value="1" /><div className="mt-2 flex flex-wrap gap-4">{AGENT_PERMS.map((x) => <label key={x} className="flex items-center gap-2 text-sm"><input type="checkbox" name="perms" value={`agent.${x}`} defaultChecked={perms ? perms.includes(`agent.${x}`) : true} />{t(`a.agp.perm.${x}`)}</label>)}</div></fieldset>}
      <div className="sm:col-span-2"><Button type="submit">{t('a.save')}</Button></div></form>
  );
}
