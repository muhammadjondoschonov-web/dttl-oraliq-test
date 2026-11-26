// Student roster transcribed from the uploaded class list (32 students across 2 groups)
export const STUDENTS = [
  // 104/1-23 DI (o'zb) — 14 students
  { id: 1, fullName: 'ABDULLAYEVA NASIBA QUROLBOY QIZI', group: "104/1-23 DI (o'zb)", pin: '1401' },
  { id: 2, fullName: 'AYTMAMBETOV DASTAN ALLAMBERGEN ULÍ', group: "104/1-23 DI (o'zb)", pin: '2842' },
  { id: 3, fullName: 'BAYMURATOVA NURSULÍW ABDISALAM QÍZÍ', group: "104/1-23 DI (o'zb)", pin: '3913' },
  { id: 4, fullName: 'DJOLDASBAEV ARMAN AMANTAY ULÍ', group: "104/1-23 DI (o'zb)", pin: '4524' },
  { id: 5, fullName: 'MADETOVA DILDARAXAN IZZATOVNA', group: "104/1-23 DI (o'zb)", pin: '5635' },
  { id: 6, fullName: 'MUXAMEDYAROVA AYSANEM SULTAN QÍZÍ', group: "104/1-23 DI (o'zb)", pin: '6746' },
  { id: 7, fullName: 'NAZARBOYEV UMIDBEK DAVRONBEK O‘G‘LI', group: "104/1-23 DI (o'zb)", pin: '7857' },
  { id: 8, fullName: 'OLLOMOV BOTIRJON QURBONBOY O‘G‘LI', group: "104/1-23 DI (o'zb)", pin: '8968' },
  { id: 9, fullName: 'ORAZBAYEV SHERZOD KUANISHBAY UG‘LI', group: "104/1-23 DI (o'zb)", pin: '9179' },
  { id: 10, fullName: 'RUSTAMOV OG‘ABEK ANVAR O‘G‘LI', group: "104/1-23 DI (o'zb)", pin: '1280' },
  { id: 11, fullName: 'TOREEV NURDAWLET BAXÍT ULÍ', group: "104/1-23 DI (o'zb)", pin: '2391' },
  { id: 12, fullName: 'TURESHOV RASUL KENESBAY ULI', group: "104/1-23 DI (o'zb)", pin: '3402' },
  { id: 13, fullName: 'YANGIBERDIYEV SHAYDINAVO JASURBEKOVICH', group: "104/1-23 DI (o'zb)", pin: '4513' },
  { id: 14, fullName: 'ZARIPOV DILMUROD UMARBEK O‘G‘LI', group: "104/1-23 DI (o'zb)", pin: '5624' },

  // 104-23 DI (o'zb) — 18 students
  { id: 15, fullName: 'ABDIMURATOV SULTAMURAT KEUNIMJAEVICH', group: "104-23 DI (o'zb)", pin: '6735' },
  { id: 16, fullName: 'AREFBAEV SHOHRUH ATAJAN UĞLI', group: "104-23 DI (o'zb)", pin: '7846' },
  { id: 17, fullName: 'BAXRIDDINOV MUHAMMADALI PIRMUHAMMAD O‘G‘LI', group: "104-23 DI (o'zb)", pin: '8957' },
  { id: 18, fullName: 'BEGMURATOV SHAMURAT XEKIMBAY OGLI', group: "104-23 DI (o'zb)", pin: '9068' },
  { id: 19, fullName: 'DO‘SCHANOV MUHAMMADJON NE‘MATJON O‘G‘LI', group: "104-23 DI (o'zb)", pin: '1379' },
  { id: 20, fullName: 'FAYZULLAYEV UYG‘UNBEK RAJABBOY O‘G‘LI', group: "104-23 DI (o'zb)", pin: '2480' },
  { id: 21, fullName: 'JOLDASBAEV DAURANBEK JALGASBAEVICH', group: "104-23 DI (o'zb)", pin: '3591' },
  { id: 22, fullName: 'KUTEKEEV BEKBOSÍN ESBOSÍN ULÍ', group: "104-23 DI (o'zb)", pin: '4602' },
  { id: 23, fullName: 'MERETMUXAMMETOV DIYDAR DOVRAN OGLI', group: "104-23 DI (o'zb)", pin: '5713' },
  { id: 24, fullName: 'NURMAGAMBETOV ARMAN ADILXANOVICH', group: "104-23 DI (o'zb)", pin: '6824' },
  { id: 25, fullName: 'ORAZBAEV AMIRBEK SAKEN ULÍ', group: "104-23 DI (o'zb)", pin: '7935' },
  { id: 26, fullName: 'O‘ROQBOYEV BEKTOSH ABDULLA O‘G‘LI', group: "104-23 DI (o'zb)", pin: '8046' },
  { id: 27, fullName: 'QO‘CHQOROV MIRJALOL QODIR O‘G‘LI', group: "104-23 DI (o'zb)", pin: '9157' },
  { id: 28, fullName: 'RO‘ZMETOV SHARIFBOY IKROMBOY O‘G‘LI', group: "104-23 DI (o'zb)", pin: '1568' },
  { id: 29, fullName: 'SHAKIRBAEV NURBOL JARILKASIN ULI', group: "104-23 DI (o'zb)", pin: '2679' },
  { id: 30, fullName: 'TURDÍMURATOVA GOZZAL ORAZALÍ QÍZÍ', group: "104-23 DI (o'zb)", pin: '3780' },
  { id: 31, fullName: 'XAYTBOYEVA MUXLISA ASILBEK QIZI', group: "104-23 DI (o'zb)", pin: '4891' },
  { id: 32, fullName: 'YUSUPOVA SARVINAZ MELS QÍZÍ', group: "104-23 DI (o'zb)", pin: '5902' },
];

export function normalizeName(str) {
  return (str || '')
    .toLowerCase()
    .replace(/[‘’`ʻʼ']/g, '')
    .replace(/í/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/w/g, 'v')
    .replace(/\s+/g, ' ')
    .trim();
}

