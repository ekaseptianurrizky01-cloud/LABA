"use client";

import { useEffect, useRef, useState } from "react";
import {
  PUBLIC_STARTER_QUESTIONS,
  TENANT_STARTER_QUESTIONS,
} from "../domain/laba-knowledge";
import { IconArrowUp, IconMessage, IconX } from "./Icons";

type Msg = {
  role: "user" | "assistant";
  content: string;
};

// Safe inline markdown renderer (bold & inline code) without dangerouslySetInnerHTML.
function renderInline(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={idx} className="chat-inline-code">
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function renderMessageText(text: string) {
  const lines = text.split("\n");
  return lines.map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={idx} style={{ height: 6 }} />;
    if (/^[-•*]\s+/.test(trimmed)) {
      return (
        <div key={idx} className="chat-bullet">
          <span>•</span>
          <span>{renderInline(trimmed.replace(/^[-•*]\s+/, ""))}</span>
        </div>
      );
    }
    return (
      <p key={idx} className="chat-line">
        {renderInline(line)}
      </p>
    );
  });
}

export default function LabaChatbot({
  mode,
  businessName,
}: {
  mode: "public" | "tenant";
  businessName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [engineLabel, setEngineLabel] = useState<string>("Asisten LABA");
  const endRef = useRef<HTMLDivElement | null>(null);

  const starters =
    mode === "tenant" ? TENANT_STARTER_QUESTIONS : PUBLIC_STARTER_QUESTIONS;

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, open, busy]);

  async function send(rawText: string) {
    const text = rawText.trim();
    if (!text || busy) return;
    setError("");
    const nextMessages: Msg[] = [...messages, { role: "user", content: text }];
    setMessages(nextMessages);
    setInput("");
    setBusy(true);
    try {
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: nextMessages }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw Error(data.error || "Gagal menghubungi Asisten AI LABA");
      if (data.modelUsed === "local-knowledge") {
        setEngineLabel("Mode Lokal");
      } else if (data.modelUsed) {
        setEngineLabel("Gemini AI");
      }
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: String(data.reply || "") },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Koneksi terputus");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {!open && (
        <button
          id="btn-laba-chatbot-toggle"
          type="button"
          className="chat-fab"
          onClick={() => setOpen(true)}
          aria-label="Buka Asisten Tanya LABA AI"
        >
          <IconMessage size={17} />
          <span>Tanya LABA AI</span>
        </button>
      )}

      {open && (
        <section
          className="chat-drawer"
          role="dialog"
          aria-label="Asisten Tanya LABA AI"
        >
          <header className="chat-head">
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <strong>Tanya LABA AI</strong>
                <span
                  className={`badge ${engineLabel === "Mode Lokal" ? "badge-business" : "badge-pro"}`}
                  style={{ fontSize: 10, padding: "2px 7px" }}
                >
                  {engineLabel}
                </span>
              </div>
              <small style={{ marginTop: 2 }}>
                {mode === "tenant" && businessName
                  ? `Terhubung ke data ${businessName}`
                  : "Jawaban akurat dari BMC & fitur resmi LABA"}
              </small>
            </div>
            <div className="row-actions" style={{ gap: 4 }}>
              {messages.length > 0 && (
                <button
                  type="button"
                  className="sm ghost"
                  onClick={() => {
                    setMessages([]);
                    setError("");
                  }}
                >
                  Reset
                </button>
              )}
              <button
                type="button"
                className="sm ghost"
                aria-label="Tutup chatbot"
                onClick={() => setOpen(false)}
              >
                <IconX size={16} />
              </button>
            </div>
          </header>

          <div className="chat-body">
            {messages.length === 0 ? (
              <div className="chat-empty">
                <p className="muted" style={{ margin: "0 0 12px" }}>
                  Tanyakan apa saja tentang <b>LABA POS</b> — mulai dari paket
                  Basic/Pro, Saweria, Scan Nota AI, BMC
                  {mode === "tenant"
                    ? ", hingga omzet & stok usaha Anda."
                    : "."}
                </p>
                <div className="chat-starters">
                  {starters.map((q) => (
                    <button
                      key={q}
                      type="button"
                      className="chat-starter-btn"
                      onClick={() => send(q)}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m, i) => (
                <div
                  key={i}
                  className={`chat-msg ${m.role === "user" ? "chat-msg-user" : "chat-msg-ai"}`}
                >
                  {m.role === "user" ? m.content : renderMessageText(m.content)}
                </div>
              ))
            )}

            {busy && (
              <div className="chat-msg chat-msg-ai chat-typing">
                <span
                  className="spinner"
                  style={{ width: 14, height: 14, borderWidth: 2 }}
                />
                <span>Menyusun jawaban akurat…</span>
              </div>
            )}

            {error && (
              <div
                className="auth-error"
                role="alert"
                style={{ margin: "4px 0" }}
              >
                {error}
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            className="chat-input-bar"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <input
              id="laba-chat-input"
              placeholder="Tulis pertanyaan tentang LABA…"
              value={input}
              maxLength={800}
              onChange={(e) => setInput(e.target.value)}
            />
            <button
              id="laba-chat-send"
              type="submit"
              className="chat-send-btn"
              disabled={busy || !input.trim()}
              aria-label="Kirim pesan"
            >
              <IconArrowUp size={16} />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
