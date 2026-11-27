import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function dosDateTime(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const dosTime =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((date.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f);
  return { dosTime, dosDate };
}

interface ZipEntry {
  nameBuf: Buffer;
  data: Buffer;
  compressed: Buffer;
  method: number;
  crc: number;
  dosTime: number;
  dosDate: number;
  offset: number;
}

const EXCLUDE_NAMES = new Set([
  'node_modules',
  '.git',
  '.data',
  '.aistudio',
  'supernova-platform.zip',
  'supernova-site.zip',
  '.DS_Store'
]);

function collectDeployFiles(rootDir: string, relBase = ''): { relPath: string; fullPath: string }[] {
  const absDir = path.join(rootDir, relBase);
  if (!fs.existsSync(absDir)) return [];
  const entries = fs.readdirSync(absDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  const out: { relPath: string; fullPath: string }[] = [];

  for (const entry of entries) {
    if (EXCLUDE_NAMES.has(entry.name)) continue;
    if (entry.name.startsWith('.env') && entry.name !== '.env.example') continue;
    if (entry.name.endsWith('.zip')) continue;

    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    const full = path.join(rootDir, rel);
    if (entry.isDirectory()) {
      out.push(...collectDeployFiles(rootDir, rel));
    } else if (entry.isFile()) {
      out.push({ relPath: rel.replace(/\\/g, '/'), fullPath: full });
    }
  }
  return out;
}

export function buildDeployZipBuffer(rootDir: string): Buffer {
  const files = collectDeployFiles(rootDir);
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  const entries: ZipEntry[] = [];
  let offset = 0;

  for (const f of files) {
    const data = fs.readFileSync(f.fullPath);
    const stat = fs.statSync(f.fullPath);
    const { dosTime, dosDate } = dosDateTime(stat.mtime);
    const crc = crc32(data);
    const deflated = zlib.deflateRawSync(data, { level: 6 });
    const useDeflate = deflated.length < data.length;
    const compressed = useDeflate ? deflated : data;
    const method = useDeflate ? 8 : 0;
    const nameBuf = Buffer.from(f.relPath, 'utf-8');

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // Local file header signature
    localHeader.writeUInt16LE(20, 4);         // Version needed to extract (2.0)
    localHeader.writeUInt16LE(0x0800, 6);     // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8);     // Compression method
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);         // Extra length

    entries.push({ nameBuf, data, compressed, method, crc, dosTime, dosDate, offset });
    localParts.push(localHeader, nameBuf, compressed);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  let cdSize = 0;
  for (const e of entries) {
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);          // Central directory signature
    cd.writeUInt16LE(20, 4);                  // Version made by
    cd.writeUInt16LE(20, 6);                  // Version needed
    cd.writeUInt16LE(0x0800, 8);              // UTF-8 flag
    cd.writeUInt16LE(e.method, 10);
    cd.writeUInt16LE(e.dosTime, 12);
    cd.writeUInt16LE(e.dosDate, 14);
    cd.writeUInt32LE(e.crc, 16);
    cd.writeUInt32LE(e.compressed.length, 20);
    cd.writeUInt32LE(e.data.length, 24);
    cd.writeUInt16LE(e.nameBuf.length, 28);
    cd.writeUInt16LE(0, 30);                  // Extra len
    cd.writeUInt16LE(0, 32);                  // Comment len
    cd.writeUInt16LE(0, 34);                  // Disk number
    cd.writeUInt16LE(0, 36);                  // Internal attrs
    cd.writeUInt32LE(0, 38);                  // External attrs
    cd.writeUInt32LE(e.offset, 42);           // Local header offset

    centralParts.push(cd, e.nameBuf);
    cdSize += cd.length + e.nameBuf.length;
  }

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);          // EOCD signature
  eocd.writeUInt16LE(0, 4);                   // Disk number
  eocd.writeUInt16LE(0, 6);                   // Start disk
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);                  // Comment len

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}
