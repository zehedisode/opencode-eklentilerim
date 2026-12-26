# Hücre (Cell Mode)

Hücre, OpenCode oturumunda tek bir `execute` aracını dışarıda bırakıp diğer tüm araçları onun içinden kullanan deneysel bir eklentidir. İlk hücrede `helpers.txt` içindeki yardımcıları sisteme ekler; yardımcılar sonraki hücrelerde `K` nesnesi olarak yaşar.

## Dosyalar

- `index.ts`: eklenti tanımı, kurallar ve `execute` dışındaki araçları gizleyen bağlam kancası.
- `helpers.txt`: `K` yardımcı seti (q, kirp, sh, yama, bg, durum, iptal, bekle, ajanBaslat, ajanBekle).
- `test-ozet-reporter.mjs`: `node --test` için özel raporlayıcı; başarılı testte tek satır, hatalı testte ad + beklenen/gerçek değer yazar.

## Kurulum

~~~bash
cp -a hucre ~/.config/opencode/plugins/
~~~

`~/.config/opencode/opencode.json` içinde:

~~~json
{
  "experimental": {
    "full_codemode": true,
    "codemode_repl": true
  }
}
~~~

Yeni oturumda eklenti yüklenir; ilk hücredeki yardımcı bloğu bir kez çalıştırılır.

## Temel kullanım

~~~js
// Komut çalıştır: 3 sn içinde biterse sonuç, sürerse arka plan işi döner
const r = await K.sh('node --test --test-reporter=...', { workdir: '/proje', filtre: 'FAIL|Error' });
// r.calisiyor true ise sonuç sonra alınır:
const b = await K.bekle(r.id, { sn: 60, filtre: 'FAIL|Error' });

// Birden çok değişikliği ya hep ya hiç yaz
const y = await K.yama('src/app.js', [['eski parça', 'yeni parça'], ['başka eski', 'başka yeni']]);

// Alt ajanları birlikte başlat ve sınırlı bekle
const aj = await K.ajanBaslat([{ ad: 'inceleme', gorev: '...' }]);
const sonuc = await K.ajanBekle(aj, { sn: 90 });
~~~

## Davranış notları

- `K.sh` varsayılan olarak en fazla 3 saniye bekler (`bgSn: 3`); bitmezse işi arka plana alır. Zorla ön plan için `bgSn: 0`, daha uzun tampon için `bgSn: 5` kullanılabilir. Doğrudan `tools.shell` çağrıları bu eşiğe dahil değildir.
- `K.yama` değişikliklerden biri uyuşmazsa hiçbir şeyi yazmaz.
- `K.ajanBaslat` her ajana ayrı klasör açar, sonuç sözleşmesini ekler ve hepsini birlikte başlatır; `K.ajanBekle` bitenlerin özetini, eksik kalanları ve dosya durumunu döndürür.
- Arka plan günlükleri `/tmp/opencode/isler` altında tutulur.
