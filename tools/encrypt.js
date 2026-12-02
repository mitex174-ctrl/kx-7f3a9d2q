/**
 * Шифрование фотографий для сайта-приглашения.
 * Формат .enc: [magic "KXPH"(4)] [version(1)] [salt(16)] [iv(12)] [AES-256-GCM ciphertext + tag]
 * Ключ: PBKDF2-SHA256(passphrase, salt, 200000 итераций, 32 байта)
 *
 * Использование:
 *   node tools/encrypt.js "<пароль>" <папка_с_фото>
 *
 * Пример:
 *   node tools/encrypt.js "08.12.2024" "C:\Users\...\мои фото"
 *
 * Результат: assets/photos/<имя>.jpg.enc (шифр), оригиналы переезжают в backup-папку.
 */
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const MAGIC = Buffer.from("KXPH", "ascii");
const VERSION = 1;
const SALT_LEN = 16;
const IV_LEN = 12;
const ITERATIONS = 200000;

const PASSPHRASE = process.argv[2];
const SRC_DIR = process.argv[3];

if (!PASSPHRASE || !SRC_DIR) {
  console.error('Использование: node tools/encrypt.js "<пароль>" <папка_с_фото>');
  process.exit(1);
}
if (!fs.existsSync(SRC_DIR)) {
  console.error("Папка не найдена: " + SRC_DIR);
  process.exit(1);
}

const OUT_DIR = path.join(__dirname, "..", "assets", "photos");
const BACKUP_DIR = path.join(
  path.dirname(path.resolve(SRC_DIR)),
  path.basename(SRC_DIR) + "_ОРИГИНАЛЫ_НЕ_В_САЙТ"
);

fs.mkdirSync(OUT_DIR, { recursive: true });

function encryptBuffer(buf, passphrase) {
  const salt = crypto.randomBytes(SALT_LEN);
  const iv = crypto.randomBytes(IV_LEN);
  const key = crypto.pbkdf2Sync(Buffer.from(passphrase, "utf8"), salt, ITERATIONS, 32, "sha256");
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(buf), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([MAGIC, Buffer.from([VERSION]), salt, iv, enc, tag]);
}

const files = fs
  .readdirSync(SRC_DIR)
  .filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
  .filter((f) => !f.endsWith(".enc"));

if (files.length === 0) {
  console.error("В папке нет фото (jpg/png/webp): " + SRC_DIR);
  process.exit(1);
}

console.log("Пароль: " + PASSPHRASE);
console.log("Шифрую " + files.length + " файл(ов)...\n");

for (const f of files) {
  const src = path.join(SRC_DIR, f);
  const plain = fs.readFileSync(src);
  const enc = encryptBuffer(plain, PASSPHRASE);

  // имя сохраняем: reason-1.jpg.enc, gallery-1.jpg.enc и т.п.
  const outName = f + ".enc";
  const outPath = path.join(OUT_DIR, outName);
  fs.writeFileSync(outPath, enc);

  // оригинал убираем из сайта — он НЕ должен попасть в репозиторий
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  fs.renameSync(src, path.join(BACKUP_DIR, f));

  const pct = ((enc.length / plain.length - 1) * 100).toFixed(0);
  console.log(
    `  ${f} -> assets/photos/${outName}  (${plain.length} -> ${enc.length} байт, +${pct}%)`
  );
}

console.log("\nГотово! Оригиналы сохранены в: " + BACKUP_DIR);
console.log("Оригиналы НЕ загружайте на сайт — только .enc файлы.");
