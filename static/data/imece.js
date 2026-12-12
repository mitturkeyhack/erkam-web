/* İmece testçi grafiğinin sayıları.
   ornek: true  -> sitede "Örnek görünüm" yazar.
   2. aşamada bu dosya yerine sayılar İmece veritabanından (Supabase) okunacak. */
window.IMECE_DATA = {
  ornek: true,
  segs: [
    { k: 'isS0', n: 64 },  // Şu an test ediyor
    { k: 'isS1', n: 31 },  // 15'in dolmasını bekliyor
    { k: 'isS2', n: 27 },  // Testini bitirdi
    { k: 'isS3', n: 6 }    // Yedekte bekliyor
  ],
  stats: [
    { k: 'isM0', v: 9 },    // İmece'yle Google Play'e çıkan uygulama
    { k: 'isM1', v: 3214 }, // Kanıtı onaylanan test günü
    { k: 'isM2', v: 17 }    // Bu hafta katılan yeni testçi
  ]
};
