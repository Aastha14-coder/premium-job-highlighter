"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import dynamic from "next/dynamic";

// react-color only on client
const ChromePicker = dynamic(
  () => import("react-color").then((m) => m.ChromePicker),
  { ssr: false }
);

/* ------------------------ Utilities ------------------------ */
const escapeForRegExp = (s: string) =>
  s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");

function tokenizeKeywords(input: string): string[] {
  return input
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
}

function buildRegex(words: string[]): RegExp | null {
  const escaped = words.map(escapeForRegExp).filter(Boolean);
  if (!escaped.length) return null;
  return new RegExp(`\\b(${escaped.join("|")})\\b`, "gi");
}

function countWords(text: string) {
  const arr = text.trim().match(/\S+/g);
  return arr ? arr.length : 0;
}

/* --------------------- Theme Presets ----------------------- */
type ThemeKey = "gold" | "neon" | "emerald" | "royal" | "custom";

const THEME_STYLES: Record<Exclude<ThemeKey, "custom">, string> = {
  gold:
    "background-image:linear-gradient(135deg,#FFE082,#FFC107,#FFD54F); color:#1a1a1a; box-shadow:0 0 0 1px rgba(255,193,7,.3), 0 8px 22px rgba(255,193,7,.25);",
  neon:
    "background-image:linear-gradient(135deg,#7AD7F0,#42A5F5,#1E88E5); color:#081018; box-shadow:0 0 0 1px rgba(66,165,245,.35), 0 8px 22px rgba(33,150,243,.3);",
  emerald:
    "background-image:linear-gradient(135deg,#A7F3D0,#34D399,#10B981); color:#062016; box-shadow:0 0 0 1px rgba(16,185,129,.35), 0 8px 22px rgba(16,185,129,.3);",
  royal:
    "background-image:linear-gradient(135deg,#C084FC,#8B5CF6,#6366F1); color:#10051e; box-shadow:0 0 0 1px rgba(124,58,237,.35), 0 8px 22px rgba(99,102,241,.3);",
};

function highlightHTML(
  text: string,
  words: string[],
  theme: ThemeKey,
  customColor: string,
  animate = true
) {
  const rx = buildRegex(words);
  if (!rx || !text) return text;

  return text.replace(rx, (m) => {
    const base =
      theme === "custom"
        ? `background:${customColor}; color:#111; box-shadow:0 0 0 1px rgba(0,0,0,.06), 0 8px 18px rgba(0,0,0,.12);`
        : THEME_STYLES[theme as Exclude<ThemeKey, "custom">];

    return `<span class="hl ${animate ? "hl-animate" : ""}" style="border-radius:10px; padding:0 6px; ${base}">${m}</span>`;
  });
}

/* -------------- Simple Match Score (0–100) ----------------- */
function matchScore(text: string, words: string[]) {
  if (!text || !words.length) return 0;
  const rx = buildRegex(words);
  if (!rx) return 0;
  const hits = text.match(rx)?.length ?? 0;

  // Weighted score: hits vs words, capped by coverage in the JD
  const coverage = Math.min(1, hits / Math.max(8, words.length));
  const density = Math.min(1, hits / Math.max(20, countWords(text)));
  return Math.round((0.65 * coverage + 0.35 * density) * 100);
}

/* -------------------- Dummy Weather & Quotes ------------------ */
const DUMMY_WEATHER = {
  city: "Bhubaneswar",
  country: "IN",
  temp: 31,
  feels_like: 33,
  description: "Partly cloudy",
  humidity: 68,
  wind: 3.5,
};

const QUOTES = [
  "Clarity comes from engagement, not thought. — Marie Forleo",
  "Do things that don't scale. — Paul Graham",
  "Simplicity is the ultimate sophistication. — Leonardo da Vinci",
  "The only way to do great work is to love what you do. — Steve Jobs",
  "Progress, not perfection.",
];

/* -------------------------- UI ----------------------------- */
export default function Page() {
  /* State */
  const [dark, setDark] = useState(true);
  const [text, setText] = useState(
    `We are seeking a developer with strong skills in React, TypeScript, REST API design, and AWS.
Experience with Next.js, Tailwind, PostgreSQL and CI/CD is a plus. Great communication and problem solving are essential.`
  );
  const [keywordsInput, setKeywordsInput] = useState(
    "React, TypeScript, REST API, AWS, Next.js, Tailwind, PostgreSQL, CI/CD"
  );
  const [theme, setTheme] = useState<ThemeKey>("gold");
  const [customColor, setCustomColor] = useState("#ffe082");
  const [animate, setAnimate] = useState(true);
  const [showPicker, setShowPicker] = useState(false);

  const [weather, setWeather] = useState(DUMMY_WEATHER);
  const [quote, setQuote] = useState(QUOTES[0]);

  const previewRef = useRef<HTMLDivElement>(null);

  const keywords = useMemo(() => tokenizeKeywords(keywordsInput), [keywordsInput]);
  const highlighted = useMemo(
    () => highlightHTML(text, keywords, theme, customColor, animate),
    [text, keywords, theme, customColor, animate]
  );
  const wordsCount = useMemo(() => countWords(text), [text]);
  const score = useMemo(() => matchScore(text, keywords), [text, keywords]);

  // Keyword frequencies (for a tiny insights bar)
  const topHits = useMemo(() => {
    const rx = buildRegex(keywords);
    if (!rx || !text) return [];
    const map = new Map<string, number>();
    for (const w of text.match(rx) || []) {
      const key = w.toLowerCase();
      map.set(key, (map.get(key) || 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [text, keywords]);

  /* Actions */
  function retriggerAnimation() {
    setAnimate((a) => !a);
    // flip back next microtask to re-run CSS animation
    setTimeout(() => setAnimate((a) => !a), 0);
  }

  async function exportPDF() {
    if (!previewRef.current) return;
    try {
      // lazy-load html2pdf on demand (no bundle unless used)
      const html2pdfModule: any = await import("html2pdf.js");
      const h2p = html2pdfModule.default || html2pdfModule;
      const opt = {
        margin: 10,
        filename: "highlighted-jd.pdf",
        image: { type: "jpeg", quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
        pagebreak: { mode: ["avoid-all"] },
      };
      h2p().set(opt).from(previewRef.current).save();
    } catch (err) {
      console.error("Export PDF failed:", err);
      alert("Export failed. Please open the console for details.");
    }
  }

  function copyText() {
    const textToCopy = previewRef.current?.innerText || "";
    navigator.clipboard
      .writeText(textToCopy)
      .then(() => {
        /* optional visual feedback */
      })
      .catch((err) => {
        console.error("Copy text failed:", err);
        alert("Copy failed. Insecure context? Use https or localhost.");
      });
  }
  function copyHTML() {
    const htmlToCopy = highlighted || "";
    navigator.clipboard
      .writeText(htmlToCopy)
      .then(() => {
        /* optional visual feedback */
      })
      .catch((err) => {
        console.error("Copy HTML failed:", err);
        alert("Copy failed. Insecure context? Use https or localhost.");
      });
  }

  // Daily quote rotation and weather dummy setup
  useEffect(() => {
    setQuote(QUOTES[Math.floor(Math.random() * QUOTES.length)]);
    // If you want live weather, you can enable this and provide an API key:
    // fetchWeather('Bhubaneswar'); // uncomment and implement API key
  }, []);

  // Example: Optional function to fetch real weather (commented)
  // async function fetchWeather(q: string) {
  //   const apiKey = process.env.NEXT_PUBLIC_OPENWEATHER_API_KEY; // set in .env.local
  //   if (!apiKey) return;
  //   try {
  //     const res = await fetch(`https://api.openweathermap.org/data/2.5/weather?q=${q}&units=metric&appid=${apiKey}`);
  //     const data = await res.json();
  //     if (data?.main) {
  //       setWeather({
  //         city: data.name,
  //         country: data.sys.country,
  //         temp: Math.round(data.main.temp),
  //         feels_like: Math.round(data.main.feels_like),
  //         description: data.weather[0].description,
  //         humidity: data.main.humidity,
  //         wind: data.wind.speed,
  //       });
  //     }
  //   } catch (e) {
  //     console.error("weather fetch failed", e);
  //   }
  // }

  function copyExampleKeywords() {
    setKeywordsInput("HTML, CSS, JavaScript, React, Next.js, Node.js, TypeScript");
  }

  /* ----------------------- Render -------------------------- */
  return (
    <main
      className={`${
        dark
          ? "bg-gradient-to-br from-zinc-950 via-[#0b0510] to-black"
          : "bg-gradient-to-br from-white via-[#f7f7fb] to-white"
      } min-h-screen p-6 md:p-10 transition-colors`}
    >
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <motion.h1
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className={`text-3xl md:text-4xl font-extrabold tracking-tight ${
              dark
                ? "text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-pink-300 to-indigo-300"
                : "text-transparent bg-clip-text bg-gradient-to-r from-amber-700 via-fuchsia-700 to-indigo-700"
            }`}
          >
            Job Highlighter — Studio
          </motion.h1>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setDark((d) => !d)}
              className="rounded-2xl border px-3 py-2 text-sm shadow-sm hover:opacity-90"
              title="Toggle dark / light"
            >
              {dark ? "🌙 Dark" : "☀️ Light"}
            </button>
          </div>
        </div>

        {/* Shell card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className={`rounded-[28px] border ${
            dark ? "border-white/15 bg-white/8" : "border-zinc-200 bg-white"
          } backdrop-blur-xl shadow-[0_30px_120px_-20px_rgba(0,0,0,.45)]`}
        >
          {/* Top control bar */}
          <div className="flex flex-wrap items-center gap-3 p-4 md:p-5 border-b border-white/10">
            <div className="flex items-center gap-2 text-sm">
              <span className={`${dark ? "text-zinc-200" : "text-zinc-700"} mr-1`}>Palette:</span>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value as ThemeKey)}
                className="rounded-xl border px-3 py-2 text-sm shadow-sm bg-white/90"
              >
                <option value="gold">Gold</option>
                <option value="neon">Neon</option>
                <option value="emerald">Emerald</option>
                <option value="royal">Royal</option>
                <option value="custom">Custom</option>
              </select>

              {theme === "custom" && (
                <button
                  onClick={() => setShowPicker((s) => !s)}
                  className="rounded-xl border px-3 py-2 shadow-sm bg-white/90"
                >
                  🎨 Pick color
                </button>
              )}
            </div>

            <div className="ml-auto flex flex-wrap items-center gap-2">
              <button
                onClick={retriggerAnimation}
                className="rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 px-4 py-2 text-white font-semibold shadow-lg hover:scale-105 transition transform hover:shadow-emerald-500/40"
                title="Re-Highlight (Ctrl/Cmd + Enter)"
              >
                Highlight ✨
              </button>
              <button
                onClick={copyText}
                className="rounded-2xl bg-gradient-to-r from-indigo-400 to-blue-600 px-4 py-2 text-white font-semibold shadow-lg hover:scale-105 transition transform hover:shadow-indigo-500/40"
              >
                Copy Text
              </button>
              <button
                onClick={copyHTML}
                className="rounded-2xl bg-gradient-to-r from-fuchsia-400 to-pink-600 px-4 py-2 text-white font-semibold shadow-lg hover:scale-105 transition transform hover:shadow-pink-500/40"
              >
                Copy HTML
              </button>
              <button
                onClick={exportPDF}
                className="rounded-2xl bg-gradient-to-r from-amber-300 to-orange-500 px-4 py-2 text-black font-semibold shadow-lg hover:scale-105 transition transform hover:shadow-amber-400/40"
              >
                Export PDF
              </button>
              <button
                onClick={() => {
                  setText("");
                  setKeywordsInput("");
                }}
                className="rounded-2xl border px-4 py-2 font-semibold shadow-sm hover:bg-white/20 transition"
              >
                Clear
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="grid md:grid-cols-2 gap-6 p-5 md:p-8">
            {/* JD input */}
            <div>
              <label className={`${dark ? "text-zinc-200" : "text-zinc-800"} text-sm font-semibold`}>
                Job Description
              </label>
              <textarea
                rows={12}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Paste the job description here…"
                className={`mt-2 w-full rounded-2xl border p-4 shadow-inner ${
                  dark ? "bg-white/8 border-white/15 placeholder-zinc-400 text-zinc-100" : "bg-white border-zinc-200 placeholder-zinc-400 text-zinc-900"
                } focus:outline-none focus:ring-4 focus:ring-fuchsia-400/25`}
              />

              <div className={`${dark ? "text-zinc-400" : "text-zinc-600"} mt-2 text-xs`}>
                Words: <span className="font-semibold">{wordsCount}</span> • Match score:
                <span className={`ml-1 font-semibold ${score >= 75 ? "text-emerald-500" : score >= 45 ? "text-amber-500" : "text-rose-500"}`}>
                  {score}%
                </span>
              </div>

              {/* Insights */}
              {topHits.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {topHits.map(([k, n]) => (
                    <span key={k} className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs text-white/90">
                      {k} × {n}
                    </span>
                  ))}
                </div>
              )}

              {/* Weather + Quote compact */}
              <div className="mt-4 flex gap-3 items-start">
                <div className="rounded-xl border p-3 bg-white/5 text-xs">
                  <div className="font-semibold">{weather.city}, {weather.country}</div>
                  <div className="text-2xl font-bold">{weather.temp}°C</div>
                  <div className="capitalize">{weather.description}</div>
                </div>

                <div className="flex-1 rounded-xl border p-3 bg-white/5 text-xs">
                  <div className="font-semibold">Daily Quote</div>
                  <div className="mt-2 text-sm italic">“{quote}”</div>
                </div>
              </div>
            </div>

            {/* Keywords + Preview */}
            <div className="space-y-4">
              <div>
                <label className={`${dark ? "text-zinc-200" : "text-zinc-800"} text-sm font-semibold`}>Keywords (comma-separated)</label>
                <div className="mt-2 flex gap-2">
                  <input
                    value={keywordsInput}
                    onChange={(e) => setKeywordsInput(e.target.value)}
                    placeholder="e.g., React, TypeScript, REST API, AWS"
                    className={`flex-1 rounded-2xl border p-3 shadow-inner ${
                      dark ? "bg-white/8 border-white/15 placeholder-zinc-400 text-zinc-100" : "bg-white border-zinc-200 placeholder-zinc-400 text-zinc-900"
                    } focus:outline-none focus:ring-4 focus:ring-cyan-400/25`}
                  />
                  <button
                    onClick={copyExampleKeywords}
                    className="rounded-2xl border px-3 py-2 text-sm shadow-sm hover:bg-white/10"
                    title="Insert example keywords"
                  >
                    Example
                  </button>
                </div>
              </div>

              {theme === "custom" && showPicker && (
                <div className="rounded-2xl border border-white/15 bg-white p-3 shadow-lg">
                  <ChromePicker color={customColor} onChange={(c: any) => setCustomColor(c.hex)} />
                </div>
              )}

              <div>
                <div className={`${dark ? "text-zinc-200" : "text-zinc-800"} text-sm font-semibold mb-2`}>Preview</div>
                <div
                  ref={previewRef}
                  className={`min-h-[160px] whitespace-pre-wrap leading-7 rounded-2xl border p-4 shadow-inner ${dark ? "bg-white/5 border-white/12 text-zinc-100" : "bg-zinc-50 border-zinc-200 text-zinc-900"}`}
                  dangerouslySetInnerHTML={{ __html: highlighted }}
                />
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Global animations for highlights */}
      <style jsx global>{`
        .hl-animate { animation: glow 1200ms ease-in-out; }
        @keyframes glow {
          0% { filter: brightness(1); transform: translateZ(0); }
          50% { filter: brightness(1.15); transform: translateY(-1px); }
          100% { filter: brightness(1); transform: translateZ(0); }
        }

        /* Button glow on hover */
        button:hover { transform: translateY(-2px); }
        .rounded-2xl { transition: transform 160ms ease, box-shadow 160ms ease; }

        /* small responsive polish */
        @media (max-width: 720px) {
          .mx-auto.max-w-6xl { padding: 0 12px; }
        }
      `}</style>
    </main>
  );
}
