"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Footprints,
  Handshake,
  Loader2,
  Plus,
  Radio,
  Search,
  Sparkles,
} from "lucide-react";
import { money, relativeDay } from "@/lib/format";
import type { MissionStatus, MissionSummary } from "@/lib/types";

function StatusPill({
  status,
  practice = false,
}: {
  status: MissionStatus;
  practice?: boolean;
}) {
  const label =
    status === "results_ready"
      ? "Pick listings"
      : status === "negotiating"
      ? "Negotiating"
      : status === "deal_ready"
        ? "Deal ready"
        : status === "purchased"
          ? practice
            ? "Approved"
            : "Purchased"
          : "No deal";
  return (
    <span className={`status-pill status-${status}`}>
      {status === "results_ready" && <Search size={12} />}
      {status === "negotiating" && <span className="live-dot" />}
      {status === "deal_ready" && <Sparkles size={12} />}
      {status === "purchased" && <BadgeCheck size={13} />}
      {label}
    </span>
  );
}

function missionIcon(status: MissionStatus) {
  if (status === "results_ready") return <Search size={22} />;
  if (status === "purchased") return <BadgeCheck size={22} />;
  if (status === "deal_ready") return <Handshake size={22} />;
  if (status === "negotiating") return <Loader2 size={22} className="spin" />;
  return <Footprints size={22} />;
}

export default function MissionsClient() {
  const [missions, setMissions] = useState<MissionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetch("/api/missions", { cache: "no-store" })
      .then(async (response) => {
        const data = (await response.json().catch(() => null)) as
          | { missions?: MissionSummary[]; error?: string }
          | null;
        if (!response.ok || !data?.missions) {
          throw new Error(data?.error || "Could not load your missions.");
        }
        return data.missions;
      })
      .then((list) => {
        if (!active) return;
        setMissions(list);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load your missions.");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  return (
    <div className="page missions-page">
      <div className="container">
        <header className="page-head">
          <div>
            <span className="eyebrow">
              <Handshake size={14} strokeWidth={2.2} />
              Your buying history
            </span>
            <h1>My missions</h1>
            <p>
              Every request you have sent Haggle lives here. Pick up a live
              negotiation, approve a waiting deal, or look back at what you bought.
            </p>
          </div>
          <Link href="/#composer" className="btn btn-primary page-head-cta">
            <Plus size={17} />
            New mission
          </Link>
        </header>

        {loading && (
          <div className="page-loading page-loading-inline">
            <Loader2 size={22} className="spin" />
            Loading your missions…
          </div>
        )}

        {!loading && error && (
          <div className="empty-state panel">
            <span className="empty-icon">
              <Footprints size={24} />
            </span>
            <h2>We could not load your missions.</h2>
            <p>{error}</p>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setReloadKey((key) => key + 1)}
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !error && missions.length === 0 && (
          <div className="empty-state panel missions-empty">
            <span className="empty-icon">
              <Handshake size={26} />
            </span>
            <h2>No missions yet.</h2>
            <p>
              Tell Haggle what you want to buy and what you can spend. It will
              scout the marketplace, negotiate with sellers, and bring you the
              best deal to approve.
            </p>
            <Link href="/#composer" className="btn btn-primary">
              <Sparkles size={17} />
              Start your first mission
            </Link>
          </div>
        )}

        {!loading && !error && missions.length > 0 && (
          <div className="missions-grid">
            {missions.map((mission) => {
              const isReverb = mission.mode === "reverb";
              const isReverbLive = isReverb && !mission.simulated;
              const isPractice = isReverb && mission.simulated === true;
              return (
              <Link
                key={mission.id}
                href={`/missions/${mission.id}`}
                className="mission-card panel"
              >
                <div className="mission-card-top">
                  <span className="mission-card-pills">
                    <StatusPill status={mission.status} practice={isPractice} />
                    {isReverb && (
                      <span className="mode-chip">
                        <Radio size={11} />
                        {isReverbLive ? "Reverb live" : "Reverb practice"}
                      </span>
                    )}
                  </span>
                  <span className="mission-date">{relativeDay(mission.updatedAt)}</span>
                </div>

                <div className="mission-card-main">
                  <span className={`mission-icon mission-icon-${mission.status}`}>
                    {missionIcon(mission.status)}
                  </span>
                  <div>
                    <h2>{mission.item}</h2>
                    {mission.status === "purchased" && mission.bestListingTitle ? (
                      <p className="mission-result">
                        <strong>{mission.bestListingTitle}</strong> from {mission.bestSeller}{" "}
                        for <strong>{money(mission.bestPrice ?? 0)}</strong>
                      </p>
                    ) : mission.status === "deal_ready" && mission.bestListingTitle ? (
                      <p className="mission-result">
                        {isReverbLive ? "Accepted on Reverb" : "Best deal"}:{" "}
                        <strong>{money(mission.bestPrice ?? 0)}</strong> ·{" "}
                        {mission.bestListingTitle} from {mission.bestSeller}
                      </p>
                    ) : mission.status === "results_ready" ? (
                      <p className="mission-result">
                        {mission.matchesCount}{" "}
                        {mission.matchesCount === 1 ? "match" : "matches"} found ·{" "}
                        {mission.picksCount} best{" "}
                        {mission.picksCount === 1 ? "pick" : "picks"} suggested.
                        Approve picks to start negotiation.
                      </p>
                    ) : mission.status === "negotiating" ? (
                      <p className="mission-result">
                        {isReverbLive
                          ? `Live Reverb mission · ${mission.sellerCount} ${
                              mission.sellerCount === 1 ? "seller" : "sellers"
                            } shortlisted.`
                          : isReverb
                            ? `Reverb practice · ${mission.sellerCount} ${
                                mission.sellerCount === 1 ? "seller" : "sellers"
                              } shortlisted.`
                            : `Haggle is still talking to ${mission.sellerCount} ${
                                mission.sellerCount === 1 ? "seller" : "sellers"
                              }…`}
                      </p>
                    ) : mission.matchesCount === 0 ? (
                      <p className="mission-result">
                        {isReverb
                          ? `No Reverb listings matched “${mission.item}”.`
                          : `No listings matched “${mission.item}”.`}
                      </p>
                    ) : (
                      <p className="mission-result">
                        No seller came down to your {money(mission.budget)} budget this time.
                      </p>
                    )}
                  </div>
                </div>

                <div className="mission-stats">
                  <div>
                    <small>Budget</small>
                    <strong>{money(mission.budget)}</strong>
                  </div>
                  <div>
                    <small>
                      {mission.status === "results_ready" ? "Picks" : "Sellers"}
                    </small>
                    <strong>
                      {mission.status === "results_ready"
                        ? mission.picksCount
                        : mission.sellerCount}
                    </strong>
                  </div>
                  <div>
                    <small>
                      {mission.status === "purchased"
                        ? isReverb
                          ? "Approved"
                          : "Paid"
                        : "Best deal"}
                    </small>
                    <strong>
                      {mission.bestPrice !== null ? money(mission.bestPrice) : "—"}
                    </strong>
                  </div>
                  <div>
                    <small>Saved</small>
                    <strong className={mission.saved && mission.saved > 0 ? "positive" : ""}>
                      {mission.saved !== null && mission.saved > 0
                        ? money(mission.saved)
                        : "—"}
                    </strong>
                  </div>
                </div>

                <div className="mission-card-foot">
                  <span>
                    {mission.status === "results_ready"
                      ? "Review matches & approve picks"
                      : mission.status === "negotiating"
                      ? isReverbLive
                        ? "Open live mission"
                        : "Resume negotiation"
                      : mission.status === "deal_ready"
                        ? isReverbLive
                          ? "Complete payment on Reverb"
                          : "Review and approve deal"
                        : mission.status === "purchased"
                          ? isReverb
                            ? "View approved deal"
                            : "View purchase"
                          : "See what happened"}
                  </span>
                  <ArrowRight size={16} />
                </div>
              </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
