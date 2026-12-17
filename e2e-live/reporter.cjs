// Short Arabic-friendly report: one line per check.
class LiveReporter {
  constructor() {
    this.passed = 0;
    this.failed = 0;
  }
  onTestEnd(test, result) {
    const secs = (result.duration / 1000).toFixed(1);
    if (result.status === "passed") {
      this.passed++;
      console.log(`✅ ${test.title} (${secs}s)`);
    } else if (result.status === "skipped") {
      console.log(`⏭️  ${test.title}`);
    } else {
      this.failed++;
      const errors = (result.errors && result.errors.length ? result.errors : [result.error]).filter(Boolean);
      const clean = (e) =>
        (e.message || String(e)).replace(new RegExp(String.fromCharCode(27) + "\\[[0-9;]*m", "g"), "");
      const lines = errors
        .flatMap((e) => clean(e).split("\n"))
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith("at "));
      const first = [...new Set(lines)].slice(0, 4).join(" | ").slice(0, 400);
      console.log(`❌ ${test.title} — ${first}`);
    }
    for (const a of result.annotations || []) console.log(`   ℹ️ ${a.description}`);
    for (const s of result.stdout || []) process.stdout.write(`   ${s}`);
  }
  onEnd() {
    console.log(`\nRESULT: ${this.passed} passed, ${this.failed} failed`);
  }
}
module.exports = LiveReporter;
