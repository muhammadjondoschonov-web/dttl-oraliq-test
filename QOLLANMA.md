# DTTL — 2-Oraliq Nazorat Test Platformasi

## Asosiy imkoniyatlar
- **32 nafar talaba** (104/1-23 DI va 104-23 DI guruhlari) uchun 21 ta ma’ruza asosida tuzilgan **32 × 30 = 960 ta noyob test savoli**.
- Talaba o‘z **F.I.Sh.** ni yozib kiradi (o‘zbek/qoraqalpoq harf farqlari — `o‘`, `g‘`, `í`, `ğ`, `w` avtomatik moslashtiriladi).
- Tizim talabaga **o‘zining 30 taligidan tashqari** boshqa biror guruhdoshining 30 talik testini **random** tarzda beradi.
- Javoblar har bir bosishda bazaga saqlanadi (telefonda internet uzilib qolsa ham javoblar yo‘qolmaydi).
- **O‘qituvchi (Admin) paneli** (`/admin`):
  - Jonli natijalarni kuzatish
  - **Excel (.xlsx)** formatida yuklab olish
  - Taymer (30 daqiqa / cheklovsiz), PIN-kod rejimi, javoblar tahlilini yoqish/o‘chirish
  - Har bir talaba uchun qayta urinishga ruxsat berish

---

## Kompyuterda ishga tushirish (Lokal test uchun)
```bash
cd "d:\DTTL 2-oraliq\quiz-app"
npm install
npm run build
npm start
```
Brauzerda oching:
- Talabalar sahifasi: `http://localhost:3000`
- O‘qituvchi paneli: `http://localhost:3000/admin` (standart parol: `dttl2026`)

---

## Internetga bepul joylash (Hamma talaba telefonida ishlashi uchun)

Internetda natijalar o‘chib ketmasligi uchun **bepul PostgreSQL baza** (masalan, **Neon.tech** yoki **Supabase**) va **Render.com** (yoki **Vercel**) dan foydalanish eng qulay:

### 1-qadam: Bepul PostgreSQL baza ochish (Neon.tech)
1. [neon.tech](https://neon.tech) saytiga kiring va bepul loyiha yarating.
2. **Connection string** (`postgresql://...`) manzilini nusxalab oling.

### 2-qadam: Saytni Render.com yoki Vercel'ga joylash
**Variant A — Render.com (tavsiya etiladi):**
1. `quiz-app` papkasini GitHub repozitoriyasiga yuklang.
2. [render.com](https://render.com) da **New -> Web Service** tanlab GitHub repozitoriyani ulang.
3. Sozlamalar:
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
4. **Environment Variables** bo‘limiga qo‘shing:
   - `DATABASE_URL` = Neon'dan olingan `postgresql://...` manzil
   - `ADMIN_PASSWORD` = o‘zingiz xohlagan maxfiy admin paroli (masalan, `DTTL_2026!`)
5. **Deploy** bosing — tayyor! Berilgan `.onrender.com` havolasini talabalarga ulashing.

**Variant B — Vercel:**
1. `quiz-app` papkasini GitHub'ga yuklang va [vercel.com](https://vercel.com) ga import qiling.
2. **Environment Variables** ga `DATABASE_URL` va `ADMIN_PASSWORD` ni kiriting.
3. Deploy bosing (`vercel.json` va `api/index.js` tayyor sozlangan).

