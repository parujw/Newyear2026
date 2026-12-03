# Cast: who wears which costume

Matched by the organizers in `/admin` on 3 Dec 2026. A fresh database is seeded with the same matches (`lib/seed.ts` → `SEED_MEMBERS`).

Each costume portrait `cNN` was made in Canva from real photo `pNN` (same number). Only the costume portrait is set for each member; the real-photo field is empty.

| Member | Nickname | Character | Portrait | Made from photo | Costume |
|---|---|---|---|---|---|
| m01 | เก๋ | พ. พ่อเก๋ | c17 | p17 | goat rancher (พ่อค้าแพะ) |
| m02 | เติ้ล | พ. พลังเติ้ล | c16 | p16 | delivery courier (พนักงานส่งพัสดุ) |
| m03 | แตง | พ. พริกแตง | c10 | p10 | flight attendant (พนักงานต้อนรับบนเครื่องบิน) |
| m04 | ทวน | พ. พ่อมดทวน | c06 | p06 | likay hero (พระเอกลิเก) |
| m05 | ไต้ฝุ่น | พ. พายุไต้ฝุ่น | c07 | p07 | firefighter (พนักงานดับเพลิง) |
| m06 | พฤกษ์ | พ. พรานพฤกษ์ | c12 | p12 | golden naga (พญานาค) |
| m07 | ปลา | พ. พญาปลา | c08 | p08 | flower fairy (พรรณไม้) |
| m08 | ตัง | พ. พ่อเลี้ยงตัง | c02 | p02 | game-show host (พิธีกรเกมโชว์) |
| m09 | เมษ์ | พ. พิธีกรเมษ์ | c14 | p14 | chili pepper (พริก) |
| m10 | แนน | พ. พยาบาลแนน | c11 | p11 | safari explorer (พรานป่า) |
| m11 | อุ่น | พ. พายอุ่น | c13 | p13 | pizza mascot (พิซซ่า) |
| m12 | อลัน | พ. พระเอกอลัน | c04 | p04 | market vendor (พ่อค้าตลาดน้ำ) |
| m13 | วัลย์ | พ. พวงวัลย์ | c05 | p05 | nurse (พยาบาล) |
| m14 | ปั้น | พ. พระปั้น | c09 | p09 | butler (พ่อบ้าน) |
| m15 | พัตเตอร์ | พ. พลังพัตเตอร์ | c01 | p01 | wizard (พ่อมด) |
| m16 | อ้อน | พ. พุดดิ้งอ้อน | c15 | p15 | vacation mode (พนักงานพร้อมพัก) |
| m17 | ฟ้า | พ. พระพายฟ้า | c18 | p18 | panda onesie (แพนด้า) |

Not used: **c03** (chef, from p03).

The costume names are what each portrait shows. Several don't match the character name (e.g. พ่อมดทวน wears the likay costume, and the wizard costume is on พัตเตอร์). If you want them to match, change the costume in Canva for that person.

## Changing a costume

1. In Canva, generate a new image with the person's source photo (below) as the reference. Keep the face the same: no text on the image and no sunglasses.
2. Export at 1080 px wide, crop/resize to 600×800 (3:4) and replace `public/art/characters/cNN.jpg` **using the same file name**. Nothing needs to change in `/admin` or Firestore.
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

Designs the portraits were exported from:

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
| c06 | DAHcpE2k83Q (multi-page, s06–s12 batch; page order may not match) |
| c13, c14, c16, c17, c18 | DAHcpHZZN1M (multi-page, s13–s18 batch; page order may not match) |

The files in `public/art/characters/` are the source of truth. If the Canva copies are gone, regenerate from `public/art/photos/pNN.jpg`.
