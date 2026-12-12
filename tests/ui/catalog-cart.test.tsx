import { describe, expect, it, beforeAll } from 'vitest';
import { screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp, loadRealData } from './helpers';
import { ItemsCatalog } from '@/components/public/items-catalog';
import { CartView } from '@/components/public/cart-view';
import { HeaderNav } from '@/components/layout/header-nav';
import type { CargoCategory } from '@/lib/data/public';

let categories: CargoCategory[] = [];
beforeAll(async () => { ({ categories } = await loadRealData()); });
const cardOf = (name: string) => screen.getByText(name).closest('.rounded-xl') as HTMLElement;
const stored = () => JSON.parse(localStorage.getItem('bhc_cart_v1') ?? '[]');

describe('Cargo items catalogue (real DB data)', () => {
  it('shows all 7 categories and 55 items, each with an Add button', async () => {
    renderApp(<ItemsCatalog categories={categories} />);
    expect(categories.map((c) => c.name_en)).toEqual(['Foods', 'Clothes', 'Kitchen', 'Electronics', 'Cosmetics', 'Other', 'Furniture']);
    expect(screen.getAllByRole('button', { name: /^Add$/ })).toHaveLength(55);
  });

  it('search filters items (English and Arabic names)', async () => {
    const user = userEvent.setup();
    const { unmount } = renderApp(<ItemsCatalog categories={categories} />);
    await user.type(screen.getByRole('searchbox'), 'milk');
    expect(screen.getAllByRole('button', { name: /^Add$/ })).toHaveLength(1);
    expect(screen.getByText('Milk Powder')).toBeInTheDocument();
    await user.clear(screen.getByRole('searchbox')); await user.type(screen.getByRole('searchbox'), 'zzzz');
    expect(screen.getByText('No items match your search.')).toBeInTheDocument();
    unmount();
    renderApp(<ItemsCatalog categories={categories} />, 'ar');
    await user.type(screen.getByRole('searchbox'), 'حليب');
    expect(screen.getAllByRole('button', { name: /^إضافة$/ })).toHaveLength(1);
  });

  it('category chips narrow the list', async () => {
    const user = userEvent.setup();
    renderApp(<ItemsCatalog categories={categories} />);
    await user.click(screen.getByRole('tab', { name: 'Foods' }));
    expect(screen.getAllByRole('button', { name: /^Add$/ })).toHaveLength(10);
    await user.click(screen.getByRole('tab', { name: 'Furniture' }));
    expect(screen.getAllByRole('button', { name: /^Add$/ })).toHaveLength(5);
  });

  it('add → quantity +/- → note → remove, all persisted to the cart', async () => {
    const user = userEvent.setup();
    renderApp(<ItemsCatalog categories={categories} />);
    await user.type(screen.getByRole('searchbox'), 'milk');
    await user.click(screen.getByRole('button', { name: /^Add$/ }));
    await waitFor(() => expect(stored()).toHaveLength(1));
    expect(stored()[0]).toMatchObject({ type: 'cargo', quantity: 1, names: { en: 'Milk Powder', ar: 'حليب بودرة', ur: 'دودھ پاؤڈر' } });
    const card = () => within(cardOf('Milk Powder'));
    await user.click(card().getByRole('button', { name: 'Increase quantity' })); await user.click(card().getByRole('button', { name: 'Increase quantity' }));
    await waitFor(() => expect(stored()[0].quantity).toBe(3));
    await user.click(card().getByRole('button', { name: 'Decrease quantity' }));
    await waitFor(() => expect(stored()[0].quantity).toBe(2));
    await user.click(card().getByRole('button', { name: /Note \(optional\)/ }));
    await user.type(card().getByPlaceholderText('Note (optional)'), 'Nido 400g');
    await waitFor(() => expect(stored()[0].notes).toBe('Nido 400g'));
    await user.click(card().getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(stored()).toHaveLength(0));
    expect(screen.getByRole('button', { name: /^Add$/ })).toBeInTheDocument();
  });

  it('decreasing quantity below 1 removes the item', async () => {
    const user = userEvent.setup();
    renderApp(<ItemsCatalog categories={categories} />);
    await user.type(screen.getByRole('searchbox'), 'towel'); await user.click(screen.getByRole('button', { name: /^Add$/ }));
    await user.click(within(cardOf('Towel')).getByRole('button', { name: 'Decrease quantity' }));
    await waitFor(() => expect(stored()).toHaveLength(0));
  });

  it('custom item: validates name, then adds with the chosen quantity', async () => {
    const user = userEvent.setup();
    renderApp(<ItemsCatalog categories={categories} />);
    await user.click(screen.getByRole('button', { name: 'Add custom item' }));
    expect(screen.getByText('This field is required.')).toBeInTheDocument(); expect(stored()).toHaveLength(0);
    await user.type(screen.getByLabelText('Item name'), 'Prayer mats');
    const box = screen.getAllByRole('textbox', { name: 'Quantity' }).at(-1)!;   // custom form stepper
    await user.clear(box); await user.type(box, '5');
    await user.click(screen.getByRole('button', { name: 'Add custom item' }));
    await waitFor(() => expect(stored()).toHaveLength(1));
    expect(stored()[0]).toMatchObject({ type: 'custom', quantity: 5, names: { en: 'Prayer mats' } });
  });

  it('header cart badge follows the cart', async () => {
    const user = userEvent.setup();
    renderApp(<><HeaderNav locale="en" links={[{ href: '/home', label: 'Home' }]} labels={{ menu: 'Menu', cart: 'Cart', close: 'Close' }} /><ItemsCatalog categories={categories} /></>);
    expect(screen.getByRole('link', { name: 'Cart (0)' })).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /^Add$/ })[0]); await user.click(screen.getAllByRole('button', { name: /^Add$/ })[0]);
    expect(await screen.findByRole('link', { name: 'Cart (2)' })).toBeInTheDocument();
  });

  it('cart survives a reload (hydrates from localStorage) and ignores tampered storage', async () => {
    localStorage.setItem('bhc_cart_v1', JSON.stringify([{ key: 'cargo:x', type: 'cargo', refId: categories[0].items[0].id, quantity: 2, names: { en: 'Milk Powder' } }, { type: 'evil' }, 'junk']));
    renderApp(<HeaderNav locale="en" links={[]} labels={{ menu: 'Menu', cart: 'Cart', close: 'Close' }} />);
    expect(await screen.findByRole('link', { name: 'Cart (2)' })).toBeInTheDocument();
  });
});

describe('Cart page', () => {
  const U = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
  const seed = () => localStorage.setItem('bhc_cart_v1', JSON.stringify([
    { key: `cargo:${U(1)}`, type: 'cargo', refId: U(1), quantity: 2, names: { en: 'Milk Powder', ar: 'حليب بودرة' }, category: { en: 'Foods' } },
    { key: 'custom:a', type: 'custom', quantity: 1, names: { en: 'Prayer mats' } },
    { key: `product:${U(2)}`, type: 'product', refId: U(2), quantity: 4, names: { en: 'Medium Carton Box' }, unitPrice: 1.5, currency: 'BHD' },
    { key: `product:${U(3)}`, type: 'product', refId: U(3), quantity: 1, names: { en: 'Packing Tape' }, unitPrice: null },
    { key: `packing:${U(4)}`, type: 'packing', refId: U(4), quantity: 1, names: { en: 'Packing & Bubble Wrap' } },
  ]));

  it('separates cargo contents, products and packing; totals only priced products', async () => {
    seed(); renderApp(<CartView packingOptions={[]} />);
    expect(await screen.findByText('Cargo contents')).toBeInTheDocument();
    expect(screen.getByText('Products from Bright Hope Cargo')).toBeInTheDocument();
    expect(screen.getByText('Optional packing services')).toBeInTheDocument();
    expect(screen.getByText('BHD 6.000', { selector: 'strong' })).toBeInTheDocument();           // 1.5 × 4; unpriced tape excluded
    expect(screen.getByText('Price on request')).toBeInTheDocument();
  });

  it('changing quantity updates the subtotal; removing a line works; proceed goes to booking', async () => {
    const user = userEvent.setup(); seed(); renderApp(<CartView packingOptions={[]} />);
    const row = (await screen.findByText('Medium Carton Box')).closest('li')!;
    await user.click(within(row).getByRole('button', { name: 'Increase quantity' }));
    expect(await screen.findByText('BHD 7.500', { selector: 'strong' })).toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: /Remove: Medium Carton Box/ }));
    await waitFor(() => expect(screen.queryByText('Medium Carton Box')).not.toBeInTheDocument());
    expect(screen.getByRole('link', { name: /Proceed to booking/ })).toHaveAttribute('href', '/en/book');
  });

  it('with no cargo contents the proceed button sends you to choose items instead', async () => {
    localStorage.setItem('bhc_cart_v1', JSON.stringify([{ key: `product:${U(2)}`, type: 'product', refId: U(2), quantity: 1, names: { en: 'Box' }, unitPrice: 1 }]));
    renderApp(<CartView packingOptions={[]} />);
    expect(await screen.findByText('Add at least one cargo item before booking.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Proceed to booking/ })).not.toBeInTheDocument();
  });

  it('empty cart shows guidance and links', async () => {
    renderApp(<CartView packingOptions={[]} />);
    expect(await screen.findByText('Your cart is empty.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse cargo items' })).toHaveAttribute('href', '/en/items');
  });

  it('Arabic renders translated labels', async () => {
    seed(); renderApp(<CartView packingOptions={[]} />, 'ar');
    expect(await screen.findByText('محتويات الشحنة')).toBeInTheDocument();
    expect(screen.getByText('حليب بودرة')).toBeInTheDocument();      // item shown in Arabic
  });
});

describe('Quantity box editing', () => {
  it('can be cleared and retyped without removing the item or snapping the value', async () => {
    const user = userEvent.setup();
    localStorage.setItem('bhc_cart_v1', JSON.stringify([{ key: 'custom:a', type: 'custom', quantity: 2, names: { en: 'Prayer mats' } }]));
    renderApp(<CartView packingOptions={[]} />);
    const box = (await screen.findAllByRole('textbox', { name: 'Quantity' }))[0];
    await user.clear(box);
    expect(box).toHaveValue('');                                 // nothing snapped back
    expect(stored()).toHaveLength(1);                            // item NOT removed while editing
    await user.type(box, '12');
    await waitFor(() => expect(stored()[0].quantity).toBe(12));
    await user.clear(box); await user.tab();                     // leave it empty -> restores last valid
    expect(box).toHaveValue('12');
  });
});
