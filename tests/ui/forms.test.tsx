import { describe, expect, it, beforeAll, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { renderApp, loadRealData } from './helpers';
import { BookingForm } from '@/components/public/booking-form';
import { TrackPanel } from '@/components/public/track-panel';
import { PaymentProofForm } from '@/components/public/payment-proof-form';
import { ContactForm } from '@/components/public/contact-form';

const sql = (q: string) => execSync(`su postgres -c "psql -d bhc_test -Atc \\"${q}\\""`).toString().trim();
let data: Awaited<ReturnType<typeof loadRealData>>;
beforeAll(async () => { data = await loadRealData(); });
const run = String(Date.now()).slice(-6);
const phoneFor = (n: number) => `+9733${run.slice(0, 1)}${n}${run.slice(1)}`.slice(0, 13);
const milk = () => data.categories[0].items.find((i) => i.name_en === 'Milk Powder')!;
const seedCart = (extra: object[] = []) => localStorage.setItem('bhc_cart_v1', JSON.stringify([
  { key: `cargo:${milk().id}`, type: 'cargo', refId: milk().id, quantity: 4, names: { en: 'Milk Powder', ar: 'حليب بودرة' }, notes: 'Nido' },
  { key: 'custom:m', type: 'custom', quantity: 2, names: { en: 'Prayer mats' } }, ...extra]));
const apiCalls = () => (fetchSpy.mock.calls as any[]).filter((c) => String(c[0]).includes('/api/booking-requests'));
let fetchSpy: ReturnType<typeof vi.spyOn>;
const mountBooking = (locale: 'en' | 'ur' | 'ar' = 'en') => { fetchSpy = vi.spyOn(globalThis, 'fetch'); return renderApp(<BookingForm destinations={data.destinations} boxSizes={data.boxSizes} modes={data.modes} />, locale); };

async function fillAll(user: ReturnType<typeof userEvent.setup>, phone = '+973 3311 1222') {
  await user.type(screen.getByLabelText(/^Sender Name/), 'Mohammad Kashif');
  await user.type(screen.getAllByLabelText(/^Mobile Number/)[0], phone);
  await user.type(screen.getByLabelText(/^CPR Number/), '900101234');
  await user.type(screen.getAllByLabelText(/^Complete Address/)[0], 'Flat 1, Building 2, Manama');
  await user.type(screen.getByLabelText(/^Receiver Name/), 'Ahmed Raza Khan');
  await user.type(screen.getAllByLabelText(/^Mobile Number/)[1], '+92 300 1234567');
  await user.type(screen.getAllByLabelText(/^Complete Address/)[1], 'House 5, Gulberg');
  await user.type(screen.getByLabelText(/^District/), 'Lahore');
  await user.selectOptions(screen.getByLabelText(/^Destination Country/), 'PK');
  const lahore = data.destinations.find((d) => d.code === 'PK')!.cities.find((c) => c.name_en === 'Lahore')!;
  await user.selectOptions(screen.getByLabelText(/^Destination City/), lahore.id);
  await user.type(screen.getByLabelText(/^Number of Boxes/), '3');
  await user.type(screen.getByLabelText(/^Total Weight/), '45.5');
  await user.selectOptions(screen.getByLabelText(/^Box Size/), 'medium');
  await user.selectOptions(screen.getByLabelText(/^Shipping Mode/), 'door_to_door');
}

describe('Booking form', () => {
  it('has every required section and field from the spec', () => {
    seedCart(); mountBooking();
    for (const l of ['Sender Name', 'Mobile Number', 'CPR Number', 'Complete Address', 'Country', 'Email', 'Receiver Name', 'City', 'Village', 'District', 'Nearest Landmark', 'Police Station / P.S.', 'Destination Country', 'Destination City', 'Number of Boxes', 'Total Weight (KG)', 'Box Size', 'Shipping Mode', 'Special Instructions'])
      expect(screen.getAllByLabelText(new RegExp(`^${l.replace(/[()/.]/g, '\\$&')}`)).length, l).toBeGreaterThan(0);
    expect(screen.getByLabelText(/^Destination Country/).querySelectorAll('option')).toHaveLength(4);        // placeholder + PK, IN, BD
    const sizes = [...screen.getByLabelText(/^Box Size/).querySelectorAll('option')].map((o) => o.textContent);
    expect(sizes).toEqual(['Select…', 'Small', 'Medium', 'Large', 'Extra Large']);
    const modes = [...screen.getByLabelText(/^Shipping Mode/).querySelectorAll('option')].map((o) => o.textContent);
    expect(modes).toEqual(['Select…', 'Door-to-Door', 'Office-to-Office', 'Airport-to-Airport']);
  });

  it('empty submit: shows field errors, focuses the first bad field, sends NOTHING', async () => {
    const user = userEvent.setup(); seedCart(); mountBooking();
    await user.click(screen.getByRole('button', { name: /SUBMIT BOOKING REQUEST/ }));
    expect(await screen.findByText('Please fix the highlighted fields.')).toBeInTheDocument();
    expect(screen.getAllByText('This field is required.').length).toBeGreaterThanOrEqual(6);
    expect(screen.getByText('CPR must be exactly 9 digits.')).toBeInTheDocument();
    expect(screen.getByText('Select a city or choose “Other”.')).toBeInTheDocument();
    expect(apiCalls()).toHaveLength(0);
    await waitFor(() => expect(screen.getByLabelText(/^Sender Name/)).toHaveFocus());
  });

  it('errors clear as the user fixes each field', async () => {
    const user = userEvent.setup(); seedCart(); mountBooking();
    await user.click(screen.getByRole('button', { name: /SUBMIT BOOKING REQUEST/ }));
    await screen.findByText('CPR must be exactly 9 digits.');
    await user.type(screen.getByLabelText(/^CPR Number/), '900101234');
    expect(screen.queryByText('CPR must be exactly 9 digits.')).not.toBeInTheDocument();
  });

  it('no cargo items: warns and links to the catalogue; submit is refused', async () => {
    const user = userEvent.setup(); mountBooking();
    expect(await screen.findByText(/No cargo items selected yet\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Choose items' })).toHaveAttribute('href', '/en/items');
    await fillAll(user); await user.click(screen.getByRole('button', { name: /SUBMIT BOOKING REQUEST/ }));
    expect(await screen.findByText('Please fix the highlighted fields.')).toBeInTheDocument();
    expect(screen.getByText(/No cargo items selected yet\./).closest('[role="alert"]')).not.toBeNull();   // item warning turns into an error alert
    expect(apiCalls()).toHaveLength(0);
  });

  it('cart items appear in the form (no re-typing), grouped, with quantities', async () => {
    seedCart([{ key: 'product:p', type: 'product', refId: milk().id, quantity: 1, names: { en: 'Medium Carton Box' }, unitPrice: 1.5 }]); mountBooking();
    expect(await screen.findByText('Milk Powder')).toBeInTheDocument();
    expect(screen.getByText('Prayer mats')).toBeInTheDocument(); expect(screen.getByText('(Nido)')).toBeInTheDocument();
    expect(screen.getByText('Products from Bright Hope Cargo')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit items' })).toHaveAttribute('href', '/en/items');
  });

  it('"Other city" reveals a text box; picking a city pre-fills the receiver city', async () => {
    const user = userEvent.setup(); seedCart(); mountBooking();
    await user.selectOptions(screen.getByLabelText(/^Destination Country/), 'IN');
    await user.selectOptions(screen.getByLabelText(/^Destination City/), 'other');
    expect(screen.getByPlaceholderText('Type the city name')).toBeInTheDocument();
    const mumbai = data.destinations.find((d) => d.code === 'IN')!.cities.find((c) => c.name_en === 'Mumbai')!;
    await user.selectOptions(screen.getByLabelText(/^Destination City/), mumbai.id);
    expect(screen.queryByPlaceholderText('Type the city name')).not.toBeInTheDocument();
    expect(screen.getAllByLabelText(/^City/).find((e) => (e as HTMLInputElement).value === 'Mumbai')).toBeTruthy();
  });

  it('complete submission saves a REAL database record and shows the confirmation', async () => {
    const user = userEvent.setup(); seedCart(); mountBooking();
    const p1 = phoneFor(1); await fillAll(user, p1);
    await user.click(screen.getByRole('button', { name: /SUBMIT BOOKING REQUEST/ }));
    expect(await screen.findByText('Your request has been successfully sent to BRIGHT HOPE CARGO.', {}, { timeout: 10000 })).toBeInTheDocument();
    expect(screen.getByText('Our office will contact you for confirmation.')).toBeInTheDocument();
    const ref = screen.getByTestId('reference').textContent!;
    expect(ref).toMatch(/^RQ-\d{2}-\d{6}-[0-9A-F]{4}$/);
    expect(screen.getByText(/Date:/)).toBeInTheDocument();
    const wa = screen.getAllByRole('link', { name: /Contact us on WhatsApp/ });
    expect(wa.map((a) => (a as HTMLAnchorElement).href.split('?')[0])).toEqual(['https://wa.me/97333690224', 'https://wa.me/97333834625']);
    expect((wa[0] as HTMLAnchorElement).href).toContain(encodeURIComponent(ref));
    expect(JSON.parse(localStorage.getItem('bhc_cart_v1') ?? '[]')).toHaveLength(0);               // cart cleared after success
    // …and it is really in the database, available to admin as a pending request:
    expect(sql(`select status||'|'||sender_name||'|'||sender_phone||'|'||box_count||'|'||total_weight_kg||'|'||(select count(*) from booking_request_items i where i.request_id=r.id) from booking_requests r where request_number='${ref}'`)).toBe(`new|Mohammad Kashif|${p1}|3|45.500|2`);
  });

  it('double-clicking submit sends ONE request and creates ONE record', async () => {
    const user = userEvent.setup(); seedCart(); mountBooking();
    const p2 = phoneFor(2); await fillAll(user, p2);
    await user.dblClick(screen.getByRole('button', { name: /SUBMIT BOOKING REQUEST/ }));
    await screen.findByTestId('reference', {}, { timeout: 10000 });
    expect(apiCalls()).toHaveLength(1);
    expect(sql(`select count(*) from booking_requests where sender_phone='${p2}'`)).toBe('1');
  });

  it('a stale/removed catalogue item is reported clearly (server re-validates every id)', async () => {
    const user = userEvent.setup();
    localStorage.setItem('bhc_cart_v1', JSON.stringify([{ key: 'cargo:ghost', type: 'cargo', refId: '00000000-0000-4000-8000-000000000000', quantity: 1, names: { en: 'Ghost item' } }]));
    mountBooking(); const p3 = phoneFor(3); await fillAll(user, p3);
    await user.click(screen.getByRole('button', { name: /SUBMIT BOOKING REQUEST/ }));
    expect(await screen.findByText('Some selections are no longer available. Please refresh the page and try again.', {}, { timeout: 10000 })).toBeInTheDocument();
    expect(sql(`select count(*) from booking_requests where sender_phone='${p3}'`)).toBe('0');
  });

  it('Arabic and Urdu render translated labels', () => {
    seedCart(); const { unmount } = mountBooking('ar');
    expect(screen.getByRole('button', { name: /إرسال طلب الحجز/ })).toBeInTheDocument(); expect(screen.getByLabelText(/^اسم المرسل/)).toBeInTheDocument(); unmount();
    mountBooking('ur'); expect(screen.getByRole('button', { name: /بکنگ کی درخواست بھیجیں/ })).toBeInTheDocument(); expect(screen.getByLabelText(/^بھیجنے والے کا نام/)).toBeInTheDocument();
  });
});

describe('Track panel (real API)', () => {
  const ref = () => readFileSync('/tmp/ref1', 'utf8').trim();
  it('finds a real shipment by S.No and shows privacy-masked details + timeline', async () => {
    const user = userEvent.setup(); renderApp(<TrackPanel />);
    await user.type(screen.getByRole('textbox'), 'bk-26-000034'); await user.click(screen.getByRole('button', { name: 'Track' }));
    const result = await screen.findByTestId('track-result', {}, { timeout: 10000 });
    expect(within(result).getByTestId('status')).toHaveTextContent('Packed');
    expect(within(result).getByText('M**** K****')).toBeInTheDocument(); expect(within(result).getByText('A**** R*** K***')).toBeInTheDocument();
    expect(result.textContent).not.toMatch(/Mohammad|Kashif|Ahmed|Raza|900101234|House 5/);
    for (const l of ['Booking Date', 'Sender', 'Receiver', 'Destination', 'Boxes', 'Weight', 'Estimated Delivery', 'Shipment Timeline', 'Latest update']) expect(result.textContent).toContain(l);
    expect(result.textContent).toContain('Pakistan — Karachi'); expect(result.textContent).toContain('Booking Received');
  });
  it('finds by Reference Number and by Tracking Number', async () => {
    const user = userEvent.setup(); const { unmount } = renderApp(<TrackPanel initialQuery={ref()} />);
    expect(await screen.findByTestId('track-result', {}, { timeout: 10000 })).toBeInTheDocument(); unmount();
    renderApp(<TrackPanel />); await user.type(screen.getByRole('textbox'), 'BHC2612000001ZZ1'); await user.click(screen.getByRole('button', { name: 'Track' }));
    expect(await within(await screen.findByTestId('track-result', {}, { timeout: 10000 })).findByText('BHC2612000001ZZ1')).toBeInTheDocument();
  });
  it('unknown number → clear message, NO invented result', async () => {
    const user = userEvent.setup(); renderApp(<TrackPanel />);
    await user.type(screen.getByRole('textbox'), 'BK-26-999999'); await user.click(screen.getByRole('button', { name: 'Track' }));
    expect(await screen.findByText(/We could not find a shipment with that number/, {}, { timeout: 10000 })).toBeInTheDocument();
    expect(screen.queryByTestId('track-result')).not.toBeInTheDocument();
  });
  it('too-short input is rejected without calling the API', async () => {
    const user = userEvent.setup(); fetchSpy = vi.spyOn(globalThis, 'fetch'); renderApp(<TrackPanel />);
    await user.type(screen.getByRole('textbox'), 'ab'); await user.click(screen.getByRole('button', { name: 'Track' }));
    expect(await screen.findByText('Please enter at least 4 characters.')).toBeInTheDocument();
    expect((fetchSpy.mock.calls as any[]).filter((c) => String(c[0]).includes('/api/track'))).toHaveLength(0);
  });
  it('Arabic: statuses and labels are translated', async () => {
    const user = userEvent.setup(); renderApp(<TrackPanel />, 'ar');
    await user.type(screen.getByRole('textbox'), 'BK-26-000034'); await user.click(screen.getByRole('button', { name: 'تتبّع' }));
    const result = await screen.findByTestId('track-result', {}, { timeout: 10000 });
    expect(within(result).getByTestId('status')).toHaveTextContent('تم التغليف'); expect(result.textContent).toContain('الجدول الزمني للشحنة'); expect(result.textContent).toContain('باكستان');
  });
});

describe('Payment proof form', () => {
  const png = () => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])], 'receipt.png', { type: 'image/png' });
  const fill = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.type(screen.getByLabelText(/^Booking S\.No/), 'BK-26-000034'); await user.type(screen.getByLabelText(/^Customer Name/), 'Mohammad Kashif');
    await user.type(screen.getByLabelText(/^Payment Amount/), '35.500'); await user.type(screen.getByLabelText(/^Transaction Reference/), 'TXN123'); await user.type(screen.getByLabelText(/^Notes/), 'paid');
  };
  it('requires every mandatory field and a file; sends nothing when invalid', async () => {
    const user = userEvent.setup(); fetchSpy = vi.spyOn(globalThis, 'fetch'); renderApp(<PaymentProofForm />);
    await user.click(screen.getByRole('button', { name: 'Submit payment proof' }));
    expect(screen.getAllByText('This field is required.').length).toBeGreaterThanOrEqual(3); expect(screen.getByText('Enter a valid amount.')).toBeInTheDocument();
    expect((fetchSpy.mock.calls as any[]).filter((c) => String(c[0]).includes('/api/payment'))).toHaveLength(0);
  });
  it('rejects wrong file types and files over 5 MB in the browser', async () => {
    const user = userEvent.setup({ applyAccept: false }); renderApp(<PaymentProofForm />); await fill(user);
    await user.upload(screen.getByLabelText(/^Payment Screenshot/), new File(['x'], 'a.exe', { type: 'application/x-msdownload' }));
    await user.click(screen.getByRole('button', { name: 'Submit payment proof' }));
    expect(await screen.findByText('Please upload a JPG, PNG, WebP or PDF file.')).toBeInTheDocument();
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' });
    await user.upload(screen.getByLabelText(/^Payment Screenshot/), big);
    await user.click(screen.getByRole('button', { name: 'Submit payment proof' }));
    expect(await screen.findByText('The file is larger than 5 MB.')).toBeInTheDocument();
  });
  it('valid submission posts multipart data and shows "Pending Verification" (never "paid")', async () => {
    const user = userEvent.setup();
    fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ submissionNumber: 'PP-26-000099', matched: true, duplicate: false, status: 'pending' }), { status: 200 }));
    renderApp(<PaymentProofForm />); await fill(user);
    await user.upload(screen.getByLabelText(/^Payment Screenshot/), png());
    await user.click(screen.getByRole('button', { name: 'Submit payment proof' }));
    expect(await screen.findByText('Payment proof received')).toBeInTheDocument();
    expect(screen.getByText(/Pending Verification/)).toBeInTheDocument(); expect(screen.getByText('PP-26-000099')).toBeInTheDocument();
    const body = (fetchSpy.mock.calls[0][1] as RequestInit).body as FormData;
    expect(body.get('booking_ref')).toBe('BK-26-000034'); expect(body.get('amount')).toBe('35.500'); expect((body.get('file') as File).name).toBe('receipt.png');
  });
  it('tells the customer when the booking number could not be matched', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ submissionNumber: 'PP-26-000100', matched: false }), { status: 200 }));
    renderApp(<PaymentProofForm />); await fill(user); await user.upload(screen.getByLabelText(/^Payment Screenshot/), png());
    await user.click(screen.getByRole('button', { name: 'Submit payment proof' }));
    expect(await screen.findByText(/could not match that booking number/)).toBeInTheDocument();
  });
});

describe('Contact form (real API)', () => {
  it('validates, then saves a real message', async () => {
    const who = `UI Test ${Date.now()}`;
    const user = userEvent.setup(); renderApp(<ContactForm />);
    await user.click(screen.getByRole('button', { name: 'Send message' }));
    expect(screen.getAllByText('This field is required.').length).toBeGreaterThanOrEqual(2); expect(screen.getByText('Please provide an email or phone number.')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Your Name/), who); await user.type(screen.getByLabelText(/^Email/), 'ui.test@example.com');
    await user.type(screen.getByLabelText(/^Message/), 'Hello from the automated UI test.');
    await user.click(screen.getByRole('button', { name: 'Send message' }));
    expect(await screen.findByText('Message sent', {}, { timeout: 10000 })).toBeInTheDocument();
    expect(sql(`select count(*) from contact_messages where name='${who}' and email='ui.test@example.com'`)).toBe('1');
  });
});
