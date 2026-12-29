import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const [, , source, output, ...sizes] = process.argv;
const placements = {
  main: [1920, 1080],
  banner: [2560, 1080],
  card: [1320, 800],
  pick: [2400, 1350],
  mobile: [1080, 1080],
};
if (!source || !output)
  throw Error("Usage: node covers.mjs MASTER NEW_DIRECTORY [WIDTHxHEIGHT ...]");
for (const size of sizes) {
  if (!/^[1-9]\d{0,3}x[1-9]\d{0,3}$/.test(size))
    throw Error("Invalid dimensions");
  const [width, height] = size.split("x").map(Number);
  if (width * height > 32000000) throw Error("Maximum 32 megapixels");
  placements[size] = [width, height];
}
const master = sharp(source, { limitInputPixels: 64000000 }).rotate();
await master.metadata();
await mkdir(output, { mode: 0o700 });
for (const [name, [width, height]] of Object.entries(placements)) {
  await master
    .clone()
    .resize(width, height, { fit: "cover" })
    .webp({ quality: 88 })
    .toFile(join(output, name + ".webp"));
}
