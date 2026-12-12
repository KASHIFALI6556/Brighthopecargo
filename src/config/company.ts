// Public company facts only. Bank details live in the database (bank_accounts).
export const company = {
  name: 'BRIGHT HOPE CARGO',
  tagline: 'Providing Complete Logistic Solutions',
  established: 2016,
  email: 'Brighthopecargo@gmail.com',
  whatsapp: [
    { display: '+973 3369 0224', e164: '+97333690224', url: 'https://wa.me/97333690224' },
    { display: '+973 3383 4625', e164: '+97333834625', url: 'https://wa.me/97333834625' },
  ],
  address: 'Manama, Gudaiibiya, Behind American Mission Hospital, Bahrain.',
  vatNumber: '2200145274000002',
  mapUrl: 'https://www.google.com/maps/search/?api=1&query=American+Mission+Hospital+Manama+Bahrain',
} as const;

export const waLink = (index: 0 | 1, text?: string) =>
  text ? `${company.whatsapp[index].url}?text=${encodeURIComponent(text)}` : company.whatsapp[index].url;
