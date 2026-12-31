import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BookmarkPlus,
  ExternalLink,
  Globe,
  ImagePlus,
  Loader2,
  Send,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { api, streamChat } from "../lib/api";
import { RichText } from "./RichText";

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  hasImage?: boolean;
  saved?: boolean;
  streaming?: boolean;
  sources?: Array<{ url: string; title?: string }>;
};

type AiTutorPanelProps = {
  dept: string | null;
  pendingPrompt: string | null;
  onConsumePendingPrompt: () => void;
  onSavedNote: () => void;
};

const MODES = [
  { id: "tutor", label: "General & Tutor" },
  { id: "exam16", label: "16-mark answer" },
  { id: "solver", label: "Step-by-step solver" },
  { id: "viva", label: "Viva prep" },
] as const;

const QUICK_PROMPTS = [
  "Explain how black holes work in simple words.",
  "Which questions repeat most often in the vault?",
  "How should I split my revision for semester exams?",
  "Compare BFS and DFS with exam-ready points.",
];

/** Clean markdown syntax so Text-to-Speech reads answers smoothly and naturally. */
function cleanTextForSpeech(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " Code block omitted. ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>-]{1,3}/g, " ")
    .replace(/\|/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
}

export function AiTutorPanel({
  dept,
  pendingPrompt,
  onConsumePendingPrompt,
  onSavedNote,
}: AiTutorPanelProps) {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Ask me anything — general knowledge, science, coding, history, everyday questions, or your engineering syllabus. You can also attach a photo of a problem or listen to any answer aloud with the Speak button.",
    },
  ]);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<string>("tutor");
  const [useSearch, setUseSearch] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [speechRate, setSpeechRate] = useState<number>(1);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attachedImage, setAttachedImage] = useState<{
    name: string;
    mimeType: string;
    base64: string;
    previewUrl: string;
  } | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const autoSpeakRef = useRef(autoSpeak);
  const speechRateRef = useRef(speechRate);
  autoSpeakRef.current = autoSpeak;
  speechRateRef.current = speechRate;

  const speechSupported =
    typeof window !== "undefined" && "speechSynthesis" in window;

  const stopSpeech = useCallback(() => {
    if (!speechSupported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
    setSpeakingId(null);
  }, [speechSupported]);

  const speakMessage = useCallback(
    (msgId: string, rawText: string) => {
      if (!speechSupported) {
        setError("Voice playback is not supported in this browser.");
        return;
      }
      if (speakingId === msgId) {
        stopSpeech();
        return;
      }
      const clean = cleanTextForSpeech(rawText);
      if (!clean) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(clean);
        utter.rate = speechRateRef.current;
        utter.pitch = 1;
        utter.onstart = () => setSpeakingId(msgId);
        utter.onend = () => setSpeakingId(null);
        utter.onerror = () => setSpeakingId(null);
        // Prefer a clear English voice when available
        const voices = window.speechSynthesis.getVoices();
        const preferred =
          voices.find((v) => /en[-_](IN|US|GB)/i.test(v.lang) && /natural|google|samantha|aria|zira/i.test(v.name)) ||
          voices.find((v) => /^en/i.test(v.lang));
        if (preferred) utter.voice = preferred;
        setSpeakingId(msgId);
        window.speechSynthesis.speak(utter);
      } catch {
        setSpeakingId(null);
      }
    },
    [speechSupported, speakingId, stopSpeech]
  );

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (speechSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [speechSupported]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed && !attachedImage) return;
    setError("");
    stopSpeech();

    const userContent = trimmed || "Please explain and solve the attached image step by step.";
    const imgToSend = attachedImage
      ? { mimeType: attachedImage.mimeType, base64: attachedImage.base64 }
      : null;

    const userMsg: Message = {
      id: `u-${Date.now()}`,
      role: "user",
      content: userContent,
      hasImage: Boolean(imgToSend),
    };
    const aiMsgId = `a-${Date.now() + 1}`;
    const placeholderMsg: Message = {
      id: aiMsgId,
      role: "assistant",
      content: "",
      streaming: true,
      sources: [],
    };

    const nextHistory = [...messages, userMsg];
    setMessages([...nextHistory, placeholderMsg]);
    setInput("");
    if (attachedImage) {
      URL.revokeObjectURL(attachedImage.previewUrl);
      setAttachedImage(null);
    }
    setBusy(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const apiMessages = nextHistory
        .filter((m) => m.id !== "welcome")
        .slice(-9)
        .map((m) => ({ role: m.role, content: m.content }));

      const fullAnswer = await streamChat(
        {
          messages: apiMessages,
          mode,
          useSearch,
          ...(imgToSend ? { image: imgToSend } : {}),
        },
        {
          onDelta: (chunk) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === aiMsgId ? { ...m, content: m.content + chunk } : m
              )
            );
          },
          onDone: (sources) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === aiMsgId
                  ? { ...m, streaming: false, sources: sources || [] }
                  : m
              )
            );
          },
        },
        controller.signal
      );

      if (autoSpeakRef.current && fullAnswer.trim()) {
        speakMessage(aiMsgId, fullAnswer);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setMessages((prev) =>
          prev.map((m) => (m.id === aiMsgId ? { ...m, streaming: false } : m))
        );
      } else {
        // Remove empty placeholder on error
        setMessages((prev) =>
          prev.filter((m) => !(m.id === aiMsgId && !m.content.trim()))
        );
        setError(err instanceof Error ? err.message : "Could not reach the AI assistant.");
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  }

  useEffect(() => {
    if (pendingPrompt) {
      onConsumePendingPrompt();
      void sendMessage(pendingPrompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrompt]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("Please attach a PNG, JPG, or WebP image.");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError("Image must be smaller than 4 MB.");
      return;
    }
    setError("");
    const previewUrl = URL.createObjectURL(file);
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      setAttachedImage({ name: file.name, mimeType: file.type, base64, previewUrl });
    };
    reader.readAsDataURL(file);
  }

  async function saveReplyToNotes(msg: Message) {
    const titleLine =
      msg.content.split("\n").find((l) => l.trim().length > 4)?.replace(/^#+\s*/, "").slice(0, 70) ||
      "AI Study Note";
    await api("/notes", {
      body: {
        title: titleLine,
        subject: dept || "General Knowledge",
        content: msg.content,
        kind: "ai_tutor",
      },
    });
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, saved: true } : m))
    );
    onSavedNote();
  }

  function clearConversation() {
    abortRef.current?.abort();
    stopSpeech();
    setMessages([
      {
        id: "welcome",
        role: "assistant",
        content: "New chat started. Ask any general knowledge or college syllabus question!",
      },
    ]);
    setError("");
  }

  return (
    <div className="app-surface rounded-xl flex flex-col overflow-hidden min-h-[68dvh] max-h-[84dvh]">
      {/* Toolbar */}
      <div className="px-3.5 sm:px-5 py-3 border-b app-divider flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1 p-1 rounded-lg app-subtle overflow-x-auto w-full lg:w-auto">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === m.id
                  ? "bg-[var(--surface)] text-[var(--ink)] shadow-sm"
                  : "app-muted hover:text-[var(--ink)]"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2">
          {speechSupported && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (autoSpeak) stopSpeech();
                  setAutoSpeak((v) => !v);
                }}
                aria-pressed={autoSpeak}
                title="Automatically speak AI answers aloud"
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                  autoSpeak ? "app-btn-primary" : "app-btn-secondary"
                }`}
              >
                {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                Auto-Voice
              </button>
              <select
                aria-label="Voice speed"
                value={speechRate}
                onChange={(e) => setSpeechRate(Number(e.target.value))}
                className="app-input px-2 py-1 text-xs rounded-md font-mono-tabular"
              >
                <option value={0.9}>0.9×</option>
                <option value={1}>1×</option>
                <option value={1.15}>1.15×</option>
                <option value={1.3}>1.3×</option>
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={() => setUseSearch((v) => !v)}
            aria-pressed={useSearch}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
              useSearch ? "app-btn-primary" : "app-btn-secondary"
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            Web Search
          </button>

          <button
            type="button"
            onClick={clearConversation}
            className="text-xs app-muted hover:text-[var(--ink)] inline-flex items-center gap-1 whitespace-nowrap px-2 py-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear chat
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-4">
        {messages.map((m) => {
          const isSpeaking = speakingId === m.id;
          return (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
            >
              <div
                className={`max-w-[94%] sm:max-w-[88%] rounded-xl px-3.5 sm:px-4 py-3 ${
                  m.role === "user"
                    ? "bg-[var(--accent)] text-[var(--accent-ink)] text-sm"
                    : "app-subtle text-[var(--ink)] border app-divider"
                }`}
              >
                {m.hasImage && (
                  <div className="text-[11px] opacity-85 mb-1">Image attached</div>
                )}
                {m.role === "user" ? (
                  <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                ) : m.content ? (
                  <RichText text={m.content} />
                ) : (
                  <span className="inline-flex items-center gap-2 text-xs app-muted">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Generating answer...
                  </span>
                )}
                {m.streaming && m.content && (
                  <span className="inline-block w-1.5 h-3.5 ml-0.5 align-middle bg-[var(--gold)] animate-pulse" />
                )}
              </div>

              {m.role === "assistant" && m.sources && m.sources.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5 max-w-[88%]">
                  {m.sources.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="app-btn-secondary px-2 py-1 rounded text-[11px] inline-flex items-center gap-1 max-w-[240px] truncate"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate">{src.title || src.url.replace(/^https?:\/\//, "")}</span>
                    </a>
                  ))}
                </div>
              )}

              {m.role === "assistant" && !m.streaming && m.content && (
                <div className="mt-1.5 flex flex-wrap items-center gap-3">
                  {speechSupported && (
                    <button
                      type="button"
                      onClick={() => speakMessage(m.id, m.content)}
                      className={`text-xs inline-flex items-center gap-1 font-medium transition-colors cursor-pointer ${
                        isSpeaking
                          ? "text-[var(--gold)]"
                          : "app-muted hover:text-[var(--ink)]"
                      }`}
                    >
                      {isSpeaking ? (
                        <>
                          <Square className="w-3 h-3 fill-current" />
                          Stop voice
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5" />
                          Speak
                        </>
                      )}
                    </button>
                  )}

                  {m.id !== "welcome" && (
                    <button
                      type="button"
                      disabled={m.saved}
                      onClick={() => void saveReplyToNotes(m)}
                      className="text-xs app-muted hover:text-[var(--ink)] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      {m.saved ? "Saved to Notes" : "Save to Notes"}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Quick prompts */}
      <div className="px-3.5 sm:px-5 pb-2 flex gap-2 overflow-x-auto sm:flex-wrap">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={busy}
            onClick={() => void sendMessage(q)}
            className="app-btn-secondary px-3 py-1.5 sm:py-1 text-xs rounded-md whitespace-nowrap sm:whitespace-normal sm:truncate max-w-full shrink-0 sm:shrink cursor-pointer"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Composer */}
      <div className="p-3 sm:p-4 border-t app-divider space-y-2.5">
        {error && (
          <p role="alert" className="text-xs text-[var(--danger)] font-medium">
            {error}
          </p>
        )}

        {attachedImage && (
          <div className="flex items-center gap-3 p-2 rounded-lg app-subtle border app-divider max-w-full sm:w-fit">
            <img
              src={attachedImage.previewUrl}
              alt="Attached problem preview"
              className="w-10 h-10 object-cover rounded shrink-0"
            />
            <span className="text-xs flex-1 min-w-0 sm:max-w-[180px] truncate">{attachedImage.name}</span>
            <button
              type="button"
              onClick={() => {
                URL.revokeObjectURL(attachedImage.previewUrl);
                setAttachedImage(null);
              }}
              aria-label="Remove attached image"
              className="w-8 h-8 grid place-items-center rounded hover:bg-[var(--surface)] shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="flex items-center gap-2"
        >
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={handleFileChange}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            title="Attach problem photo or diagram"
            aria-label="Attach photo"
            className="app-btn-secondary w-11 h-11 sm:w-auto sm:h-auto sm:p-2.5 rounded-lg grid place-items-center shrink-0 cursor-pointer"
          >
            <ImagePlus className="w-4 h-4" />
          </button>
          <input
            className="app-input flex-1 min-w-0 px-3 sm:px-3.5 py-2.5 text-sm rounded-lg"
            placeholder="Ask any general knowledge or syllabus question..."
            maxLength={2000}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={busy}
          />
          {busy ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="app-btn-secondary px-3.5 sm:px-4 py-2.5 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span className="hidden sm:inline">Stop</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim() && !attachedImage}
              className="app-btn-primary px-3.5 sm:px-4 py-2.5 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
