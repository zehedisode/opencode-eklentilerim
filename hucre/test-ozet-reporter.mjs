import { inspect } from 'node:util';

const kisa = (v) => inspect(v, { depth: 3, breakLength: Infinity, maxArrayLength: 20, maxStringLength: 160 }).replace(/\s+/g, ' ');

export default async function* ozet(source) {
  const hatalar = [];
  const stderr = new Map();
  let ozet;
  for await (const { type, data } of source) {
    if (type === 'test:fail') {
      const hata = data.details?.error;
      if (hata?.failureType !== 'subtestsFailed') hatalar.push([data.name, hata]);
    } else if (type === 'test:stderr') {
      stderr.set(data.file, (stderr.get(data.file) ?? '') + data.message);
    } else if (type === 'test:summary') {
      ozet = data;
    }
  }
  for (const [ad, hata] of hatalar) {
    const neden = hata?.cause ?? hata;
    const tur = neden?.name ?? hata?.name ?? 'Hata';
    let deger;
    if (neden && typeof neden === 'object' && 'expected' in neden && 'actual' in neden) {
      deger = `beklenen=${kisa(neden.expected)} gerçek=${kisa(neden.actual)}`;
    } else {
      deger = String(neden?.message ?? hata?.message ?? hata?.cause ?? neden).split('\n')[0];
      if (deger === 'test failed') {
        const satir = (stderr.get(ad) ?? '').split('\n').find((s) => /^[A-Za-z_$][\w$]*Error:/.test(s));
        if (satir) deger = satir;
      }
    }
    yield `✖ ${ad} [${tur}] ${deger}\n`;
  }
  if (ozet) {
    const c = ozet.counts;
    const ek = [c.skipped && `${c.skipped} atlandı`, c.cancelled && `${c.cancelled} iptal`].filter(Boolean).join(', ');
    yield c.failed
      ? `ℹ ${c.tests} test: ${c.passed} geçti, ${c.failed} başarısız${ek ? ', ' + ek : ''}\n`
      : `✔ ${c.passed}/${c.tests} test geçti${ek ? ' (' + ek + ')' : ''}\n`;
  }
}
