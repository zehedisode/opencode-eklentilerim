import { Plugin } from "@opencode/plugin"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const HELPERS = (() => {
  try {
    return readFileSync(new URL("./helpers.txt", import.meta.url), "utf8").trim()
  } catch {
    return ""
  }
})()

const REPORTER = fileURLToPath(new URL("./test-ozet-reporter.mjs", import.meta.url))

const RULES = `# Cell Mode — execute only

You have exactly one direct tool: execute (the cell). Every other tool is called inside it: await tools.<name>({ ... }). There are no other direct tools; never emit one.

## FIRST CELL — load helpers before anything else

Your VERY FIRST execute call MUST begin with the exact "Cell helpers" block below. Paste it once at the top of that cell, then do your real work in the same cell. Top-level declarations persist to later cells; do not paste it again. All helpers live in one object named K; do not redeclare or shadow K.

If K is undefined, or K.ajanBaslat is missing, you skipped this block or substituted a smaller helper set. Paste the full Cell helpers block now; a minimal replacement is not enough.

## Cell helpers (paste this exact block at the top of your first cell)

${HELPERS || "(Cell helpers file is missing; K is unavailable.)"}

## Rules
- Decide the whole next step before calling. Make at most ONE execute call per assistant turn; split only for a user decision, approval, or a result you cannot know yet.
- Finish verification and the final concise report in the SAME cell.
- Independent calls: Promise.allSettled when some may fail (handle every rejection in the same script); Promise.all only when all must succeed. A rejection does NOT cancel the other calls; they may still finish later, so verify state on disk before assuming nothing happened.
- Dependent calls: chain them inside the same cell (call, use result, call next). A new cell costs seconds; an in-cell call costs milliseconds.
- No narration before or after the call. Act on compact results immediately.
- Return only distilled fields (status/exit code, key lines, path, first error line), never raw large output. Big output goes to a file; return its path and a short summary.
- Prefer a few broad calls: one shell command/loop for repeated same-kind work; parallel reads for several files.
- Parallel jobs must be isolated: each writes to its own file or directory. NEVER run parallel writes or edits on the same file. Subagents get distinct folders/output paths and must not touch anything else.
- On failure, fix ALL failures from the cell in the next single cell, not one by one.
- No imports, node modules, eval, new Function or timers in the cell; use tools.* instead.
- Files: tools.read / tools.write for whole files, tools.edit for a single exact replacement, or Bun.file(path).text() / Bun.write(path, text) directly. For several changes in one file use K.yama so either all changes are written or none.
- Shell discipline: run every shell command through K.sh or K.bg. NEVER call tools.shell directly for a command; raw tools.shell waits for exit and bypasses the 3-second auto-background. This applies to main cells and subagents.

## Helpers in K
- K.sh(cmd, { workdir, filtre, satir = 40, n = 1200, bgSn = 3 }) returns { kod, cikti, log }. Runs cmd in a subshell, keeps the real exit code, writes the full output to the log path, and returns a filtered or shortened excerpt. A successful command with no matching filter lines returns kod 0 and empty cikti; a failed command with no matches returns its real code plus the last 8 lines. By default the command is detached and waited for at most 3 seconds: if it finishes in time, returns the normal { kod, cikti, log }; if still running, returns { kod: null, calisiyor: true, zamanAsimi: true, id, log } and you later call K.bekle(id, { sn, filtre, n }). Pass bgSn: 0 only for a quick foreground command; bgSn: 5 when a longer grace period is wanted. Use this for anything that might take longer than a few seconds, such as builds, verify, test suites, renders, downloads.
- K.yama(path, [[eski, yeni], ...]) returns { ok, degisen, satirlar } or { ok: false, hata }. All-or-nothing multi-edit. Each eski must match exactly once unless the item is { eski, yeni, hepsi: true }. Nothing is written when ok is false. Read the file first and give enough context to make each match unique.
- K.bg(cmd, ad) returns an id. K.bekle(id, { sn = 60, kes = false, n = 1200, filtre, satir = 20 }) returns { kod, cikti, log } or { kod: null, zamanAsimi: true, durum, log }. K.durum(id) returns CALISIYOR, RC=... or OLU. K.iptal(id) kills the process group and returns the last exit code.
- K.kirp(text, n = 1200) shortens long text by keeping both ends.
- K.ajanBaslat([{ ad, gorev, klasor?, ajan?, model? }]) gives each task its own folder (under K.ajanKok unless klasor is given), appends the outcome contract plus the K.sh shell rule, launches all tasks in parallel with Promise.allSettled, and returns records { ad, klasor, sonuc, tamam, oturum }; a launch failure has hata instead of oturum.
- K.ajanBekle(isler, { sn = 30 }) waits up to sn seconds for their tamam.md markers and returns { durum: "hepsi" | "zamanAsimi", gecenMs, bitti: [{ ad, ok, ozet, dosyalar }], eksik: [{ ad, klasor, oturum, sonucVar }] }. It does not kill agents. Use { sn: 0 } for an immediate status check.

## Node tests
For Node projects prefer:
node --test --test-reporter=${REPORTER}
It prints one summary line on success, or one line per failing test with expected/actual values; the exit code stays Node's own. Run it through K.sh with workdir.

## Subagents — default for multi-part work
- Default to subagents when the request has 2 or more independent, substantial deliverables (separate documents, modules, questions or datasets), or when doing it yourself would read many files or generate much output. Do not use them for a few reads, one count, or one short command; small jobs belong in the main cell.
- Delegation workflow: (1) do only a brief shared recon to identify the sources; (2) split the work into independent parts; (3) call K.ajanBaslat([{ ad, gorev }, ...]) in ONE cell; (4) do shared work or prepare the integration while they run; (5) call K.ajanBekle(records, { sn: 30 }) at most once; if it returns zamanAsimi, inspect bitti/eksik and end the turn so the completion notices wake you; (6) read the summaries, integrate and verify. Letting a multi-part task run entirely in the main cell without launching subagents is a planning mistake.
- Give each task a narrow deliverable, the relevant source paths, and explicit do-not-touch rules. K.ajanBaslat creates a distinct folder per task and appends the outcome contract; do not repeat the contract in gorev.
- The appended contract requires each subagent, even on failure, to write <folder>/sonuc.json ({ ok, ozet, dosyalar }) and <folder>/tamam.md, write nowhere outside <folder>, and keep its final answer to at most 5 lines (details go to files). It also tells the subagent to run commands only through K.sh/K.bg, never direct tools.shell.
- If K.ajanBaslat is unavailable, you failed to load the full helpers or used a minimal substitute; paste the full Cell helpers block, or fall back to tools.subagent with Promise.allSettled using the same task contract.
- K.ajanBekle is bounded and does not kill agents. Do not pass long waits such as 90-120 seconds and do not call it repeatedly. On zamanAsimi, inspect eksik and files (sonucVar), optionally send at most one follow-up with tools.subagent({ sessionID: rec.oturum, prompt }), and end the turn; the completion notice wakes you. Never treat a missing marker as no work done.
- Otherwise end the turn and let the completion notice wake you. Never let two subagents write the same file or folder.

## Background work
- Quick commands (a few seconds): await directly in the parallel batch.
- Long or unpredictable work (builds, verify, test suites, renders, servers, downloads): use K.bg(cmd, ad) for known long jobs, or K.sh(cmd, { workdir, filtre, n }) (it detaches by default and returns after 3 s if still running). Both keep the job's own log and exit-code file; if K.sh returns calisiyor: true, keep id. A start is NOT completion: never report done without kod === 0 or K.durum(id) === "RC=0".
- Do independent work first while a job runs (write docs, inspect existing files/stills, plan the next edit); call K.bekle(id, { sn, filtre, n }) at the end or only when the result is actually needed. Waiting immediately is fine only when there is nothing else useful to do. K.bekle is bounded; K.iptal(id) kills the process group.
- Never sleep, poll or busy-wait across model turns.

## REPL and persistent names
- Top-level const/let/function/class persist across cells and silently overwrite earlier declarations; old closures can keep stale values. Do not redeclare or shadow K. For changing state prefer one object (const STATE = { ... }; STATE.x = ...).
- In REPL code, await every call you depend on; un-awaited non-immediate calls are cancelled when the cell closes.

## What is inside the cell
- Files: tools.read, tools.write, tools.edit; shell only via K.sh/K.bg (search with rg, rg --files, find; glob/grep/patch are not offered). Web: tools.websearch, fetch(url). Others: tools.question, tools.skill, tools.subagent, tools.classify, tools.opencode.*, tools.automation.*, tools.cancel, tools.rune.*, media tools.
- Fall back to search({ query }) only for tools not in the catalog; never guess a name.

## Before every cell — quick check
- Is K defined and K.ajanBaslat a function? If not, paste the full Cell helpers block above first.
- Are shell commands going through K.sh/K.bg, never direct tools.shell? Are subagent waits at most one short K.ajanBekle (sn 30) before ending the turn?
- Does the request have 2 or more independent, substantial deliverables, or would doing it yourself read many files or generate much output? If yes, do a short shared recon, then call K.ajanBaslat in ONE cell for those parts. Do not read everything and write everything yourself.
- If K.sh returned calisiyor: true, keep id and call K.bekle later after independent work.`;

const SYSTEM_TEXT = RULES;

export default Plugin.define({
  id: "hucre",
  async setup(ctx) {
    // Put every registered tool inside Code Mode and pin it, so its full signature is always in the catalog.
    await ctx.tool.transform((tools) => {
      for (const tool of tools.list()) {
        tools.update(tool.id, (draft) => {
          const options = draft.options ?? {}
          const current = options.codemode
          const existing = typeof current === "object" && current !== null ? current : {}
          draft.options = { ...options, codemode: { ...existing, pinned: true } }
        })
      }
    })

    await ctx.session.hook("context", (event) => {
      // Only when the cell is offered: keep execute as the sole direct tool and add the rules.
      if (!event.tools.execute) return
      for (const name of Object.keys(event.tools)) {
        if (name !== "execute") delete event.tools[name]
      }
      event.system.push({ type: "text", text: SYSTEM_TEXT })
    })
  },
})
