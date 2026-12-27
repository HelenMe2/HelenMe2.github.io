// Interactive HelenShe CLI demo — 2 switchable scenes matching agent.py's exact format

(function () {
  const outputEl = document.getElementById("terminal-output");
  const nextBtn = document.getElementById("demo-next");
  const replayBtn = document.getElementById("demo-replay");
  const promptBar = document.getElementById("terminal-prompt-bar");
  const promptQuestion = document.getElementById("prompt-question");
  const allowBtn = document.getElementById("btn-allow");
  const denyBtn = document.getElementById("btn-deny");
  const statusEl = document.getElementById("demo-status");
  const sceneTabs = document.querySelectorAll(".scene-tab[data-scene]");

  if (!outputEl || !nextBtn || !replayBtn || !promptBar) return;

  const SCENES = {
    fireworks: [
      {
        lines: [
          {
            cls: "term-banner",
            text:
              "🤖 HelenShe started! Model: qwen/qwen3.5-9b\n" +
              "Working directory: /Users/helenme/nye-2026\n" +
              "No hard step limit — stops only on repeated loops, repeated errors, or Ctrl+C.\n" +
              "Type your request ('exit' to quit):",
          },
          {
            cls: "term-user",
            text: "You > My friend and I are going to Victoria Harbour for the 12.31 fireworks. Pick the best viewing spots from our notes and save a list.",
          },
        ],
        status: "12.31 Fireworks — click 'Next step' to follow HelenShe.",
      },
      {
        lines: [
          { cls: "term-step", text: "--- Step 1 ---" },
          {
            cls: "term-think",
            text: "💭 [Thinking]\nCheck what files are in nye-2026 first before recommending spots.",
          },
          { cls: "term-tool", text: "🔧 [Tool Call] list_files({})" },
          {
            cls: "term-result",
            text: "📥 [Tool Result]\nhk_spots.json\nnye_plan.md",
          },
        ],
        status: "Step 1 — Listed workspace files.",
      },
      {
        lines: [
          { cls: "term-step", text: "--- Step 2 ---" },
          {
            cls: "term-think",
            text: "💭 [Thinking]\nLet's read hk_spots.json to compare views, crowd levels, and MTR exits.",
          },
          { cls: "term-tool", text: "🔧 [Tool Call] read_file({'path': 'hk_spots.json'})" },
          {
            cls: "term-result",
            text:
              "📥 [Tool Result]\n" +
              "1. West Kowloon Art Park — wide lawn, chill vibe\n" +
              "2. Tsim Sha Tsui Promenade — front-row harbour, very crowded\n" +
              "3. Wan Chai HarbourChill — island side, easier MTR exit\n" +
              "4. Lugard Road (The Peak) — panoramic skyline above the crowd",
          },
        ],
        status: "Step 2 — Read hk_spots.json.",
      },
      {
        lines: [
          { cls: "term-step", text: "--- Step 3 ---" },
          {
            cls: "term-think",
            text: "💭 [Thinking]\nI'll rank the four Victoria Harbour spots with arrival tips and save them to fireworks_1231.md.",
          },
          {
            cls: "term-tool",
            text: "🔧 [Tool Call] write_file({'path': 'fireworks_1231.md', 'content': '# 12.31 Victoria Harbour Fireworks\\n1. West Kowloon Art Park...'})",
          },
          { cls: "term-warn", text: "⚠️  About to write file: fireworks_1231.md" },
        ],
        confirm: {
          question: "Allow? (y/n):",
          onAllow: [
            {
              lines: [
                { cls: "term-user", text: "Allow? (y/n): y" },
                { cls: "term-result", text: "📥 [Tool Result]\nWrote fireworks_1231.md" },
                { cls: "term-step", text: "--- Step 4 ---" },
                {
                  cls: "term-ai",
                  text:
                    "HelenShe > Saved your 12.31 shortlist to fireworks_1231.md:\n" +
                    "  1. West Kowloon Art Park — best lawn & skyline, bring a jacket\n" +
                    "  2. Tsim Sha Tsui Promenade — closest front row (arrive by 8pm)\n" +
                    "  3. Wan Chai HarbourChill — great angle, easier exit after midnight\n" +
                    "  4. Lugard Road — panoramic view above the crowds\n" +
                    "Have the best New Year's Eve!",
                },
              ],
              status: "Done — Approved write. Try 'Hung Hom → Chengdu' or click 'Replay' to test Deny (n).",
            },
          ],
          onDeny: [
            {
              lines: [
                { cls: "term-denied", text: "Allow? (y/n): n" },
                { cls: "term-result", text: "📥 [Tool Result]\nUser denied write" },
                { cls: "term-step", text: "--- Step 4 ---" },
                {
                  cls: "term-ai",
                  text:
                    "HelenShe > Left the folder untouched — here is the list right here instead:\n" +
                    "  1. West Kowloon Art Park  2. TST Promenade  3. Wan Chai HarbourChill  4. Lugard Road",
                },
              ],
              status: "Done — Write blocked cleanly by your y/n gate.",
            },
          ],
        },
        status: "Step 3 — Paused at y/n confirmation gate. Choose Allow (y) or Deny (n).",
      },
    ],

    chengdu: [
      {
        lines: [
          {
            cls: "term-banner",
            text:
              "🤖 HelenShe started! Model: qwen/qwen3.5-9b\n" +
              "Working directory: /Users/helenme/home-trip\n" +
              "No hard step limit — stops only on repeated loops, repeated errors, or Ctrl+C.\n" +
              "Type your request ('exit' to quit):",
          },
          {
            cls: "term-user",
            text: "You > Compare ways from Hong Kong Hung Hom to Chengdu — train or plane, from Hong Kong or Shenzhen — and save the best plan.",
          },
        ],
        status: "Hung Hom → Chengdu — click 'Next step' to follow HelenShe.",
      },
      {
        lines: [
          { cls: "term-step", text: "--- Step 1 ---" },
          {
            cls: "term-think",
            text: "💭 [Thinking]\nCheck what route notes and fare comparisons are in home-trip first.",
          },
          { cls: "term-tool", text: "🔧 [Tool Call] list_files({})" },
          {
            cls: "term-result",
            text: "📥 [Tool Result]\nroutes_hk_cd.json\nluggage_notes.txt",
          },
        ],
        status: "Step 1 — Listed workspace files.",
      },
      {
        lines: [
          { cls: "term-step", text: "--- Step 2 ---" },
          {
            cls: "term-think",
            text: "💭 [Thinking]\nRead routes_hk_cd.json to compare total travel time from Hung Hom, border transfers, and ticket prices.",
          },
          { cls: "term-tool", text: "🔧 [Tool Call] read_file({'path': 'routes_hk_cd.json'})" },
          {
            cls: "term-result",
            text:
              "📥 [Tool Result]\n" +
              "1. Flight (HKG → TFU/CTU): ~45m bus/Express from Hung Hom + 3h flight (~¥950–1,400)\n" +
              "2. Flight (SZX → TFU/CTU): ~1h15m East Rail + border to Bao'an + 2h50m flight (~¥550–850)\n" +
              "3. Direct HSR (HK West Kowloon → Chengdu East): ~15m MTR + ~8h20m train (~¥1,020)\n" +
              "4. HSR (Shenzhen North → Chengdu East): ~50m MTR/border + ~7h40m train (~¥800–950)",
          },
        ],
        status: "Step 2 — Read routes_hk_cd.json.",
      },
      {
        lines: [
          { cls: "term-step", text: "--- Step 3 ---" },
          {
            cls: "term-think",
            text: "💭 [Thinking]\nI'll organize the 4 routes by speed, budget, and luggage convenience, then save to hung_hom_to_chengdu.md.",
          },
          {
            cls: "term-tool",
            text: "🔧 [Tool Call] write_file({'path': 'hung_hom_to_chengdu.md', 'content': '# Hung Hom → Chengdu\\n- Fastest: Flight from HKG...'})",
          },
          { cls: "term-warn", text: "⚠️  About to write file: hung_hom_to_chengdu.md" },
        ],
        confirm: {
          question: "Allow? (y/n):",
          onAllow: [
            {
              lines: [
                { cls: "term-user", text: "Allow? (y/n): y" },
                { cls: "term-result", text: "📥 [Tool Result]\nWrote hung_hom_to_chengdu.md" },
                { cls: "term-step", text: "--- Step 4 ---" },
                {
                  cls: "term-ai",
                  text:
                    "HelenShe > Saved your Hung Hom → Chengdu comparison to hung_hom_to_chengdu.md:\n" +
                    "  • Fastest / easiest: Fly from HKG (~3h flight, no border transfer)\n" +
                    "  • Best value: Fly from Shenzhen SZX (often ¥300–500 cheaper, ~1h15m border trip)\n" +
                    "  • Heavy luggage / no airport: Direct HSR from West Kowloon (~15m from Hung Hom, ~8h20m)\n" +
                    "  • Cheaper rail: HSR from Shenzhen North (~¥800–950, extra border stop)\n" +
                    "Safe trip back to Chengdu!",
                },
              ],
              status: "Done — Approved write. Click 'Replay' to test Deny (n) or switch back to 12.31 Fireworks.",
            },
          ],
          onDeny: [
            {
              lines: [
                { cls: "term-denied", text: "Allow? (y/n): n" },
                { cls: "term-result", text: "📥 [Tool Result]\nUser denied write" },
                { cls: "term-step", text: "--- Step 4 ---" },
                {
                  cls: "term-ai",
                  text: "HelenShe > Left the folder untouched — quick summary: fly HKG for speed, fly Shenzhen SZX to save money, or take West Kowloon direct HSR with heavy luggage.",
                },
              ],
              status: "Done — Write blocked cleanly by your y/n gate.",
            },
          ],
        },
        status: "Step 3 — Paused at y/n confirmation gate. Choose Allow (y) or Deny (n).",
      },
    ],
  };

  let currentSceneKey = "fireworks";
  let stepIndex = 0;
  let waitingForConfirm = false;
  let activeConfirm = null;

  function appendLines(lines) {
    lines.forEach(({ cls, text }) => {
      const div = document.createElement("div");
      div.className = `term-line ${cls}`;
      div.textContent = text;
      outputEl.appendChild(div);
    });
    outputEl.scrollTop = outputEl.scrollHeight;
  }

  function runNextStep() {
    const steps = SCENES[currentSceneKey];
    if (waitingForConfirm || stepIndex >= steps.length) return;
    const step = steps[stepIndex];
    stepIndex += 1;
    appendLines(step.lines);
    if (statusEl) statusEl.textContent = step.status;

    if (step.confirm) {
      waitingForConfirm = true;
      activeConfirm = step.confirm;
      promptQuestion.textContent = step.confirm.question;
      promptBar.hidden = false;
      nextBtn.disabled = true;
    } else if (stepIndex >= steps.length) {
      nextBtn.disabled = true;
    }
  }

  function handleDecision(allowed) {
    if (!waitingForConfirm || !activeConfirm) return;
    const branch = allowed ? activeConfirm.onAllow : activeConfirm.onDeny;
    waitingForConfirm = false;
    activeConfirm = null;
    promptBar.hidden = true;
    branch.forEach((part) => {
      appendLines(part.lines);
      if (statusEl) statusEl.textContent = part.status;
    });
    nextBtn.disabled = true;
  }

  function loadScene(sceneKey) {
    if (!SCENES[sceneKey]) return;
    currentSceneKey = sceneKey;
    sceneTabs.forEach((tab) => {
      const active = tab.getAttribute("data-scene") === sceneKey;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });

    outputEl.innerHTML = "";
    stepIndex = 0;
    waitingForConfirm = false;
    activeConfirm = null;
    promptBar.hidden = true;
    nextBtn.disabled = false;
    runNextStep();
    runNextStep();
  }

  sceneTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      loadScene(tab.getAttribute("data-scene"));
    });
  });

  nextBtn.addEventListener("click", runNextStep);
  replayBtn.addEventListener("click", () => loadScene(currentSceneKey));
  allowBtn.addEventListener("click", () => handleDecision(true));
  denyBtn.addEventListener("click", () => handleDecision(false));

  loadScene("fireworks");
})();
