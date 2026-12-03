// Teks Syarat & Ketentuan dan Kebijakan Privasi klaim komisi (tampil di popup /affiliator). Disetujui pemilik, Des 2026.
export const CONTACT_WA = "6282120800820"; // nomor WhatsApp di torch.id
export const CONTACT_EMAIL = "o2o@torch.id";
export type Doc = { title: string; items: [string, string][] };

export const TERMS: Doc = {
  title: "Syarat & Ketentuan Klaim Komisi Affiliate Torch",
  items: [
    ["Yang dapat mengklaim", "Affiliate terdaftar, untuk komisi atas namanya sendiri."],
    ["Minimal klaim", "Total komisi yang belum diklaim minimal Rp150.000. Di bawah itu, komisi tetap tersimpan dan diakumulasikan."],
    ["Dasar komisi", "Transaksi yang sudah tercatat dan terverifikasi di sistem Torch, sesuai persentase yang berlaku pada transaksi tersebut."],
    ["Pembatalan dan retur", "Transaksi yang dibatalkan, diretur, atau dikembalikan dananya tidak mendapat komisi. Jika komisinya sudah dibayar, nilainya dipotong dari klaim berikutnya."],
    ["Waktu proses", "Maksimal 14 hari kerja sejak klaim diajukan, tidak termasuk Sabtu, Minggu, dan hari libur nasional."],
    ["Data rekening", "Wajib benar, aktif, dan atas nama affiliate sendiri. Kesalahan transfer akibat data yang salah menjadi tanggung jawab affiliate."],
    ["Pajak dan biaya", "Komisi tidak dipotong pajak oleh Torch. Biaya transfer antarbank, bila ada, dapat dipotong dari komisi."],
    ["Verifikasi", "Torch berhak meminta konfirmasi, menunda, atau menolak klaim yang datanya tidak sesuai."],
    ["Kecurangan", "Transaksi fiktif, pembelian yang direkayasa, atau penyalahgunaan kode dapat membatalkan komisi dan keanggotaan affiliate."],
    ["Perubahan", "Torch dapat mengubah ketentuan ini. Klaim yang sudah diajukan mengikuti ketentuan saat diajukan."],
  ],
};

export const PRIVACY: Doc = {
  title: "Kebijakan Privasi Klaim Komisi Affiliate Torch",
  items: [
    ["Data yang dikumpulkan", "Nama, nomor WhatsApp, email, nama bank, nomor rekening, nama pemilik rekening, dan riwayat transaksi affiliate."],
    ["Tujuan", "Memverifikasi identitas, menghitung dan membayar komisi, menghubungi terkait klaim, serta pencatatan keuangan."],
    ["Akses", "Tim internal Torch yang mengelola program, termasuk tim toko, administrasi, dan keuangan. Nomor rekening disamarkan bagi akun toko dan merchant."],
    ["Pembagian ke pihak lain", "Data tidak dijual. Data hanya diteruskan ke bank untuk pembayaran, penyedia sistem yang dipakai Torch, atau instansi berwenang bila diwajibkan hukum."],
    ["Penyimpanan", "Disimpan selama affiliate aktif dan selama diwajibkan untuk pembukuan."],
    ["Hak affiliate", "Meminta akses, perbaikan, atau penghapusan data, dan menarik persetujuan, sejauh tidak bertentangan dengan kewajiban hukum."],
    ["Keamanan", "Torch berupaya menjaga data. Affiliate wajib merahasiakan kode dan data login."],
    ["Kontak", `Pertanyaan dapat disampaikan lewat WhatsApp 0821-2080-0820 atau email ${CONTACT_EMAIL}.`],
  ],
};
