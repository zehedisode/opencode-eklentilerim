const plugin = require("@opencode/plugin");

const MODEL = { providerID: "opencode-go", id: "muse-ember-1.1", variant: "minimal" };
const SPACE_WAIT_MS = 320;
const REQUEST_TIMEOUT_MS = 15000;

const SYSTEM_FIX = [
  "Sen bir Türkçe metin düzelticisisin. Kullanıcının mesajındaki imla, noktalama ve dil bilgisi hatalarını düzelt; cümleyi düzgün ve kurallı biçimde yaz.",
  "Kurallar: Cümlenin anlamını, niyetini ve kapsamını koru; yeni istek, bilgi, gerekçe veya ayrıntı ekleme, kelimeleri gereksiz yere değiştirme. Sadece hataları düzelt, üslubu ve kelime seçimini mümkün olduğunca koru. Dosya yollarını, komutları, kodları, isimleri ve teknik terimleri aynen bırak. Yalnızca düzeltilmiş metni döndür.",
  "Örnek: 'bu eklentiyi kontrol edermisin ama bişey değiştirme' -> 'Bu eklentiyi kontrol eder misin ama bir şey değiştirme.'",
  "Örnek: 'dün yaptıgımız eklentide bi hata var gibi bakabilirmisin' -> 'Dün yaptığımız eklentide bir hata var gibi, bakabilir misin?'",
].join("\n");

const SYSTEM_CLEAR = [
  "Sen bir Türkçe metin düzenleyicisisin. Kullanıcının mesajını anlamını, niyetini ve kapsamını kaybettirmeden daha net, akıcı ve anlaşılır biçimde yeniden yaz.",
  "Kurallar: Yeni istek, bilgi, gerekçe veya ayrıntı ekleme; hiçbir şeyi çıkarma. Devrik veya belirsiz ifadeleri aynı anlamı koruyarak daha iyi ifade et. Dosya yollarını, komutları, kodları, isimleri ve teknik terimleri aynen koru. Yalnızca yeniden yazılmış metni döndür.",
  "Örnek: 'bu eklentiyi kontrol edermisin ama bişey değiştirme' -> 'Bu eklentiyi kontrol eder misin? Ancak herhangi bir değişiklik yapma.'",
  "Örnek: 'dün yaptıgımız eklentide bi hata var gibi bakabilirmisin' -> 'Dün yaptığımız eklentide bir hata var gibi görünüyor; bakabilir misin?'",
].join("\n");

const FAST_FIX = {
  "kontrol et": "Kontrol et.",
  "özetle": "Özetle.",
  "devam et": "Devam et.",
  "yardım et": "Yardım et.",
};

const STAGE = {
  1: { label: "Düzeltiliyor", title: "Yazımı düzelt", system: SYSTEM_FIX, maxLen: (n) => n * 1.4 + 40 },
  2: { label: "Netleştiriliyor", title: "Netleştir", system: SYSTEM_CLEAR, maxLen: (n) => n * 1.8 + 60 },
};

function fastFix(text) {
  return FAST_FIX[text.toLocaleLowerCase("tr-TR")];
}

function clean(text) {
  let out = String(text || "").trim();
  if (out.startsWith("```") && out.endsWith("```")) out = out.slice(3, -3).trim();
  out = out
    .split("\n")
    .filter((line) => !line.trim().startsWith("```"))
    .join("\n")
    .trim();
  if ((out.startsWith('"') && out.endsWith('"')) || (out.startsWith("“") && out.endsWith("”"))) {
    out = out.slice(1, -1).trim();
  }
  return out;
}

function criticalTokens(text) {
  const tokens = new Set();
  const patterns = [
    /`[^`]+`/g,
    /"[^"\n]+"|'[^'\n]+'|“[^”\n]+”/g,
    /https?:\/\/\S+/g,
    /\b[\w.-]+(?:\/[\w.-]+)+\b/g,
    /\b[\w-]+\.(?:ts|tsx|js|jsx|json|jsonc|md|css|html|py|rs|toml|yaml|yml|sh)\b/g,
    /\b\d{2,}\b/g,
  ];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) tokens.add(match[0]);
  }
  return [...tokens];
}

function preserves(original, rewritten) {
  for (const token of criticalTokens(original)) {
    if (!rewritten.includes(token)) return false;
  }
  return true;
}

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("zaman aşımı")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

module.exports = plugin.defineWindow((ctx) => {
  const Composer = ctx.GetService("Composer");
  const Server = ctx.GetService("Server");
  const stateChanged = ctx.CreateSignal();

  let pending = null; // { base, stage, spaces }
  let timer = null;
  let busy = false;
  let busyStage = 1;
  let lastResult = null; // { stage, text }
  let applied = null;

  function refresh() {
    stateChanged.Fire();
  }

  function cancelTimer() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (pending) {
      pending = null;
      refresh();
    }
  }

  async function rewrite(original, stage) {
    if (stage === 1) {
      const fast = fastFix(original);
      if (fast) return fast;
    }
    let context = "";
    try {
      const directory = typeof Composer.Directory === "function" ? Composer.Directory() : "";
      const name = directory ? directory.split("/").filter(Boolean).pop() : "";
      if (name) context = `Proje klasörü: ${name}\n`;
    } catch {}
    const system = STAGE[stage].system;
    const res = await withTimeout(
      Server.RequestAsync("POST", "/api/experimental/generate/text", {
        model: MODEL,
        prompt: `${system}\n\n${context}Mesaj:\n${original}`,
      }),
      REQUEST_TIMEOUT_MS,
    );
    if (!res || !res.ok) throw new Error(res && res.status ? `HTTP ${res.status}` : "Sunucu yanıt vermedi");
    const text = clean(res.json && res.json.data ? res.json.data.text : "");
    if (!text) throw new Error("Boş yanıt geldi");
    if (!preserves(original, text)) return null;
    if (text.length > STAGE[stage].maxLen(original.length)) return null;
    return text;
  }

  function currentText() {
    return String(Composer.Text() || "");
  }

  async function applyRewrite(base, stage) {
    pending = null;
    refresh();
    const next = await rewrite(base, stage).catch(() => null);
    busy = false;
    const raw = currentText();
    const sameBase = raw.trim() === base;
    if (!next || next === base) {
      // Düzeltme yapılamadı: sadece tetikleyen boşlukları temizle, metne dokunma.
      if (sameBase && / +$/.test(raw)) {
        applied = base;
        Composer.SetText(base);
        if (typeof Composer.Focus === "function") Composer.Focus();
      }
      refresh();
      return;
    }
    if (!sameBase) {
      // Kullanıcı bu sırada metni değiştirdi, sonucu uygulama.
      refresh();
      return;
    }
    lastResult = { stage, text: next };
    applied = next;
    Composer.SetText(next);
    if (typeof Composer.Focus === "function") Composer.Focus();
    refresh();
  }

  function schedule(base, stage, spaces) {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    pending = { base, stage, spaces };
    refresh();
    timer = setTimeout(() => {
      timer = null;
      const job = pending;
      pending = null;
      if (!job) return;
      const raw = currentText();
      const trailing = (raw.match(/ +$/) || [""])[0].length;
      if (raw.trim() !== job.base) {
        refresh();
        return;
      }
      if (job.stage === 1 && trailing < 3) {
        refresh();
        return;
      }
      if (job.stage === 2 && trailing !== 2) {
        refresh();
        return;
      }
      if (busy) return;
      busy = true;
      busyStage = job.stage;
      pending = null;
      refresh();
      task.spawn(async () => {
        await applyRewrite(job.base, job.stage);
      });
    }, SPACE_WAIT_MS);
  }

  function onChanged(text) {
    const raw = String(text || "");
    if (applied !== null) {
      const same = raw === applied;
      applied = null;
      if (same) {
        refresh();
        return;
      }
    }
    if (lastResult && raw === lastResult.text) {
      cancelTimer();
      return;
    }
    const trailing = (raw.match(/ +$/) || [""])[0].length;
    const base = raw.trim();
    if (lastResult && base !== lastResult.text) lastResult = null;
    if (!base) {
      cancelTimer();
      refresh();
      return;
    }
    if (busy) {
      refresh();
      return;
    }
    if (trailing >= 3) {
      schedule(base, 1, trailing);
      return;
    }
    if (trailing === 2 && lastResult && lastResult.stage === 1 && base === lastResult.text) {
      schedule(base, 2, 2);
      return;
    }
    cancelTimer();
    refresh();
  }

  if (Composer.TextChanged && typeof Composer.TextChanged.Connect === "function") {
    Composer.TextChanged.Connect((text) => onChanged(text));
  }

  ctx.Disposing.Connect(() => {
    cancelTimer();
  });

  function triggerNow(stage) {
    if (busy) return true;
    const raw = currentText();
    const base = raw.trim();
    if (!base) return false;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    pending = null;
    busy = true;
    busyStage = stage;
    refresh();
    task.spawn(async () => {
      await applyRewrite(base, stage);
    });
    return true;
  }

  ctx.AddCommand({
    id: "duzelt",
    title: "Lucid: Yazımı düzelt",
    description: "Lucid: Mesaj kutusundaki yazım ve noktalama hatalarını düzeltir (3×Boşluk)",
    keywords: "lucid duzelt yazim noktalama imla",
    section: "prompt",
    bind: "mod+shift+n",
    enabled: () => (typeof Composer.Active === "function" ? Composer.Active() : true),
    run: () => triggerNow(1),
  });

  ctx.AddCommand({
    id: "netlestir",
    title: "Lucid: Mesajı netleştir",
    description: "Lucid: Mesajı anlamını kaybettirmeden daha anlaşılır yeniden yazar (düzeltmeden sonra 2×Boşluk)",
    keywords: "lucid netlestir prompt duzelt anlasilir",
    section: "prompt",
    enabled: () => (typeof Composer.Active === "function" ? Composer.Active() : true),
    run: () => triggerNow(2),
  });

  ctx.AddComposerPill({
    id: "netlestir",
    order: 100,
    show: () => {
      stateChanged.Version();
      const text = currentText().trim();
      if (!text) return undefined;
      if (busy) return { label: `Lucid: ${STAGE[busyStage].label}...`, title: STAGE[busyStage].title };
      if (pending) {
        const st = STAGE[pending.stage];
        return { label: `Lucid: ${st.label}...`, title: st.title };
      }
      if (lastResult && lastResult.stage === 1 && text === lastResult.text) {
        return { label: "Lucid: 2×Boşluk → daha net", title: "Beğenmediysen iki kez boşluğa bas, anlamı korunarak daha anlaşılır yazılır" };
      }
      return {
        label: "Lucid",
        title: "3×Boşluk: yazımı düzelt · ardından 2×Boşluk: anlamı koruyarak netleştir",
      };
    },
    run: () => {
      if (busy) return;
      const text = currentText().trim();
      if (!text) return;
      if (lastResult && lastResult.stage === 1 && text === lastResult.text) triggerNow(2);
      else triggerNow(1);
    },
  });
});
