'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { useDropzone } from 'react-dropzone';
import dynamic from 'next/dynamic';

// Plotly is heavy — load client-side only
const Plot = dynamic(() => import('react-plotly.js'), { ssr: false });

// ─── Constants ───────────────────────────────────────────────────────────────

const MODES = ['Variable length (EOS-based)', 'Fixed length'];

// ─── Sub-components ──────────────────────────────────────────────────────────

function Slider({ label, value, min, max, step = 1, onChange }) {
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between items-center">
        <span className="text-xs text-muted tracking-widest uppercase">{label}</span>
        <span className="text-accent font-medium text-sm tabular-nums">{value}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="w-full h-px bg-border accent-accent cursor-pointer"
        style={{ accentColor: '#c4f135' }}
      />
      <div className="flex justify-between text-xs text-dim">
        <span>{min}</span>
        <span>{max}</span>
      </div>
    </div>
  );
}

function LoadingState() {
  const steps = [
    'Uploading image to inference space…',
    'Running transformer forward pass…',
    'Generating fixation sequence…',
    'Building scanpath visualization…',
  ];
  const [step, setStep] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setStep(s => Math.min(s + 1, steps.length - 1)), 1200);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="flex flex-col items-center justify-center gap-6 py-16 px-8">
      {/* Eye animation */}
      <div className="relative w-20 h-10">
        <div className="absolute inset-0 border border-accent/40 rounded-full" />
        <div
          className="absolute top-1/2 -translate-y-1/2 w-4 h-4 bg-accent rounded-full fix-pulse"
          style={{ left: `${30 + (step / 3) * 40}%`, transition: 'left 1.1s ease' }}
        />
      </div>

      <div className="text-center space-y-3 max-w-xs">
        {steps.map((s, i) => (
          <p
            key={s}
            className={`text-xs transition-all duration-500 ${
              i === step ? 'text-accent' : i < step ? 'text-dim line-through' : 'text-dim/30'
            }`}
          >
            {i < step ? '✓' : i === step ? '›' : '·'} {s}
          </p>
        ))}
      </div>

      {/* Progress bar */}
      <div className="w-full max-w-xs h-px bg-border overflow-hidden">
        <div className="h-full bg-accent load-bar" />
      </div>
    </div>
  );
}

function StatsPanel({ markdown }) {
  if (!markdown) return null;

  // Parse markdown table rows into key-value display
  const lines = markdown.split('\n').filter(l => l.trim() && !l.startsWith('|---') && !l.startsWith('#'));
  const rows = lines
    .filter(l => l.includes('|'))
    .map(l => l.split('|').map(c => c.trim()).filter(Boolean))
    .filter(r => r.length >= 2 && !r[0].toLowerCase().includes('metric'));

  return (
    <div className="space-y-2">
      <p className="text-xs text-dim tracking-widest uppercase mb-3">Fixation Stats</p>
      {rows.length > 0 ? (
        <div className="grid grid-cols-2 gap-2">
          {rows.map(([key, val], i) => (
            <div key={i} className="bg-bg border border-border p-3 rounded-sm">
              <p className="text-dim text-xs">{key}</p>
              <p className="text-accent font-medium text-sm mt-0.5">{val}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-muted text-xs whitespace-pre-wrap">{markdown}</p>
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function HomePage() {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [minFix, setMinFix] = useState(10);
  const [maxFix, setMaxFix] = useState(25);
  const [mode, setMode] = useState(MODES[0]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null); // { plot, stats }
  const [error, setError] = useState(null);
  const resultsRef = useRef(null);

  const onDrop = useCallback((accepted) => {
    const f = accepted[0];
    if (!f) return;
    setFile(f);
    setResult(null);
    setError(null);
    const url = URL.createObjectURL(f);
    setPreview(url);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.bmp'] },
    maxFiles: 1,
    maxSize: 10 * 1024 * 1024,
  });

  async function handleSubmit() {
    if (!file) return;
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const fd = new FormData();
      fd.append('image', file);
      fd.append('min_fix', String(minFix));
      fd.append('max_fix', String(maxFix));
      fd.append('mode', mode);

      const res = await fetch('/api/predict', { method: 'POST', body: fd });
      const json = await res.json();

      if (!res.ok || json.error) {
        throw new Error(json.error ?? 'Prediction failed. The inference space may be warming up — try again.');
      }

      setResult(json);
      setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  // Parse Plotly JSON from the API response
  const plotlyData = (() => {
    if (!result?.plot) return null;
    try {
      const raw = typeof result.plot === 'string' ? result.plot : JSON.stringify(result.plot);
      const parsed = typeof result.plot === 'object' ? result.plot : JSON.parse(raw);
      // Gradio wraps it: { type: 'plotly', plot: '{"data":...}' }
      if (parsed?.plot) return typeof parsed.plot === 'string' ? JSON.parse(parsed.plot) : parsed.plot;
      return parsed;
    } catch {
      return null;
    }
  })();

  return (
    <div className="min-h-screen bg-bg grid-bg">
      {/* ── Header ── */}
      <header className="border-b border-border sticky top-0 z-50 bg-bg/90 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {/* Eye icon */}
            <svg width="28" height="14" viewBox="0 0 28 14" fill="none">
              <ellipse cx="14" cy="7" rx="13" ry="6" stroke="#c4f135" strokeWidth="1.5" />
              <circle cx="14" cy="7" r="3.5" fill="#c4f135" />
              <circle cx="15.2" cy="5.8" r="1" fill="#07070f" />
            </svg>
            <span className="font-display font-700 text-lg tracking-tight text-white" style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800 }}>
              Eye<span className="text-accent">Former</span>
            </span>
          </div>
          <div className="flex items-center gap-4 text-xs text-dim">
            <span className="hidden sm:block">Scanpath Prediction · DSON Model</span>
            <a
              href="https://github.com/salesforce/EyeFormer"
              target="_blank"
              rel="noopener noreferrer"
              className="border border-border px-3 py-1.5 hover:border-accent/40 hover:text-accent transition-colors"
            >
              GitHub ↗
            </a>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-12 space-y-16">

        {/* ── Hero ── */}
        <section className="space-y-4 fade-up">
          <div className="inline-flex items-center gap-2 border border-accent/30 bg-accent/5 px-3 py-1.5 text-xs text-accent">
            <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
            Powered by DSON · Transformer-based Gaze Modelling
          </div>
          <h1 className="text-4xl sm:text-5xl font-display font-extrabold leading-none tracking-tight" style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800 }}>
            Where will<br />humans look?
          </h1>
          <p className="text-muted text-sm max-w-lg leading-relaxed">
            Upload any image to predict a human visual scanpath — the sequence of fixations
            a viewer's eyes would trace. Powered by a vision transformer trained on eye-tracking data.
          </p>
        </section>

        {/* ── Tool ── */}
        <section className="grid lg:grid-cols-[1fr_320px] gap-6 items-start">

          {/* Left — upload + preview */}
          <div className="space-y-4">
            {/* Dropzone */}
            <div
              {...getRootProps()}
              className={`border border-dashed border-border p-8 text-center cursor-pointer transition-all
                ${isDragActive ? 'dropzone-active' : 'hover:border-muted/50'}`}
            >
              <input {...getInputProps()} />
              {preview ? (
                <div className="space-y-3">
                  <img
                    src={preview}
                    alt="Uploaded"
                    className="max-h-64 mx-auto object-contain"
                  />
                  <p className="text-xs text-dim">{file.name} · {(file.size / 1024).toFixed(0)} KB</p>
                  <p className="text-xs text-muted">Drop another image to replace</p>
                </div>
              ) : (
                <div className="py-8 space-y-4">
                  <div className="flex justify-center">
                    <svg className="text-dim" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1">
                      <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/>
                      <polyline points="17 8 12 3 7 8"/>
                      <line x1="12" y1="3" x2="12" y2="15"/>
                    </svg>
                  </div>
                  <div>
                    <p className="text-white text-sm">Drop an image here</p>
                    <p className="text-dim text-xs mt-1">or click to browse · PNG, JPG, WEBP up to 10 MB</p>
                  </div>
                </div>
              )}
            </div>

            {/* Result */}
            {loading && (
              <div className="border border-border bg-surface fade-up">
                <LoadingState />
              </div>
            )}

            {error && (
              <div className="border border-red-900/50 bg-red-950/20 p-4 fade-up">
                <p className="text-red-400 text-xs font-medium">Error</p>
                <p className="text-red-300/80 text-xs mt-1">{error}</p>
              </div>
            )}

            {result && (
              <div ref={resultsRef} className="space-y-4 fade-up">
                <div className="border border-border bg-surface p-4 space-y-2">
                  <p className="text-xs text-dim tracking-widest uppercase">Predicted Scanpath</p>
                  {plotlyData ? (
                    <Plot
                      data={plotlyData.data ?? []}
                      layout={{
                        ...(plotlyData.layout ?? {}),
                        paper_bgcolor: 'transparent',
                        plot_bgcolor: 'transparent',
                        font: { color: '#9494b8', family: 'JetBrains Mono' },
                        margin: { t: 20, b: 20, l: 20, r: 20 },
                        autosize: true,
                      }}
                      config={{ displayModeBar: true, responsive: true, displaylogo: false }}
                      style={{ width: '100%', minHeight: '400px' }}
                      useResizeHandler
                    />
                  ) : (
                    <pre className="text-xs text-muted overflow-auto max-h-64">
                      {JSON.stringify(result.plot, null, 2)}
                    </pre>
                  )}
                </div>

                {result.stats && <StatsPanel markdown={result.stats} />}
              </div>
            )}
          </div>

          {/* Right — controls */}
          <div className="border border-border bg-surface p-5 space-y-6 lg:sticky lg:top-[73px]">
            <div>
              <p className="text-xs text-dim tracking-widest uppercase mb-4">Parameters</p>

              <div className="space-y-6">
                <Slider label="Min Fixations" value={minFix} min={1} max={40} onChange={setMinFix} />
                <Slider label="Max Fixations" value={maxFix} min={5} max={60} onChange={v => setMaxFix(Math.max(v, minFix + 1))} />
              </div>
            </div>

            <div>
              <p className="text-xs text-dim tracking-widest uppercase mb-3">Prediction Mode</p>
              <div className="space-y-2">
                {MODES.map(m => (
                  <button
                    key={m}
                    onClick={() => setMode(m)}
                    className={`w-full text-left px-3 py-2.5 text-xs border transition-colors
                      ${mode === m
                        ? 'border-accent/60 bg-accent/5 text-accent'
                        : 'border-border text-muted hover:border-muted/50'
                      }`}
                  >
                    <span className="mr-2">{mode === m ? '●' : '○'}</span>
                    {m}
                  </button>
                ))}
              </div>
              <p className="text-dim text-xs mt-2 leading-relaxed">
                {mode === MODES[0]
                  ? 'Model decides when to stop fixating based on an end-of-sequence token.'
                  : 'Model generates exactly max_fix fixations regardless of scene content.'}
              </p>
            </div>

            <div className="pt-2 border-t border-border">
              <button
                onClick={handleSubmit}
                disabled={!file || loading}
                className={`w-full py-3 text-sm font-medium tracking-wider transition-all
                  ${file && !loading
                    ? 'bg-accent text-bg hover:bg-accent/90 cursor-pointer'
                    : 'bg-border text-dim cursor-not-allowed'
                  }`}
              >
                {loading ? 'PREDICTING…' : 'PREDICT SCANPATH →'}
              </button>
              {!file && (
                <p className="text-dim text-xs mt-2 text-center">Upload an image first</p>
              )}
            </div>

            {/* Model info */}
            <div className="pt-4 border-t border-border space-y-2">
              <p className="text-xs text-dim tracking-widest uppercase">Model Info</p>
              {[
                ['Architecture', 'Vision Transformer'],
                ['Backbone', 'DeiT-Base'],
                ['Space', 'sagarNRao/DSON'],
                ['Task', 'Scanpath Prediction'],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between text-xs">
                  <span className="text-dim">{k}</span>
                  <span className="text-muted">{v}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── How it works ── */}
        <section className="border-t border-border pt-12 space-y-8">
          <h2 className="font-display text-2xl font-bold" style={{ fontFamily: 'Syne, sans-serif' }}>
            How it works
          </h2>
          <div className="grid sm:grid-cols-3 gap-px bg-border">
            {[
              {
                n: '01',
                title: 'Visual Encoding',
                body: 'The image is patched and encoded by a DeiT vision transformer, producing rich spatial feature tokens.',
              },
              {
                n: '02',
                title: 'Sequence Decoding',
                body: 'A transformer decoder autoregressively generates (x, y) fixation coordinates, token by token.',
              },
              {
                n: '03',
                title: 'Scanpath Output',
                body: 'Fixations are overlaid on the original image with connecting saccades, showing the predicted gaze path.',
              },
            ].map(({ n, title, body }) => (
              <div key={n} className="bg-surface p-6 space-y-3">
                <span className="text-accent text-xs font-medium">{n}</span>
                <h3 className="font-display text-base font-bold" style={{ fontFamily: 'Syne, sans-serif' }}>{title}</h3>
                <p className="text-muted text-xs leading-relaxed">{body}</p>
              </div>
            ))}
          </div>
        </section>

      </main>

      {/* ── Footer ── */}
      <footer className="border-t border-border mt-20 py-8">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row justify-between items-center gap-3 text-xs text-dim">
          <span>Built with EyeFormer · DSON · Salesforce Research</span>
          <div className="flex gap-4">
            <a href="https://github.com/salesforce/EyeFormer" target="_blank" rel="noopener noreferrer" className="hover:text-accent transition-colors">
              GitHub
            </a>
            <a href="https://huggingface.co/spaces/sagarNRao/DSON" target="_blank" rel="noopener noreferrer" className="hover:text-accent transition-colors">
              HF Space ↗
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
