"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Bike,
  Camera,
  Check,
  Coffee,
  Drum,
  EyeOff,
  Footprints,
  Gamepad2,
  Guitar,
  Handshake,
  Headphones,
  Info,
  Loader2,
  LockKeyhole,
  MessageCircle,
  Mic,
  Monitor,
  Piano,
  Search,
  ShieldCheck,
  Speaker,
  Sparkles,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { money } from "@/lib/format";
import type { ReverbStatus } from "@/lib/reverb";
import type { MissionMode, PublicListing } from "@/lib/types";
import ListingCard from "./ListingCard";
import ProductArt from "./ProductArt";

interface Sample {
  label: string;
  want: string;
  budget: number;
  details?: string;
  icon: LucideIcon;
}

const SAMPLES: Sample[] = [
  {
    label: "Road bike",
    want: "A used road bike in good condition, ready to ride",
    budget: 450,
    icon: Bike,
  },
  {
    label: "Mirrorless camera",
    want: "A mirrorless camera in excellent condition for photos and travel",
    budget: 600,
    icon: Camera,
  },
  {
    label: "Headphones",
    want: "Noise-cancelling headphones in excellent condition",
    budget: 180,
    icon: Headphones,
  },
  {
    label: "Espresso machine",
    want: "An espresso machine in excellent condition",
    budget: 300,
    icon: Coffee,
  },
  {
    label: "PS5",
    want: "A PS5 in good condition",
    details: "with a controller",
    budget: 380,
    icon: Gamepad2,
  },
  {
    label: "Standing desk",
    want: "A standing desk in excellent condition",
    budget: 250,
    icon: Monitor,
  },
];

const REVERB_SAMPLES: Sample[] = [
  {
    label: "Electric guitar",
    want: "A used electric guitar in excellent condition",
    budget: 500,
    icon: Guitar,
  },
  {
    label: "Guitar amp",
    want: "A used guitar amplifier in excellent condition",
    budget: 450,
    icon: Speaker,
  },
  {
    label: "Bass guitar",
    want: "A used bass guitar in good condition",
    budget: 350,
    icon: Guitar,
  },
  {
    label: "Synthesizer",
    want: "A used analog synthesizer in good condition",
    budget: 400,
    icon: Piano,
  },
  {
    label: "Drum machine",
    want: "A used drum machine in good condition",
    budget: 300,
    icon: Drum,
  },
  {
    label: "Studio mic",
    want: "A used studio microphone in excellent condition",
    budget: 150,
    icon: Mic,
  },
  {
    label: "Studio headphones",
    want: "A used studio headphones in good condition",
    budget: 150,
    icon: Headphones,
  },
];

const STEPS: Array<{ n: string; icon: LucideIcon; title: string; text: string }> = [
  {
    n: "01",
    icon: MessageCircle,
    title: "Tell it what you want",
    text: "Describe the item in your own words and set a maximum budget. Haggle pulls out the details that matter.",
  },
  {
    n: "02",
    icon: Search,
    title: "It scouts the marketplace",
    text: "Haggle searches the listings, checks condition and seller history, then picks the strongest few to pursue.",
  },
  {
    n: "03",
    icon: Handshake,
    title: "It negotiates in parallel",
    text: "Your agent opens chats with several sellers at once, makes offers, counters, and walks away when the price stops making sense.",
  },
  {
    n: "04",
    icon: BadgeCheck,
    title: "You approve the deal",
    text: "Haggle brings you the best price it found. Nothing is marked as bought until you give the final OK.",
  },
];

const GUARDRAILS: Array<{ icon: LucideIcon; title: string; text: string }> = [
  {
    icon: Wallet,
    title: "Never above your budget",
    text: "Every offer and counter is checked against your limit before it is sent.",
  },
  {
    icon: EyeOff,
    title: "Your limit stays private",
    text: "Sellers never see your maximum. Haggle negotiates with its own targets.",
  },
  {
    icon: ShieldCheck,
    title: "No surprise purchases",
    text: "Deals wait for your explicit approval. You can walk away from any of them.",
  },
  {
    icon: Footprints,
    title: "Happy to walk away",
    text: "If a seller will not move into range, Haggle politely ends the chat.",
  },
];

interface HomeClientProps {
  featured: PublicListing[];
  totalCount: number;
  hero: {
    bike: PublicListing;
    audio: PublicListing;
  };
}

export default function HomeClient({ featured, totalCount, hero }: HomeClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefillKey = searchParams.toString();

  const [mode, setMode] = useState<MissionMode>(() =>
    searchParams.get("mode") === "reverb" ? "reverb" : "demo",
  );
  const [want, setWant] = useState(searchParams.get("want") ?? "");
  const [budget, setBudget] = useState(searchParams.get("budget") ?? "");
  const [details, setDetails] = useState(searchParams.get("details") ?? "");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [reverbStatus, setReverbStatus] = useState<ReverbStatus | null>(null);
  const [reverbStatusLoading, setReverbStatusLoading] = useState(false);

  useEffect(() => {
    const nextWant = searchParams.get("want");
    if (nextWant === null) return;
    setWant(nextWant);
    setBudget(searchParams.get("budget") ?? "");
    setDetails(searchParams.get("details") ?? "");
    const nextMode = searchParams.get("mode");
    if (nextMode === "reverb" || nextMode === "demo") setMode(nextMode);
    setError(null);
    // The stringified params are the stable trigger for a new prefill.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillKey]);

  useEffect(() => {
    if (mode !== "reverb") return;
    let active = true;
    setReverbStatusLoading(true);
    fetch("/api/reverb/status", { cache: "no-store" })
      .then(async (response) => {
        const data = (await response.json().catch(() => null)) as
          | ReverbStatus
          | null;
        if (!data) throw new Error("Could not check Reverb.");
        return data;
      })
      .then((status) => {
        if (!active) return;
        setReverbStatus(status);
        setReverbStatusLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setReverbStatus({
          configured: false,
          connected: false,
          sandbox: false,
          checkedAt: Date.now(),
          error: "Could not check the Reverb connection.",
        });
        setReverbStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode]);

  function applySample(sample: Sample) {
    setWant(sample.want);
    setBudget(String(sample.budget));
    setDetails(sample.details ?? "");
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const cleanWant = want.trim();
    const amount = Number(budget);

    if (cleanWant.length < 3) {
      setError("Tell Haggle what you want to buy.");
      return;
    }
    if (!Number.isFinite(amount) || amount < 5) {
      setError("Enter a max budget of at least $5.");
      return;
    }
    if (amount > 100_000) {
      setError("Please enter a budget below $100,000.");
      return;
    }

    setSubmitting(true);
    try {
      const base = cleanWant.replace(/[.!?]+$/, "");
      const fullRequest = details.trim() ? `${base}. ${details.trim()}` : cleanWant;
      const response = await fetch("/api/missions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          request: fullRequest,
          budget: Math.round(amount),
          mode,
        }),
      });
      const data = (await response.json().catch(() => null)) as
        | { mission?: { id: string }; error?: string }
        | null;
      if (!response.ok || !data?.mission?.id) {
        throw new Error(data?.error || "Haggle could not start. Please try again.");
      }
      router.push(`/missions/${data.mission.id}`);
    } catch (err) {
      setSubmitting(false);
      setError(
        err instanceof Error ? err.message : "Haggle could not start. Please try again.",
      );
    }
  }

  const samples = mode === "reverb" ? REVERB_SAMPLES : SAMPLES;

  return (
    <div className="home">
      <section className="hero">
        <div className="hero-left">
          <span className="eyebrow">
            <Sparkles size={14} strokeWidth={2.2} />
            Your personal buying agent
          </span>
          <h1>
            You name the price.
            <br />
            We do the <em>haggling.</em>
          </h1>
          <p className="hero-lead">
            Tell Haggle what you want and your top budget. It scans the
            marketplace, chats with several sellers at once, and brings you the
            best deal — without ever going over your limit.
          </p>

          <section id="composer" className="composer-wrap" aria-label="Start a mission">
            <form className="composer" onSubmit={handleSubmit} noValidate>
              <div className="source-switch" role="group" aria-label="Marketplace source">
                <button
                  type="button"
                  className={`source-option ${mode === "demo" ? "active" : ""}`.trim()}
                  aria-pressed={mode === "demo"}
                  onClick={() => {
                    setMode("demo");
                    setError(null);
                  }}
                >
                  <Sparkles size={14} />
                  Demo marketplace
                  <span>simulated</span>
                </button>
                <button
                  type="button"
                  className={`source-option ${mode === "reverb" ? "active" : ""}`.trim()}
                  aria-pressed={mode === "reverb"}
                  onClick={() => {
                    setMode("reverb");
                    setError(null);
                  }}
                >
                  <Guitar size={14} />
                  Reverb live
                  <span>real listings</span>
                </button>
              </div>

              {mode === "reverb" && (
                <div
                  className={`reverb-connect ${
                    reverbStatus?.connected ||
                    (!reverbStatusLoading && !reverbStatus?.configured)
                      ? "is-ok"
                      : "is-warn"
                  }`}
                  role="status"
                >
                  {reverbStatusLoading ? (
                    <Loader2 size={15} className="spin" />
                  ) : reverbStatus?.connected ? (
                    <Check size={15} strokeWidth={3} />
                  ) : reverbStatus?.configured && reverbStatus.error ? (
                    <Info size={15} />
                  ) : (
                    <Guitar size={15} />
                  )}
                  <span>
                    {reverbStatusLoading
                      ? "Checking Reverb…"
                      : reverbStatus?.connected
                        ? `Reverb is connected${reverbStatus.sandbox ? " (sandbox)" : ""}. AI drafts real offers and messages. You confirm each binding step.`
                        : reverbStatus?.configured && reverbStatus.error
                          ? reverbStatus.error
                          : "Reverb listings are live. Your agent searches real Reverb listings and runs a practice chat with AI. Nothing is sent to Reverb and nothing is bought."}
                  </span>
                  {!reverbStatusLoading &&
                    reverbStatus?.configured &&
                    !reverbStatus.connected && (
                      <a
                        href="https://www.reverb-api.com/docs/generating-personal-access-tokens"
                        target="_blank"
                        rel="noreferrer"
                      >
                        Token guide
                        <ArrowUpRight size={12} />
                      </a>
                    )}
                </div>
              )}

              <div className="composer-top">
                <label htmlFor="want" className="field-label">
                  {mode === "reverb"
                    ? "What music gear do you want?"
                    : "What do you want to buy?"}
                </label>
                <textarea
                  id="want"
                  name="want"
                  rows={2}
                  maxLength={400}
                  value={want}
                  onChange={(event) => setWant(event.target.value)}
                  placeholder={
                    mode === "reverb"
                      ? "e.g. A used Fender Stratocaster electric guitar in excellent condition"
                      : "e.g. A used road bike in good condition, ready to ride"
                  }
                  autoComplete="off"
                />
              </div>

              <div className="composer-bottom">
                <div className="field budget-field">
                  <label htmlFor="budget" className="field-label">
                    Max budget
                  </label>
                  <div className="budget-input-wrap">
                    <span aria-hidden="true">$</span>
                    <input
                      id="budget"
                      name="budget"
                      type="number"
                      min={5}
                      max={100000}
                      step={1}
                      inputMode="numeric"
                      placeholder="450"
                      value={budget}
                      onChange={(event) => setBudget(event.target.value)}
                    />
                  </div>
                </div>

                <div className="field details-field">
                  <label htmlFor="details" className="field-label">
                    {mode === "reverb" ? (
                      <>
                        Extra details <span>(optional)</span>
                      </>
                    ) : (
                      <>
                        Must-haves <span>(optional)</span>
                      </>
                    )}
                  </label>
                  <input
                    id="details"
                    name="details"
                    type="text"
                    maxLength={150}
                    placeholder={
                      mode === "reverb"
                        ? "e.g. with hard case, US shipping"
                        : "e.g. with charger, pickup only"
                    }
                    value={details}
                    onChange={(event) => setDetails(event.target.value)}
                    autoComplete="off"
                  />
                </div>

                <button type="submit" className="btn btn-primary composer-submit" disabled={submitting}>
                  {submitting ? (
                    <>
                      <Loader2 size={18} className="spin" />
                      Scouting…
                    </>
                  ) : (
                    <>
                      <Sparkles size={17} />
                      {mode === "reverb" ? "Scan Reverb" : "Start my agent"}
                    </>
                  )}
                </button>
              </div>

              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}

              <div className="composer-foot">
                {mode === "reverb" ? (
                  <>
                    <span>
                      <LockKeyhole size={13} />
                      Item price in USD; shipping and tax extra
                    </span>
                    <span>
                      <Handshake size={13} />
                      {reverbStatus?.connected
                        ? "Binding offers wait for your OK"
                        : "Practice chat · nothing sent to Reverb"}
                    </span>
                  </>
                ) : (
                  <>
                    <span>
                      <LockKeyhole size={13} />
                      Never offers more than your budget
                    </span>
                    <span>
                      <Handshake size={13} />
                      No purchase without your OK
                    </span>
                  </>
                )}
              </div>
            </form>

            <div className="prompt-chips" aria-label="Example requests">
              <span className="chips-label">
                {mode === "reverb" ? "Try music gear:" : "Try one:"}
              </span>
              {samples.map((sample) => {
                const Icon = sample.icon;
                return (
                  <button
                    key={sample.label}
                    type="button"
                    className="prompt-chip"
                    onClick={() => applySample(sample)}
                  >
                    <Icon size={14} strokeWidth={2.2} />
                    {sample.label}
                    <span>{money(sample.budget)}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        <div className="hero-art" aria-hidden="true">
          <div className="showcase-card showcase-main">
            <div className="showcase-media">
              <ProductArt art={hero.bike.art} tone={hero.bike.tone} />
            </div>
            <div className="showcase-info">
              <div>
                <span className="mini-tag">Road bike</span>
                <h3>{hero.bike.title}</h3>
              </div>
              <span className="showcase-price">{money(hero.bike.price)}</span>
            </div>
          </div>

          <div className="showcase-card showcase-secondary">
            <div className="showcase-media">
              <ProductArt art={hero.audio.art} tone={hero.audio.tone} />
            </div>
            <div className="showcase-info-secondary">
              <h4>{hero.audio.title}</h4>
              <span>{money(hero.audio.price)}</span>
            </div>
          </div>

          <div className="float-card float-deal">
            <span className="float-icon success">
              <Check size={17} strokeWidth={3} />
            </span>
            <div>
              <small>Deal secured</small>
              <strong>
                $430 <span>was {money(hero.bike.price)}</span>
              </strong>
            </div>
          </div>

          <div className="float-card float-chat">
            <div className="mini-bubble buyer">Would you take $380?</div>
            <div className="mini-bubble seller">I could do $430.</div>
          </div>

          <div className="float-badge">
            <Handshake size={14} />
            4 chats at once
          </div>
        </div>
      </section>

      <section className="section how-section" id="how-it-works">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">
                <Handshake size={14} strokeWidth={2.2} />
                How Haggle works
              </span>
              <h2>From “I want one” to “deal” in four steps.</h2>
            </div>
            <p>
              One request sends your agent shopping. You can watch every message,
              offer and counter as it happens.
            </p>
          </div>

          <div className="steps-grid">
            {STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <article className="step-card" key={step.n}>
                  <div className="step-top">
                    <span className="step-num">{step.n}</span>
                    <span className="step-icon">
                      <Icon size={19} strokeWidth={2.2} />
                    </span>
                  </div>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section market-section">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">
                <Sparkles size={14} strokeWidth={2.2} />
                On the marketplace
              </span>
              <h2>A few things worth haggling over.</h2>
              <p>
                Every listing below is live on the demo marketplace. Pick one and
                Haggle will start the conversation for you.
              </p>
            </div>
            <Link href="/marketplace" className="text-link">
              Browse all {totalCount} listings
              <ArrowRight size={16} />
            </Link>
          </div>

          <div className="market-grid">
            {featured.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        </div>
      </section>

      <section className="section guard-section">
        <div className="container">
          <div className="guard-band">
            <div className="guard-copy">
              <span className="eyebrow light">
                <ShieldCheck size={14} strokeWidth={2.2} />
                Built-in guardrails
              </span>
              <h2>
                A tough negotiator that never forgets <em>whose side it is on.</em>
              </h2>
              <p>
                Haggle is polite to sellers and ruthless about your limit. The
                rules below are enforced in code, not left to chance.
              </p>
              <a href="#composer" className="btn btn-cream">
                <Sparkles size={17} />
                Start a mission
              </a>
            </div>

            <div className="guard-list">
              {GUARDRAILS.map((item) => {
                const Icon = item.icon;
                return (
                  <div className="guard-item" key={item.title}>
                    <span className="guard-icon">
                      <Icon size={18} strokeWidth={2.2} />
                    </span>
                    <div>
                      <strong>{item.title}</strong>
                      <span>{item.text}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
