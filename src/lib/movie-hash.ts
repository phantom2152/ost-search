export async function movieHash(file: File): Promise<string> {
  const CHUNK = 65536;
  if (file.size < CHUNK * 2) throw new Error("File is too small to hash");
  let hash = BigInt(file.size);
  for (const start of [0, file.size - CHUNK]) {
    const view = new DataView(await file.slice(start, start + CHUNK).arrayBuffer());
    for (let i = 0; i < CHUNK; i += 8) {
      hash = BigInt.asUintN(64, hash + view.getBigUint64(i, true));
    }
  }
  return hash.toString(16).padStart(16, "0");
}
