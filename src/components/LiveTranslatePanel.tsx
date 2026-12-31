import { useEffect, useRef, useState } from "react";
import { Languages, Mic, MicOff, Volume2 } from "lucide-react";
import { getActiveAuthToken } from "../lib/api";

const LANGUAGES = [
  { code: "ta", label: "Tamil" },
  { code: "hi", label: "Hindi" },
  { code: "en", label: "English" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "es", label: "Spanish" },
  { code: "ja", label: "Japanese" },
  { code: "ko", label: "Korean" },
  { code: "te", label: "Telugu" },
  { code: "ml", label: "Malayalam" },
  { code: "kn", label: "Kannada" },
  { code: "ar", label: "Arabic" },
];

const VOICES = [
  { id: "", label: "Mirror speaker's voice" },
  { id: "Kore", label: "Kore (Warm)" },
  { id: "Zephyr", label: "Zephyr (Bright)" },
  { id: "Puck", label: "Puck (Crisp)" },
  { id: "Charon", label: "Charon (Calm)" },
  { id: "Fenrir", label: "Fenrir (Deep)" },
];

function floatToInt16Base64(float32: Float32Array): string {
  const buf = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buf);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64PcmToFloat32(base64: string): Float32Array {
  const bin = atob(base64);
  const len = Math.floor(bin.length / 2);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const lo = bin.charCodeAt(i * 2);
    const hi = bin.charCodeAt(i * 2 + 1);
    let val = (hi << 8) | lo;
    if (val >= 0x8000) val -= 0x10000;
    out[i] = val / 0x8000;
  }
  return out;
}

export function LiveTranslatePanel() {
  const [targetLang, setTargetLang] = useState("ta");
  const [voiceName, setVoiceName] = useState("");
  const [active, setActive] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState("");
  const [inputLines, setInputLines] = useState<string[]>([]);
  const [outputLines, setOutputLines] = useState<string[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeRef = useRef<boolean>(false);

  const stopSession = () => {
    activeRef.current = false;
    setActive(false);
    setConnecting(false);

    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    nextStartTimeRef.current = 0;
  };

  useEffect(() => {
    return () => stopSession();
  }, []);

  const playChunk = (base64: string) => {
    const ctx = outputCtxRef.current;
    if (!ctx) return;
    const samples = base64PcmToFloat32(base64);
    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
    src.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;
  };

  const startSession = async () => {
    setError("");
    setConnecting(true);
    try {
      const token = await getActiveAuthToken();
      if (!token) {
        throw new Error("Please sign in first to start live translation.");
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${protocol}//${window.location.host}/api/live-translate`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: "start",
            token,
            targetLanguageCode: targetLang,
            voiceName: voiceName || undefined,
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string;
            audio?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            message?: string;
          };

          if (msg.type === "ready") {
            activeRef.current = true;
            setActive(true);
            setConnecting(false);

            const source = inputCtx.createMediaStreamSource(stream);
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            processorRef.current = processor;

            processor.onaudioprocess = (e) => {
              if (!activeRef.current || ws.readyState !== WebSocket.OPEN) return;
              const base64 = floatToInt16Base64(e.inputBuffer.getChannelData(0));
              ws.send(JSON.stringify({ audio: base64 }));
            };

            source.connect(processor);
            processor.connect(inputCtx.destination);
            return;
          }

          if (msg.type === "error") {
            setError(msg.message || "Live translation encountered an error.");
            stopSession();
            return;
          }

          if (msg.audio) {
            playChunk(msg.audio);
          }
          if (msg.inputTranscript) {
            setInputLines((prev) => [...prev.slice(-11), msg.inputTranscript!]);
          }
          if (msg.outputTranscript) {
            setOutputLines((prev) => [...prev.slice(-11), msg.outputTranscript!]);
          }
        } catch {
          // ignore malformed frame
        }
      };

      ws.onerror = () => {
        setError("WebSocket connection failed. Verify your connection and GEMINI_API_KEY.");
        stopSession();
      };

      ws.onclose = () => {
        if (activeRef.current) stopSession();
      };
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not access microphone.");
      stopSession();
    }
  };

  const targetLabel = LANGUAGES.find((l) => l.code === targetLang)?.label ?? targetLang;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Live Lecture Translator</h1>
          <p className="text-xs app-muted mt-1">
            Real-time speech-to-speech interpretation powered by Gemini Live Translate (16kHz input · 24kHz audio output).
          </p>
        </div>
        {(inputLines.length > 0 || outputLines.length > 0) && (
          <button
            type="button"
            onClick={() => {
              setInputLines([]);
              setOutputLines([]);
            }}
            className="app-btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold"
          >
            Clear transcript
          </button>
        )}
      </div>

      <section className="app-surface gold rounded-xl p-4 sm:p-5 space-y-4">
        <div className="grid sm:grid-cols-12 gap-3 items-end">
          <label className="sm:col-span-4 text-xs font-medium space-y-1">
            <span className="flex items-center gap-1.5 app-muted">
              <Languages className="w-3.5 h-3.5" /> Translate speech into
            </span>
            <select
              className="app-input w-full px-3 py-2.5 text-sm rounded-lg"
              value={targetLang}
              disabled={active || connecting}
              onChange={(e) => setTargetLang(e.target.value)}
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>

          <label className="sm:col-span-4 text-xs font-medium space-y-1">
            <span className="flex items-center gap-1.5 app-muted">
              <Volume2 className="w-3.5 h-3.5" /> Output voice
            </span>
            <select
              className="app-input w-full px-3 py-2.5 text-sm rounded-lg"
              value={voiceName}
              disabled={active || connecting}
              onChange={(e) => setVoiceName(e.target.value)}
            >
              {VOICES.map((v) => (
                <option key={v.id || "mirror"} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>

          <div className="sm:col-span-4">
            <button
              type="button"
              disabled={connecting}
              onClick={() => (active ? stopSession() : void startSession())}
              className={`${active ? "app-btn-secondary" : "app-btn-primary"} w-full py-2.5 px-4 text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2`}
            >
              {active ? (
                <>
                  <MicOff className="w-4 h-4 text-[var(--danger)]" />
                  Stop translation
                </>
              ) : connecting ? (
                "Connecting..."
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  Start live mic
                </>
              )}
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-[var(--danger)]">
            {error}
          </p>
        )}
      </section>

      <div className="grid md:grid-cols-2 gap-4">
        <section className="app-surface rounded-xl p-4 sm:p-5 min-h-[180px] sm:min-h-[220px] flex flex-col">
          <h2 className="text-sm font-semibold mb-3">Spoken Input Transcript</h2>
          {inputLines.length === 0 ? (
            <p className="text-xs app-muted">
              Tap &ldquo;Start live mic&rdquo; and speak clearly to see detected speech in real time.
            </p>
          ) : (
            <div className="space-y-2 text-sm leading-relaxed overflow-y-auto max-h-72">
              {inputLines.map((line, i) => (
                <p key={i} className="pb-2 border-b app-divider last:border-b-0">
                  {line}
                </p>
              ))}
            </div>
          )}
        </section>

        <section className="app-surface rounded-xl p-4 sm:p-5 min-h-[180px] sm:min-h-[220px] flex flex-col">
          <h2 className="text-sm font-semibold mb-3 text-[var(--accent)]">
            Translated Audio Output ({targetLabel})
          </h2>
          {outputLines.length === 0 ? (
            <p className="text-xs app-muted">
              Translated speech plays automatically through your speakers and appears here as text.
            </p>
          ) : (
            <div className="space-y-2 text-sm leading-relaxed overflow-y-auto max-h-72">
              {outputLines.map((line, i) => (
                <p key={i} className="pb-2 border-b app-divider last:border-b-0">
                  {line}
                </p>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
