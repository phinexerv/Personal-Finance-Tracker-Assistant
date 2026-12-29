export interface MerchantCategorizationInput {
  merchant?: string | null;
  text?: string | null;
  type?: 'INCOME' | 'EXPENSE';
}

export interface MerchantCategorizationResult {
  categoryName: string;
  confidence: number; // 0..100
  matchedKeyword: string | null;
  reason: string;
}

interface CategoryRule {
  categoryName: string;
  label: string;
  pattern: RegExp;
  confidence: number;
}

const INCOME_CATEGORY_RULES: readonly CategoryRule[] = [
  {
    categoryName: 'Gaji',
    label: 'pendapatan rutin/gaji',
    pattern: /\b(gaji|payroll|salary|tunjangan|upah|take\s*home\s*pay)\b/i,
    confidence: 94,
  },
  {
    categoryName: 'Cashback & Refund',
    label: 'cashback atau pengembalian dana',
    pattern: /\b(cashback|refund|pengembalian\s*dana|rebate|reversal)\b/i,
    confidence: 92,
  },
  {
    categoryName: 'Investasi & Dividen',
    label: 'imbal hasil/investasi',
    pattern: /\b(bunga|dividen|investasi|reksadana|obligasi|sbn|ori|sukuk|saham|bibit|stockbit|bareksa|ajaib|deposito)\b/i,
    confidence: 90,
  },
  {
    categoryName: 'Bonus & THR',
    label: 'bonus/THR/insentif',
    pattern: /\b(bonus|thr|komisi|insentif|reward|hadiah)\b/i,
    confidence: 90,
  },
  {
    categoryName: 'Freelance & Proyek',
    label: 'proyek/freelance',
    pattern: /\b(freelance|proyek|project|invoice\s*klien|honor|fee\s*jasa|jasa\s*desain|konsultasi)\b/i,
    confidence: 88,
  },
];

// Food-delivery services must always resolve to Makan & Minum before Transportasi (Gojek/Grab)
const FOOD_DELIVERY_RULE: CategoryRule = {
  categoryName: 'Makan & Minum',
  label: 'layanan pesan antar makanan',
  pattern: /\b(gofood|go[\s-]*food|grabfood|grab[\s-]*food|shopeefood|shopee[\s-]*food|travelokaeats)\b/i,
  confidence: 96,
};

// High-priority SPBU / BBM / Transportasi rule
const TRANSPORT_RULE: CategoryRule = {
  categoryName: 'Transportasi',
  label: 'SPBU/BBM atau transportasi',
  pattern:
    /\b(spbu|pertamina|mypertamina|pertalite|pertamax|pertadex|dexlite|biosolar|solar|shell|bp[\s-]*akr|vivo\s*energy|spbu\s*\d|spklu|bbm|bensin|isi\s*bensin|pom\s*bensin|bengkel|ahass|shop\s*&\s*drive|planet\s*ban|ganti\s*oli|tambal\s*ban|cuci\s*(mobil|motor)|service\s*(mobil|motor)|car\s*wash|steam\s*motor|valet|parkir|parking|secure\s*parking|sky\s*parking|centre\s*park|tol|e[\s-]*toll|etoll|flazz|brizzi|tapcash|e[\s-]*money|jasamarga|grab|grabbike|grabcar|gojek|goride|gocar|maxim|indrive|bluebird|mybluebird|taksi|taxi|ojek|ojol|transjakarta|mrt|lrt|krl|commuter|kai|kereta|whoosh|kcic|damri|busway|shuttle|garuda|citilink|lion\s*air|batik\s*air|super\s*air|pelita\s*air|airasia|traveloka|tiket\.com|ferizy|pelni)\b/i,
  confidence: 95,
};

// Comprehensive Indonesian F&B / kuliner / warung / warteg / burjo / kafe / resto rule
const FOOD_AND_DRINK_RULE: CategoryRule = {
  categoryName: 'Makan & Minum',
  label: 'kuliner/warung makan/minuman',
  pattern:
    /\b(warung\s*makan|warung\s*tegal|warung|warteg|burjo|warmindo|warkop|angkringan|rumah\s*makan|rm\.?\s+[a-z]|wm\.?\s+[a-z]|kantin|food\s*court|foodcourt|pujasera|kedai|depot|lesehan|saung|sambal|sambel|penyet|penyetan|lamongan|pecel\s*lele|pecel|lalapan|nasi\s*padang|padang|sederhana|pagi\s*sore|kapau|nasi\s*uduk|nasi\s*kuning|nasi\s*goreng|nasgor|nasi\s*campur|nasi\s*bebek|nasi\s*bakar|nasi\s*liwet|nasi\s*kebuli|nasi\s*briyani|nasi\s*kandar|bubur\s*ayam|bubur|lontong|ketoprak|gado[\s-]*gado|gudeg|rawon|soto|coto|sop|tongseng|gulai|tengkleng|sate|bakso|baso|mie\s*ayam|mi\s*ayam|mie|bakmi|yamien|kwetiau|bihun|seblak|cuanki|batagor|siomay|pempek|tekwan|martabak|terang\s*bulan|gorengan|pisang\s*goreng|tahu\s*bulat|cilok|cimol|cireng|ayam\s*geprek|geprek|ayam\s*bakar|ayam\s*goreng|bebek\s*goreng|bebek\s*bakar|iga\s*bakar|konro|seafood|ikan\s*bakar|steak|dimsum|shabu|yakiniku|barbeque|bbq|ayce|kopi|coffee|ngopi|starbucks|kenangan|fore|tuku|janji\s*jiwa|jiwa\s*toast|point\s*coffee|tomoro|jago\s*coffee|flash\s*coffee|mixue|chatime|haus|es\s*teh|esteh|teh\s*poci|teh\s*solo|teh\s*tarik|teh|boba|xing\s*fu\s*tang|koi\s*the|jus|juice|smoothie|gelato|ice\s*cream|es\s*krim|bakery|roti|rotiboy|j\.?co|dunkin|krispy\s*kreme|breadtalk|mako|holland\s*bakery|harvest|kue|cake|pastry|donut|donat|croissant|catering|katering|resto|restoran|restaurant|cafe|caf[eé]|kafe|bistro|eatery|kitchen|dapur|kuliner|makan|sarapan|minum|jajan|food|beverage|f&b|gacoan|wizzmie|kober|sushi|ramen|solaria|marugame|yoshinoya|kimukatsu|pepper\s*lunch|gyu[\s-]*kaku|shaburi|kintan|hanamasa|mcd|mcdonald|kfc|hokben|hoka\s*hoka|burger\s*king|wendy|richeese|wingstop|pizza\s*hut|phd|domino|subway|es\s*teler|ta\s*wan|imperial\s*kitchen|remboelan|d'cost|gokana|bento|chigo|nasi|ayam)\b/i,
  confidence: 94,
};

const EXPENSE_CATEGORY_RULES: readonly CategoryRule[] = [
  FOOD_DELIVERY_RULE,
  TRANSPORT_RULE,
  FOOD_AND_DRINK_RULE,
  {
    categoryName: 'Tagihan & Utilitas',
    label: 'tagihan/utilitas/pulsa',
    pattern:
      /\b(pln|listrik|token\s*listrik|pdam|pam\s*jaya|indihome|telkomsel|by\.?u|xl\s*axiata|axis|indosat|im3|tri|smartfren|biznet|myrepublic|firstmedia|oxygen|cbn|starlink|bpjs|internet|wifi|pulsa|paket\s*data|tagihan|pascabayar|ipl|iuran|pgn|gas\s*alam|tv\s*kabel)\b/i,
    confidence: 93,
  },
  {
    categoryName: 'Kesehatan',
    label: 'kesehatan/apotek/klinik',
    pattern:
      /\b(apotek|apotik|pharmacy|k[\s-]*24|century|guardian|watsons|kimia\s*farma|halodoc|alodokter|rumah\s*sakit|rsud|rs\.?\s+[a-z]|siloam|mitra\s*keluarga|hermina|mayapada|klinik|dokter|dental|gigi|prodia|laboratorium|optik|melawai|kacamata|vitamin|obat|gym|fitness|fithub|pilates|yoga|pijat|refleksi|spa)\b/i,
    confidence: 92,
  },
  {
    categoryName: 'Hiburan & Langganan',
    label: 'hiburan/streaming/langganan',
    pattern:
      /\b(netflix|spotify|youtube|disney|vidio|viu|wetv|prime\s*video|apple\s*tv|hbo|bioskop|xxi|cinema\s*21|cgv|cinepolis|m[\s-]*tix|tix\s*id|steam|playstation|psn|nintendo|xbox|valorant|mobile\s*legends|codashop|unipin|google\s*play|apple\.com|icloud|chatgpt|openai|claude|canva|notion|figma|adobe|microsoft\s*365|karaoke|inul\s*vizta|timezone|funworld|dufan|ancol|taman\s*safari|waterboom|konser|loket\.com|billiard|bowling|futsal|badminton|padel|langganan|subscription)\b/i,
    confidence: 91,
  },
  {
    categoryName: 'Cicilan & Utang',
    label: 'cicilan/paylater/utang',
    pattern:
      /\b(cicilan|kredit|kartu\s*kredit|paylater|kredivo|akulaku|spaylater|gopaylater|indodana|home\s*credit|adira|fif|baf|wom\s*finance|leasing|kpr|angsuran|pinjaman)\b/i,
    confidence: 92,
  },
  {
    categoryName: 'Pendidikan',
    label: 'pendidikan/kursus/buku',
    pattern:
      /\b(spp|ukt|uang\s*kuliah|kursus|bimbel|ruangguru|zenius|kumon|udemy|coursera|dicoding|skill\s*academy|sekolah|universitas|kampus|gramedia|periplus|kinokuniya|toko\s*buku|alat\s*tulis|fotokopi|fotocopy)\b/i,
    confidence: 90,
  },
  {
    categoryName: 'Tempat Tinggal',
    label: 'hunian/kost/laundry/perabot',
    pattern:
      /\b(kost|kosan|kos\s+[a-z]|kontrakan|sewa\s*rumah|apartemen|maintenance\s*fee|ikea|informa|ace\s*hardware|azko|dekoruma|mitra\s*10|depo\s*bangunan|toko\s*bangunan|laundry|binatu|servis\s*ac|cuci\s*ac|perabot|furniture)\b/i,
    confidence: 90,
  },
  {
    categoryName: 'Keluarga & Sosial',
    label: 'donasi/sedekah/keluarga/sosial',
    pattern:
      /\b(sedekah|infaq|infak|zakat|wakaf|donasi|kitabisa|baznas|dompet\s*dhuafa|rumah\s*zakat|kado|hadiah|florist|toko\s*bunga|kondangan|sumbangan|arisan|patungan|pampers|popok|susu\s*bayi|baby\s*shop|mothercare|pet\s*shop|petshop|grooming)\b/i,
    confidence: 89,
  },
  {
    categoryName: 'Belanja Kebutuhan',
    label: 'belanja/minimarket/marketplace',
    pattern:
      /\b(tokopedia|shopee|blibli|lazada|tiktok\s*shop|bukalapak|zalora|sociolla|sephora|skincare|kosmetik|salon|barbershop|pangkas\s*rambut|potong\s*rambut|uniqlo|zara|h&m|pull&bear|erigo|miniso|mr\.?\s*diy|kkv|oh!some|indomaret|alfamart|alfamidi|lawson|family\s*mart|familymart|circle\s*k|superindo|hypermart|transmart|lottemart|ranch\s*market|hero|farmers\s*market|grand\s*lucky|aeon|tip\s*top|naga\s*swalayan|yogya|borma|pasar|swalayan|minimarket|supermarket|mall|plaza|erafone|ibox|digimap|electronic\s*city|belanja)\b/i,
    confidence: 88,
  },
];

function runRules(
  haystack: string,
  rules: readonly CategoryRule[],
): MerchantCategorizationResult | null {
  const normalized = haystack.trim();
  if (!normalized) return null;

  for (const rule of rules) {
    const match = rule.pattern.exec(normalized);
    if (match) {
      const keyword = match[0].trim();
      return {
        categoryName: rule.categoryName,
        confidence: rule.confidence,
        matchedKeyword: keyword,
        reason: `Terdeteksi ${rule.label} ("${keyword}")`,
      };
    }
  }
  return null;
}

/**
 * Skill klasifikasi merchant Indonesia untuk semua agen Finance Fleur
 * (Pembaca Email Bank, Scan Nota, dan Asisten Keuangan).
 *
 * Strategi 2 tahap:
 * 1. Analisis nama merchant terlebih dahulu agar kata footer email/platform
 *    (mis. "Gojek" di footer email GoPay) tidak mengalahkan nama merchant asli
 *    seperti "WARTEG BAHARI" atau "BURJO BORNEO".
 * 2. Jika nama merchant belum cukup spesifik, analisis teks notifikasi/catatan lengkap.
 */
export function categorizeIndonesianMerchant(
  input: MerchantCategorizationInput,
): MerchantCategorizationResult {
  const type = input.type ?? 'EXPENSE';
  const merchant = (input.merchant ?? '').trim();
  const text = (input.text ?? '').trim();

  const rules = type === 'INCOME' ? INCOME_CATEGORY_RULES : EXPENSE_CATEGORY_RULES;

  // Tahap 1: Prioritaskan nama merchant
  const merchantHit = runRules(merchant, rules);
  if (merchantHit) {
    return merchantHit;
  }

  // Tahap 2: Analisis teks notifikasi / catatan lengkap
  const combined = `${merchant} ${text}`.trim();
  const contextHit = runRules(combined, rules);
  if (contextHit) {
    return {
      ...contextHit,
      confidence: Math.max(75, contextHit.confidence - 6),
    };
  }

  return {
    categoryName: type === 'INCOME' ? 'Pemasukan Lainnya' : 'Pengeluaran Lainnya',
    confidence: 45,
    matchedKeyword: null,
    reason: 'Belum ada kata kunci merchant spesifik, masuk kategori lainnya',
  };
}
