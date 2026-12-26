# OpenCode Eklentilerim

Kişisel OpenCode eklentilerim: **Lucid** ve **Hücre**.

## Eklentiler

### Lucid (lucid/)
Lucid, OpenCode'daki mesaj kutusuna yazılan metni netleştiren bir eklentidir: 3 kez boşluk yazımı düzeltir, ardından 2 kez boşluk anlamı koruyarak daha anlaşılır yazar.

### Hücre (hucre/)
Hücre (Cell Mode), OpenCode oturumunu tek bir `execute` hücresiyle çalıştırmaya yarayan deneysel bir eklentidir. İlk hücrede yardımcı bir set yükler; komut çalıştırma, güvenli çoklu dosya düzenleme, arka plan işleri, kısa test raporu ve alt ajan yönetimi için hazır araçlar sunar.

- `index.ts`: eklenti girişi, sistem kuralları ve yardımcıların yüklenmesi.
- `helpers.txt`: oturumun ilk hücresinde yüklenecek yardımcı set (`K`).
- `test-ozet-reporter.mjs`: Node testleri için tek satırlık hata özeti veren raporlayıcı.

## Kurulum

~~~bash
cp -a lucid hucre ~/.config/opencode/plugins/
~~~

OpenCode'u yeniden başlatın veya yeni bir oturum açın.

Hücre için `~/.config/opencode/opencode.json` içinde şu ayarlar açık olmalıdır:

~~~json
{
  "experimental": {
    "full_codemode": true,
    "codemode_repl": true
  }
}
~~~

## Notlar

- Hücre yardımcıları ilk hücrede yüklenir; sonraki hücrelerde `K` olarak hatırlanır.
- Hücre'nin test raporlayıcı yolu, eklentinin kurulu olduğu klasöre göre otomatik bulunur.
- Ayrıntılı kullanım: [hucre/README.md](hucre/README.md)
