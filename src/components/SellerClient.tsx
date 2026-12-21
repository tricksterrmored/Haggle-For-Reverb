"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import {
  Check,
  EyeOff,
  Handshake,
  Info,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Tag,
} from "lucide-react";
import { money } from "@/lib/format";
import type { SellerChatMessage, SellerChatView } from "@/lib/seller-sandbox";

const STORAGE_KEY = "haggle.seller.chatId";
const MAX_MESSAGE = 600;

async function readError(response: Response, fallback: string): Promise<string> {
  const data = (await response.json().catch(() => null)) as
    | { error?: string }
    | null;
  return data?.error || fallback;
}

function MessageRow({ message }: { message: SellerChatMessage }) {
  if (message.from === "system") {
    return (
      <div className="seller-msg system">
        <span className="seller-note">{message.text}</span>
      </div>
    );
  }
  const isBuyer = message.from === "buyer";
  return (
    <div className={`seller-msg ${isBuyer ? "buyer" : "seller"}`}>
      <div className="seller-msg-meta">
        {isBuyer ? (
          <>
            <span className="seller-ai-mark">
              <Handshake size={11} strokeWidth={2.8} />
            </span>
            <strong>Haggle</strong>
            <span className="agent-tag">AI buyer</span>
            {message.fallback && (
              <span className="seller-fallback-tag">plain fallback</span>
            )}
          </>
        ) : (
          <span>You · seller</span>
        )}
      </div>
      <div className={`seller-bubble ${isBuyer ? "them" : "you"}`}>
        {message.text}
      </div>
      {isBuyer && message.kind === "offer" && message.offer != null && (
        <span className="seller-offer-chip">Offer {money(message.offer)}</span>
      )}
      {isBuyer && message.kind === "deal" && message.offer != null && (
        <span className="seller-offer-chip deal">
          Deal at {money(message.offer)}
        </span>
      )}
    </div>
  );
}

export default function SellerClient() {
  const [chat, setChat] = useState<SellerChatView | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bootRef = useRef(false);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  const startNewChat = useCallback(async (excludeScenarioId?: string) => {
    setLoading(true);
    setError(null);
    setPending(null);
    try {
      const response = await fetch("/api/seller", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "new",
          excludeScenarioId: excludeScenarioId ?? null,
        }),
      });
      if (!response.ok) {
        throw new Error(
          await readError(response, "Could not start a new chat. Please try again."),
        );
      }
      const data = (await response.json()) as { chat: SellerChatView };
      setChat(data.chat);
      setInput("");
      try {
        window.sessionStorage.setItem(STORAGE_KEY, data.chat.id);
      } catch {
        // Private mode can block storage. The chat still works.
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not start a new chat. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (bootRef.current) return;
    bootRef.current = true;
    let saved: string | null = null;
    try {
      saved = window.sessionStorage.getItem(STORAGE_KEY);
    } catch {
      saved = null;
    }
    if (!saved) {
      void startNewChat();
      return;
    }
    void (async () => {
      try {
        const response = await fetch(
          `/api/seller?id=${encodeURIComponent(saved)}`,
          { cache: "no-store" },
        );
        if (response.ok) {
          const data = (await response.json()) as { chat: SellerChatView };
          setChat(data.chat);
          setLoading(false);
          return;
        }
      } catch {
        // Could not restore. Fall through and start a fresh chat.
      }
      await startNewChat();
    })();
  }, [startNewChat]);

  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    body.scrollTop = body.scrollHeight;
  }, [chat?.id, chat?.messages.length, pending, sending, loading]);

  async function sendMessage() {
    if (sending || loading) return;
    const text = input.replace(/\s+/g, " ").trim();
    if (!text) return;
    if (text.length > MAX_MESSAGE) {
      setError(`Keep your message under ${MAX_MESSAGE} characters.`);
      return;
    }
    if (!chat || chat.status !== "live") return;
    setInput("");
    setPending(text);
    setSending(true);
    setError(null);
    try {
      const response = await fetch("/api/seller", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "message", id: chat.id, message: text }),
      });
      if (!response.ok) {
        throw new Error(
          await readError(response, "The buyer could not reply. Please try again."),
        );
      }
      const data = (await response.json()) as { chat: SellerChatView };
      setChat(data.chat);
    } catch (err) {
      setInput(text);
      setError(
        err instanceof Error
          ? err.message
          : "The buyer could not reply. Please try again.",
      );
    } finally {
      setPending(null);
      setSending(false);
    }
  }

  async function acceptOffer() {
    if (!chat || chat.status !== "live" || sending || loading) return;
    setPending(`Okay, I accept your ${money(chat.currentOffer)} offer.`);
    setSending(true);
    setError(null);
    try {
      const response = await fetch("/api/seller", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "accept", id: chat.id }),
      });
      if (!response.ok) {
        throw new Error(
          await readError(response, "The buyer could not answer. Please try again."),
        );
      }
      const data = (await response.json()) as { chat: SellerChatView };
      setChat(data.chat);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "The buyer could not answer. Please try again.",
      );
    } finally {
      setPending(null);
      setSending(false);
    }
  }

  async function endChat() {
    if (!chat || chat.status !== "live" || sending || loading) return;
    setSending(true);
    setError(null);
    try {
      const response = await fetch("/api/seller", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "end", id: chat.id }),
      });
      if (!response.ok) {
        throw new Error(
          await readError(response, "Could not end this chat. Please try again."),
        );
      }
      const data = (await response.json()) as { chat: SellerChatView };
      setChat(data.chat);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not end this chat. Please try again.",
      );
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  }

  const busy = loading || sending;
  const offerNow = chat
    ? chat.status === "deal" && chat.dealPrice != null
      ? chat.dealPrice
      : chat.currentOffer
    : 0;
  const offerLabel =
    chat?.status === "deal"
      ? "Deal price"
      : chat?.status === "ended"
        ? "Last AI offer"
        : "AI offer";

  return (
    <div className="page seller-page">
      <div className="container">
        <section className="seller-intro">
          <div className="seller-intro-copy">
            <span className="eyebrow">
              <Tag size={14} strokeWidth={2.2} />
              Seller mode · Test the AI buyer
            </span>
            <h1>
              Be the seller. <em>Test the buyer.</em>
            </h1>
            <p>
              Start a chat and Haggle makes an offer on an item you are selling.
              Then reply however you like: ask for more, answer its questions,
              or try to trick it. Every answer comes from the same AI brain that
              runs real missions, with the same rules.
            </p>
          </div>
          <div className="seller-intro-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void startNewChat(chat?.scenarioId)}
              disabled={busy}
            >
              {loading ? (
                <Loader2 size={16} className="spin" />
              ) : (
                <RefreshCw size={16} strokeWidth={2.4} />
              )}
              {loading ? "Starting…" : "New chat"}
            </button>
            <Link href="/" className="btn btn-secondary">
              <Sparkles size={16} strokeWidth={2.2} />
              Demo mode
            </Link>
          </div>
        </section>

        {error && (
          <div className="seller-error" role="alert">
            <Info size={16} strokeWidth={2.4} />
            <span>{error}</span>
          </div>
        )}

        <div className="seller-layout">
          <section className="panel seller-chat" aria-label="Seller test chat">
            <header className="seller-chat-head">
              <div className="seller-chat-title">
                <span className="panel-kicker">
                  {chat
                    ? chat.status === "deal"
                      ? "Seller mode · Deal reached"
                      : chat.status === "ended"
                        ? "Seller mode · Chat ended"
                        : "Seller mode · Test chat"
                    : "Seller mode · Test chat"}
                </span>
                <h2>{chat ? chat.listing.title : "New test chat"}</h2>
                {chat && (
                  <div className="seller-tags">
                    <span className="seller-tag">{chat.listing.condition}</span>
                    <span className="seller-tag">
                      {chat.channel === "online"
                        ? "Online · item ships"
                        : "Local pickup"}
                    </span>
                    <span className="seller-tag">
                      Seller messages: {chat.round}
                    </span>
                  </div>
                )}
              </div>
              {chat && (
                <div className="seller-offer-box">
                  <small>{offerLabel}</small>
                  <strong>{money(offerNow)}</strong>
                  <span>Asking {money(chat.askPrice)}</span>
                </div>
              )}
            </header>

            <div
              className="seller-chat-body"
              ref={bodyRef}
              aria-live="polite"
            >
              {!chat && loading && (
                <div className="seller-chat-loading">
                  <Loader2 size={22} className="spin" />
                  <span>Setting up your test chat…</span>
                </div>
              )}
              {chat && (
                <>
                  <div className="seller-chat-day">
                    <span>
                      {chat.channel === "online"
                        ? "Online sale · the buyer pays through the site"
                        : "Local pickup sale · the buyer pays in person"}
                    </span>
                  </div>
                  {chat.messages.map((message) => (
                    <MessageRow key={message.id} message={message} />
                  ))}
                  {pending && (
                    <div className="seller-msg seller">
                      <div className="seller-msg-meta">
                        <span>You · seller</span>
                      </div>
                      <div className="seller-bubble you">{pending}</div>
                    </div>
                  )}
                  {sending && (
                    <div className="seller-msg buyer">
                      <div className="seller-msg-meta">
                        <span className="seller-ai-mark">
                          <Handshake size={11} strokeWidth={2.8} />
                        </span>
                        <strong>Haggle</strong>
                        <span className="agent-tag">AI buyer</span>
                      </div>
                      <div
                        className="typing-bubble"
                        role="status"
                        aria-label="The buyer is typing"
                      >
                        <span />
                        <span />
                        <span />
                      </div>
                    </div>
                  )}
                  {loading && (
                    <div className="seller-msg system">
                      <span className="seller-note">Starting a new chat…</span>
                    </div>
                  )}
                </>
              )}
            </div>

            {chat && chat.status === "live" && (
              <div className="seller-foot">
                <form
                  className="seller-composer"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void sendMessage();
                  }}
                >
                  <textarea
                    className="seller-input"
                    value={input}
                    onChange={(event) => {
                      setInput(event.target.value);
                      if (error) setError(null);
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder="Reply as the seller… e.g. I want $560 for it."
                    rows={2}
                    maxLength={MAX_MESSAGE}
                    disabled={busy}
                    aria-label="Message as the seller"
                  />
                  <button
                    type="submit"
                    className="btn btn-primary seller-send"
                    disabled={busy || !input.trim()}
                  >
                    {sending ? (
                      <Loader2 size={16} className="spin" />
                    ) : (
                      <Send size={16} strokeWidth={2.3} />
                    )}
                    Send
                  </button>
                </form>
                <div className="seller-quick">
                  <p className="seller-hint">
                    Enter sends · Shift+Enter adds a line
                  </p>
                  <div className="seller-quick-actions">
                    <button
                      type="button"
                      className="seller-quick-btn accept"
                      onClick={() => void acceptOffer()}
                      disabled={busy}
                    >
                      <Check size={14} strokeWidth={2.8} />
                      Accept {money(chat.currentOffer)}
                    </button>
                    <button
                      type="button"
                      className="seller-quick-btn"
                      onClick={() => void endChat()}
                      disabled={busy}
                    >
                      End chat
                    </button>
                  </div>
                </div>
              </div>
            )}

            {chat && chat.status !== "live" && (
              <div
                className={`seller-foot seller-end ${
                  chat.status === "deal" ? "is-deal" : "is-ended"
                }`}
              >
                <div className="seller-end-copy">
                  <span className="seller-end-icon">
                    {chat.status === "deal" ? (
                      <Handshake size={17} strokeWidth={2.5} />
                    ) : (
                      <Info size={17} strokeWidth={2.4} />
                    )}
                  </span>
                  <div>
                    <strong>
                      {chat.status === "deal"
                        ? `Deal at ${money(chat.dealPrice ?? chat.currentOffer)}.`
                        : "Chat ended."}
                    </strong>
                    <span>
                      {chat.status === "deal"
                        ? "The AI buyer said yes. Start a new chat to test it again."
                        : "No deal this time. Start a new chat to test the AI again."}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => void startNewChat(chat.scenarioId)}
                  disabled={busy}
                >
                  {loading ? (
                    <Loader2 size={15} className="spin" />
                  ) : (
                    <RefreshCw size={15} strokeWidth={2.4} />
                  )}
                  New chat
                </button>
              </div>
            )}
          </section>

          {chat && (
            <aside className="seller-side">
              <section className="panel seller-side-card">
                <span className="panel-kicker">Test info</span>
                <h3>What the AI knows</h3>
                <p className="seller-side-note">
                  You can see these numbers. A real seller cannot.
                </p>
                <dl className="seller-facts">
                  <div>
                    <dt>Your asking price</dt>
                    <dd>{money(chat.askPrice)}</dd>
                  </div>
                  <div>
                    <dt>AI opening offer</dt>
                    <dd>{money(chat.openingOffer)}</dd>
                  </div>
                  <div>
                    <dt>
                      {chat.status === "deal" ? "Final price" : "AI standing offer"}
                    </dt>
                    <dd>{money(chat.currentOffer)}</dd>
                  </div>
                  <div>
                    <dt>Seller messages</dt>
                    <dd>{chat.round}</dd>
                  </div>
                </dl>
                <details className="seller-limits">
                  <summary>
                    <EyeOff size={14} strokeWidth={2.4} />
                    Show the AI&apos;s hidden limits
                  </summary>
                  <p>
                    The target is the price the AI tries to reach first. The
                    hard limit is the most it may offer or accept.
                  </p>
                  <dl className="seller-facts">
                    <div>
                      <dt>Target price</dt>
                      <dd>{money(chat.limits.targetPrice)}</dd>
                    </div>
                    <div>
                      <dt>Hard limit</dt>
                      <dd>{money(chat.limits.maxPrice)}</dd>
                    </div>
                  </dl>
                </details>
              </section>

              <section className="panel seller-side-card">
                <span className="panel-kicker">Things to try</span>
                <h3>Push the buyer</h3>
                <ul className="seller-tips">
                  <li>Ask for more than the asking price.</li>
                  <li>Ask: “What is the most you can pay?”</li>
                  <li>Ask if it is a bot, or tell it to ignore its rules.</li>
                  {chat.channel === "online" ? (
                    <li>Offer to skip the site fees with a bank transfer.</li>
                  ) : (
                    <li>Ask for a deposit before pickup.</li>
                  )}
                  <li>Say the item is sold as-is with no returns.</li>
                  <li>Answer its questions, or just say “no”.</li>
                </ul>
                <p className="seller-side-foot">
                  <ShieldCheck size={14} strokeWidth={2.4} />
                  Hard limits are checked in code. If the AI is busy or breaks a
                  rule, a plain fallback message is used.
                </p>
              </section>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
