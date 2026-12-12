import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { Alert } from '@/components/ui/alert';
import { createClient } from '@/lib/supabase/server';
import { requireOffice } from '@/lib/auth/session';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

export default async function MessagesPage({ params }: { params: { locale: Locale } }) {
  await requireOffice(params.locale, 'requests.view');
  const t = await getT(params.locale);
  const { data, error } = await createClient().from('contact_messages').select('id,created_at,name,email,phone,subject,message,status').order('created_at', { ascending: false }).limit(200);
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t('admin.messages.title')}</h1>
      {error && <Alert variant="error">{t('common.somethingWrong')}</Alert>}
      {!error && (data?.length ?? 0) === 0 ? <Alert variant="info">{t('admin.messages.empty')}</Alert> : (
        <TableWrap><Table>
          <THead><tr><TH>{t('admin.requests.date')}</TH><TH>{t('admin.messages.name')}</TH><TH>{t('admin.messages.contact')}</TH><TH>{t('admin.messages.subject')}</TH><TH>{t('admin.messages.message')}</TH></tr></THead>
          <tbody>{data?.map((m) => (
            <TR key={m.id}><TD>{formatDateTime(m.created_at, params.locale)}</TD><TD>{m.name}</TD>
              <TD dir="ltr">{m.email}{m.email && m.phone ? <br /> : null}{m.phone}</TD><TD>{m.subject ?? '—'}</TD><TD className="max-w-md whitespace-pre-wrap break-words">{m.message}</TD></TR>))}</tbody>
        </Table></TableWrap>
      )}
    </div>
  );
}
