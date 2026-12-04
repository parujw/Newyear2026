# Cast: who wears which costume

Current cast: **second set**, chosen on 3 Dec 2026 and in use in the app. A fresh database is seeded with it (`lib/seed.ts` → `SEED_MEMBERS`); the live database got it once through the `2026-12-03-new-cast` migration in `lib/db.ts` (matched by nickname; each change is in the audit log with the old values).

Each new portrait is `public/art/characters/v2/cNN.jpg`, made in Canva from real photo `pNN` (same number). The first-set files `public/art/characters/cNN.jpg` are kept unchanged, and both sets can be picked in `/admin` → สมาชิก (first set: s01–s19, second set: v01–v19).

| Member | Nickname | Shown as | Portrait | Made from photo | Costume | Canva image | Canva design |
|---|---|---|---|---|---|---|---|
| m01 | เก๋ | พ. พี่เสกเก๋ | v2/c17 | p17 | rock star: studded leather jacket, bandana, electric guitar | MAHcq0z2KG4 | DAHcq7kQIwo |
| m02 | เติ้ล | พ. พระถังซัมจั๋งเติ้ล | v2/c16 | p16 | pilgrim monk: red-gold kasaya, five-Buddha crown, staff | MAHcq-j3l1g | DAHcq8GXp6U |
| m03 | แตง | พ. พยาบาลแตง | v2/c10 | p10 | nurse: white uniform, cap, stethoscope | MAHcq2SwGmg | DAHcq5R9ec4 |
| m04 | ทวน | พ. โพไซดอนทวน | v2/c06 | p06 | Poseidon: toga, gold crown, trident | MAHcq8n4MK4 | DAHcq5ne6zo |
| m05 | ไต้ฝุ่น | พ. แพะไต้ฝุ่น | v2/c07 | p07 | fluffy white goat suit with horns, bell collar | MAHcq2D28ys | DAHcqyAJfAY |
| m06 | พฤกษ์ | พ. พยากรณ์อากาศพฤกษ์ | v2/c12 | p12 | TV weather presenter: suit, pointer, umbrella, sun/cloud props | MAHcq9jSn3k | DAHcq_M5QiI |
| m07 | ปลา | พ. พจมานปลา | v2/c08 | p08 | พจมาน สว่างวงศ์: two long braids, white round-collar blouse, dark skirt (redone 3 Dec) | MAHcq-x99SI | DAHcq8PR16U |
| m08 | ตัง | พ. พิพากษาตัง | v2/c02 | p02 | judge: black robe, gavel | MAHcq5q6vVA | DAHcq2MnXkY |
| m09 | เมษ์ | พ. พาวเวอร์พัฟเกิร์ลเมษ์ | v2/c14 | p14 | pink superhero-girl dress, black belt, red bow | MAHcqzME7eo | DAHcq7DYnd0 |
| m10 | แนน | พ. แพทย์แนน (was พิลาทิส) | v3/c11 | p11 | pilates: long-sleeve zip jacket (covered), pilates ring (redone 3 Dec) | MAHcq_wPn_U | DAHcq6t035M |
| m11 | อุ่น | พ. พาวเวอร์พัฟเกิร์ลอุ่น | v2/c13 | p13 | blue superhero-girl dress, black belt, pigtails | MAHcq8pDwco | DAHcq4aGTCY |
| m12 | อลัน | พ. เพนกวินอลัน | v2/c04 | p04 | penguin onesie, orange bow tie | MAHcq_2rlSo | DAHcq7QE-Po |
| m13 | วัลย์ | พ. พริตตี้วัลย์ | v2/c05 | p05 | motor-show presenter: red-white racing outfit beside a sports car (redone 3 Dec) | MAHcq-dR5Kw | DAHcq8WZtWg |
| m14 | ปั้น | พ. พงษ์สิทธิ์ คำภีร์ ปั้น | v2/c09 | p09 | folk-rock singer style: denim shirt, red bandana, acoustic guitar (own face, not the celebrity's) | MAHcq4F6caA | DAHcq1U_Ccc |
| m15 | พัตเตอร์ | พ. พม่าพัตเตอร์ (was พาวเวอร์พัฟเกิร์ล) | v3/c01 | p01 | green superhero-girl dress, black belt | MAHcqwNPGaA | DAHcq4JF-G0 |
| m16 | อ้อน | พ. พญานาคอ้อน | v2/c15 | p15 | golden naga armour and crown | MAHcqwbVHm8 | DAHcqyyzA7U |
| m17 | ฟ้า | พ. พะยูนฟ้า | v2/c18 | p18 | grey dugong onesie with sea-grass | MAHcq9_wexA | DAHcq7Czz4Y |
| m18 | ฟิว | พ. พระเอกลิเกฟิว | v2/c19 | p19 | likay hero: sequinned jacket, jeweled headdress with plume | MAHcq3Na-3E | DAHcq1vj8og |

**Third set (3 Dec 2026):** แนน → แพทย์ (doctor, `v3/c11.jpg`, Canva image MAHcq4Gb5tE) and พัตเตอร์ → พม่า (Burmese outfit with thanaka, `v3/c01.jpg`, Canva image MAHcqwQHUKI), both made from clearer face photos kept in `art-sources/` (p11-face, Canva MAHcq975Dyo; p01-face, Canva MAHcqxcpPAQ); exported from design DAHcrNNies4, pages 4 and 3. Applied to the live database by the `2026-12-03-new-cast-3` migration. The v2 rows above for them are kept for reference.

Names are shown as “พ. ” + character + nickname. When the character has a space in it, a space is added before the nickname (พ. พงษ์สิทธิ์ คำภีร์ ปั้น).

## First set (kept, no longer used)

Used from launch until 3 Dec 2026. Files: `public/art/characters/cNN.jpg`.

Each costume portrait `cNN` was made in Canva from real photo `pNN` (same number). Only the costume portrait is set for each member; the real-photo field is empty.

| Member | Nickname | Character | Portrait | Made from photo | Costume |
|---|---|---|---|---|---|
| m01 | เก๋ | พ. พ่อเก๋ | c17 | p17 | goat rancher (พ่อค้าแพะ) |
| m02 | เติ้ล | พ. พัสดุเติ้ล | c16 | p16 | delivery courier (พนักงานส่งพัสดุ) |
| m03 | แตง | พ. พนักงานต้อนรับบนเครื่องบินแตง | c10 | p10 | flight attendant (พนักงานต้อนรับบนเครื่องบิน) |
| m04 | ทวน | พ. พระเอกลิเกทวน | c06 | p06 | likay hero (พระเอกลิเก) |
| m05 | ไต้ฝุ่น | พ. พนักงานดับเพลิงไต้ฝุ่น | c07 | p07 | firefighter (พนักงานดับเพลิง) |
| m06 | พฤกษ์ | พ. พญานาคพฤกษ์ | c12 | p12 | golden naga (พญานาค) |
| m07 | ปลา | พ. พรรณไม้ปลา | c08 | p08 | flower fairy (พรรณไม้) |
| m08 | ตัง | พ. พิธีกรตัง | c02 | p02 | game-show host (พิธีกรเกมโชว์) |
| m09 | เมษ์ | พ. พริกเมษ์ | c14 | p14 | chili pepper (พริก) |
| m10 | แนน | พ. พรานแนน | c11 | p11 | safari explorer (พรานป่า) |
| m11 | อุ่น | พ. พิซซ่าอุ่น | c13 | p13 | pizza mascot (พิซซ่า) |
| m12 | อลัน | พ. พ่อค้าอลัน | c04 | p04 | market vendor (พ่อค้าตลาดน้ำ) |
| m13 | วัลย์ | พ. พยาบาลวัลย์ | c05 | p05 | nurse (พยาบาล) |
| m14 | ปั้น | พ. พ่อบ้านปั้น | c09 | p09 | butler (พ่อบ้าน) |
| m15 | พัตเตอร์ | พ. พ่อมดพัตเตอร์ | c01 | p01 | wizard (พ่อมด) |
| m16 | อ้อน | พ. พร้อมนอนอ้อน | c15 | p15 | vacation mode (พนักงานพร้อมพัก) |
| m17 | ฟ้า | พ. แพนด้าฟ้า | c18 | p18 | panda onesie (แพนด้า) |
| m18 | ฟิว | พ. พ่อครัวฟิว | c19 | p19 | chef (พ่อครัว) — added 3 Dec 2026 |

Not used: **c03** (chef, from p03).

Character names are set in `/admin` and shown as “พ. ” + character + nickname (e.g. character `พ่อ` + `เก๋` → **พ. พ่อเก๋**). They were renamed on 3 Dec 2026 to match each costume.

## Changing a costume

1. In Canva, generate a new image with the person's source photo (below) as the reference. Keep the face the same: no text on the image and no sunglasses.
2. Export at 1080 px wide, crop/resize to 600×800 (3:4) and replace `public/art/characters/v2/cNN.jpg` **using the same file name**. Nothing needs to change in `/admin` or Firestore.
3. Push to `main`; Vercel redeploys by itself.

To give someone a different existing portrait instead, change it in `/admin` → สมาชิก, and update this table and `SEED_MEMBERS`.

## Canva IDs (account used to make the portraits)

Source photos uploaded to Canva (use as the image reference):

| Photo | Canva media ID | | Photo | Canva media ID |
|---|---|---|---|---|
| p01 | MAHco480l2M | | p10 | MAHco5-J-1E |
| p02 | MAHcow5LrYE | | p11 | MAHco1qfLdI |
| p03 | MAHco2Bn040 | | p12 | MAHco_jpfbk |
| p04 | MAHco44-n_A | | p13 | MAHco1z7KNA |
| p05 | MAHco-oPUhc | | p14 | MAHcozcHht4 |
| p06 | MAHco5FJna4 | | p15 | MAHco8lSCAo |
| p07 | MAHco9qzjnQ | | p16 | MAHco06ZijQ |
| p08 | MAHco_Sq_VU | | p17 | MAHcozFlSZg |
| p09 | MAHcoyEbkUA | | p18 | MAHcozEIWgg |
| | | | p19 | MAHcpV8fjJQ |

Designs the first-set portraits were exported from:

| Portrait | Canva design |
|---|---|
| c01 | DAHcowyoyTo |
| c02, c03, c04 | DAHco1jDkBs (3 pages) |
| c05 | DAHcpJ68GiU |
| c07 | DAHcpPgCX9M |
| c08 | DAHcpB6Q_h4 |
| c09 | DAHcpF1afIk |
| c10 | DAHcpAfUmpc |
| c11 | DAHcpMefOkc |
| c12 | DAHcpB7lhIo |
| c15 | DAHcpDacvCY |
| c19 | DAHcpXz3a44 (generated image MAHcpUFdJ5g) |
| c06 | DAHcpE2k83Q (multi-page, s06–s12 batch; page order may not match) |
| c13, c14, c16, c17, c18 | DAHcpHZZN1M (multi-page, s13–s18 batch; page order may not match) |

The files in `public/art/characters/` (and `v2/`) are the source of truth. If the Canva copies are gone, regenerate from `public/art/photos/pNN.jpg`.


## อุ่น · พระแม่กวนอิม (set 3)

| m11 | อุ่น | พ. พระแม่กวนอิมอุ่น | v3/c13 | p13 | white Guanyin robe, veil, gold crown, vase with willow branch | MAHcq2YICJY | DAHcwE1vDRE |
