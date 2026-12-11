/**
 * Editorial content for the public LUP website.
 * Source documents supplied by the project:
 * - BUKU LUP.pdf (Company Profile 2026): pp. 3, 5, 7-20, 23-29.
 * - Program Lembur Udjo 1.pdf: pp. 2, 4-21.
 *
 * This module is informational, NOT the ticket/product price catalog.
 * Program availability, prices, opening date and operating schedules must
 * come from approved commercial data, not these 2026 concept documents.
 */
export type Program = {
  slug: string;
  name: string;
  category: string;
  summary: string;
  details: string;
  image: string;
  imageAlt: string;
  source: string;
};

export const LUP_PROFILE = {
  eyebrow: "Sebuah Lembur, Sebuah Perjalanan",
  heading: "Dari awi hingga bunyi.",
  introduction: "Lembur Udjo Parahyangan adalah ruang hidup angklung di Kota Baru Parahyangan, Kabupaten Bandung Barat. Di sini budaya bertemu dengan zaman tanpa kehilangan hangatnya sebuah lembur.",
  story: "Angklung Journey mengajak pengunjung menelusuri perjalanan angklung dari rumpun bambu, tangan yang mengolahnya, pengalaman merakit dan memainkan, hingga bertemu harmoni di panggung pertunjukan. Sawah, leuweung awi, kehidupan ternak, jembatan rawayan, dan ruang berkumpul menjadi bagian dari cerita yang saling terhubung.",
  vision: "Menjadi ruang hidup angklung yang menautkan bambu, manusia, dan zaman agar bunyinya terus tumbuh, diwariskan, dan menemukan makna pada setiap generasi.",
  missions: [
    "Merawat bambu sebagai akar kehidupan angklung.",
    "Menghidupkan angklung melalui pengalaman, karya, dan kebersamaan.",
    "Mewariskan bunyi, nilai, dan cerita kepada generasi berikutnya.",
  ],
  positioning: "Rumpun baru dari akar yang sama: Lembur Udjo Parahyangan menambah pilihan pengalaman budaya angklung, melengkapi—bukan menggantikan—Saung Angklung Udjo.",
  location: "Kota Baru Parahyangan, Kabupaten Bandung Barat, Jawa Barat.",
  state: "Kawasan dan program berada dalam tahap persiapan. Jadwal kunjungan, tiket, harga, serta pembukaan resmi akan diumumkan setelah dikonfirmasi.",
} as const;

export const LUP_PROGRAMS: Program[] = [
  {
    slug: "nyaba-lembur",
    name: "Nyaba Lembur · Agrowalk",
    category: "Alam & edukasi",
    summary: "Dari hamparan sawah dan leuweung awi menuju tepi danau dan jembatan rawayan.",
    details: "Perjalanan mengenali akar kehidupan angklung: bambu, tanah, air, pertanian, dan keterhubungan manusia dengan alam. Nyaba Lembur mengajak pengunjung menyusuri kehidupan lembur, bukan hanya menikmati pemandangan.",
    image: "/facilities/agrowalk.png",
    imageAlt: "Ilustrasi perjalanan Agrowalk dan alam Lembur Udjo",
    source: "BUKU LUP pp. 13, 26; Program Lembur Udjo pp. 6–7",
  },
  {
    slug: "workshop-angklung",
    name: "Workshop Angklung",
    category: "Bambu & kriya",
    summary: "Mengenal bambu, mencari nada, merangkai, dan membawa pulang hasil karya sendiri.",
    details: "Peserta diajak memahami bagian angklung dan prosesnya: memilih bahan, mengenali nada, merakit, hingga mencoba bunyi. Pengalaman dibuat dekat dengan tangan-tangan pengrajin dan pengetahuan yang diwariskan.",
    image: "/facilities/workshop-angklung.png",
    imageAlt: "Pengalaman workshop merakit angklung",
    source: "BUKU LUP p. 17; Program Lembur Udjo p. 8",
  },
  {
    slug: "sora",
    name: "SORA · Sounds & Orchestra of Angklung",
    category: "Pertunjukan",
    summary: "Perjumpaan angklung, seni tradisi, dan musik kontemporer dalam satu perjalanan musikal.",
    details: "SORA dirancang membuka perjalanan dari kisah angklung dan Seren Taun, warisan Abah Udjo, hingga kolaborasi modern. Pengalaman ini menghubungkan panggung tradisional, akulturasi budaya, dan ekspresi orkestra.",
    image: "/facilities/bale-karesmen.png",
    imageAlt: "Visualisasi ruang pertunjukan Karesmen Udjo",
    source: "Program Lembur Udjo pp. 16–17; BUKU LUP p. 20",
  },
  {
    slug: "workshop-gastronomi",
    name: "Workshop Gastronomi",
    category: "Kuliner & edukasi",
    summary: "Mengenali asal bahan pangan dari kebun hingga menjadi hidangan di meja.",
    details: "Pengalaman farm to table mengajak pengunjung memahami sejarah dan bahan pangan lokal, proses pengolahan, serta hubungan antara alam, makanan, dan kehidupan lembur.",
    image: "/facilities/area-hijau.png",
    imageAlt: "Visualisasi area hijau dan hasil bumi kawasan",
    source: "Program Lembur Udjo p. 10; BUKU LUP p. 10",
  },
  {
    slug: "botram",
    name: "Botram · Dining Experience",
    category: "Gastronomi Sunda",
    summary: "Merayakan tradisi makan bersama melalui cerita rasa dan tanah Parahyangan.",
    details: "Botram memperkenalkan filosofi kebersamaan dalam kuliner Sunda. Konsep pengembangannya mencakup pengalaman gastronomi berkurasi bersama artisan kuliner; format dan menu final akan diumumkan kemudian.",
    image: "/LUP.png",
    imageAlt: "Visualisasi suasana kawasan budaya Lembur Udjo",
    source: "BUKU LUP p. 18; Program Lembur Udjo p. 14",
  },
  {
    slug: "art-craft",
    name: "Workshop Art & Craft",
    category: "Kriya & permainan",
    summary: "Mencoba keterampilan tangan dan permainan tradisional bersama.",
    details: "Ruang bereksperimen melalui aktivitas kerajinan sederhana seperti membuat layang-layang dan mainan tradisional. Dirancang untuk mempertemukan kreativitas, kebudayaan, dan pengalaman belajar yang menyenangkan.",
    image: "/gallery/keceriaan-belajar-anak.png",
    imageAlt: "Kegiatan edukasi dan permainan tradisional anak",
    source: "Program Lembur Udjo p. 11; BUKU LUP pp. 23, 28",
  },
  {
    slug: "ingon-ingon",
    name: "Ingon-Ingon",
    category: "Kehidupan lembur",
    summary: "Mengenal kehidupan ternak dan cara manusia hidup berdampingan dengan alam.",
    details: "Pengunjung dapat mengenal beragam hewan ternak dan memahami bahwa perawatan, lingkungan, dan kehidupan kampung saling berkaitan. Bukan hanya tontonan, melainkan pengenalan tanggung jawab bersama.",
    image: "/facilities/peternakan-edukasi.png",
    imageAlt: "Visualisasi area peternakan edukasi",
    source: "BUKU LUP p. 19; Program Lembur Udjo p. 15",
  },
  {
    slug: "cultural-hub",
    name: "Cross-Over Cultural Hub",
    category: "Komunitas & kolaborasi",
    summary: "Ruang perjumpaan lintas seni, budaya, generasi, industri, dan komunitas.",
    details: "LUP dirancang menjadi cultural hub tempat tradisi dan kreativitas kontemporer bertemu. Kolaborasi lintas disiplin diharapkan menumbuhkan ekosistem ekonomi kreatif yang saling mendukung.",
    image: "/gallery/harmoni-angklung-kolosal.png",
    imageAlt: "Kebersamaan seniman dan pengunjung dalam kegiatan angklung",
    source: "Program Lembur Udjo pp. 2, 13",
  },
  {
    slug: "kaulinan",
    name: "Kaulinan Barudak Lembur",
    category: "Anak & keluarga",
    summary: "Menghidupkan kegembiraan bermain dan belajar melalui permainan tradisional.",
    details: "Kegiatan dirancang agar anak dan keluarga mengenal kebersamaan, gerak, kreativitas, serta nilai-nilai kehidupan kampung melalui permainan yang dekat dengan budaya Sunda.",
    image: "/gallery/keceriaan-belajar-anak.png",
    imageAlt: "Anak-anak menikmati kegiatan belajar dan permainan",
    source: "BUKU LUP pp. 23, 28",
  },
];

export const LUP_PLACES = [
  { name: "Lawang Miang", category: "Penyambutan", description: "Awal perjalanan dan ruang penyambutan yang mengantar tamu memasuki cerita budaya dan alam." },
  { name: "Bale Karia Udjo", category: "Kriya & cendera mata", description: "Ruang karya dan buah tangan yang membawa pulang ingatan tentang bunyi dan perjalanan." },
  { name: "Bale Agéung", category: "Restoran", description: "Ruang bersantap berfilosofi from farm to table: dari kebun dan sawah menuju meja." },
  { name: "Teras Nyawang", category: "Ruang terbuka", description: "Tempat memandang hamparan sawah, lanskap Parahyangan, dan kehidupan lembur." },
  { name: "Rawayan", category: "Jembatan", description: "Jembatan yang melambangkan keseimbangan, keberanian, kebersamaan, dan penghubung cerita." },
  { name: "Karesmen Udjo", category: "Panggung budaya", description: "Ruang pertunjukan yang dirancang menampung hingga 500 orang dewasa dan mempertemukan tradisi dengan zaman." },
] as const;
