// Rekening tujuan transfer di dokumen invoice/quotation (tampil di bawah Terbilang bila "Tampilkan no. rekening" dicentang).
// File murni tanpa DB supaya bisa dipakai form di browser maupun PDF/Word di server.
export const BANK_TITLE = "Transfer bisa melalui:";
export const BANK_ACCOUNTS = [
  { bank: "BCA", number: "7750394447" },
  { bank: "MANDIRI", number: "1300056565560" },
] as const;
export const BANK_HOLDER = "A.N MAHA NAGARI NUSANTARA";
export const BANK_LINES: string[] = [BANK_TITLE, ...BANK_ACCOUNTS.map((a) => `${a.bank}: ${a.number}`), BANK_HOLDER];
