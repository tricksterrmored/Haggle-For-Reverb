"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Check,
  CheckCircle2,
  Clock,
  Footprints,
  Handshake,
  Info,
  ListFilter,
  Loader2,
  Lock,
  MessageCircle,
  PartyPopper,
  PenLine,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  TriangleAlert,
  Undo2,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  avatarStyle,
  clockTime,
  firstName,
  initials,
  money,
  shortTime,
} from "@/lib/format";
import type {
  ActivityType,
  Message,
  MissionStatus,
  PublicListing,
  PublicMission,
} from "@/lib/types";
import ProductArt from "./ProductArt";
import RefineSearch from "./RefineSearch";

const ACTIVITY_ICONS: Record<ActivityType, LucideIcon> = {
  search: Search,
  filter: ListFilter,
  shortlist: Sparkles,
  outreach: Send,
  offer: MessageCircle,
  deal: Handshake,
  walkaway: Footprints,
  purchase: BadgeCheck,
  withdraw: Undo2,
  info: Info,
};

const ACTIVITY_LABELS: Record<ActivityType, string> = {
  search: "Search",
  filter: "Filter",
  shortlist: "Shortlist",
  outreach: "Outreach",
  offer: "Offer",
  deal: "Deal",
  walkaway: "Walked away",
  purchase: "Purchase",
  withdraw: "Withdraw",
  info: "Note",
};

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function statusLabel(status: MissionStatus, practice = false): string {
  if (status === "results_ready") return "Pick listings";
  if (status === "negotiating") return "Negotiating";
  if (status === "deal_ready") return "Deal ready";
  if (status === "purchased") return practice ? "Approved" : "Purchased";
  return "No deal";
}

function StatusPill({
  status,
  practice = false,
}: {
  status: MissionStatus;
  practice?: boolean;
}) {
  return (
    <span className={`status-pill status-${status}`}>
      {status === "results_ready" && <Search size={12} />}
      {status === "negotiating" && <span className="live-dot" />}
      {status === "deal_ready" && <Sparkles size={12} />}
      {status === "purchased" && <BadgeCheck size={13} />}
      {statusLabel(status, practice)}
    </span>
  );
}

/** Real Reverb photo when it loads; drawn placeholder otherwise. */
function ListingThumb({ listing }: { listing: PublicListing }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    setBroken(false);
  }, [listing.imageUrl]);
  if (listing.imageUrl && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={listing.imageUrl}
        alt=""
        loading="lazy"
        onError={() => setBroken(true)}
      />
    );
  }
  return <ProductArt art={listing.art} tone={listing.tone} />;
}

type StepState = "done" | "active" | "pending" | "muted";

interface StageStep {
  label: string;
  sub: string;
  state: StepState;
}

function buildStages(mission: PublicMission): StageStep[] {
  const hasConvos = mission.conversations.length > 0;
  const purchased = mission.conversations.find(
    (conv) => conv.id === mission.approvedConversationId,
  );
  const deals = mission.conversations.filter((conv) => conv.status === "deal");
  const bestPrice =
    purchased?.agreedPrice ?? deals[0]?.agreedPrice ?? null;

  const resultsReady = mission.status === "results_ready";
  const resultCount = mission.results?.length ?? mission.matchesCount;
  const live = mission.mode === "reverb" && !mission.simulated;
  const practice = mission.mode === "reverb" && mission.simulated === true;
  const lastStep: StageStep = resultsReady
    ? {
        label: "Your approval",
        sub: "Pick up to 4 listings to negotiate",
        state: "active",
      }
    : live
      ? mission.status === "deal_ready"
      ? { label: "Deal accepted", sub: "Pay on Reverb", state: "active" }
      : mission.status === "no_deal"
        ? { label: "No deal", sub: "No accepted offer", state: "muted" }
        : { label: "You confirm", sub: "Binding steps need your OK", state: "pending" }
    : practice
      ? mission.status === "deal_ready"
        ? { label: "Deal ready", sub: "Practice — nothing sent", state: "active" }
        : mission.status === "purchased"
          ? { label: "Deal approved", sub: bestPrice !== null ? money(bestPrice) : "Practice", state: "done" }
          : mission.status === "no_deal"
            ? { label: "No deal", sub: "Nothing above budget", state: "muted" }
            : { label: "Your approval", sub: "Practice chat · no purchase", state: "pending" }
      : mission.status === "deal_ready"
        ? { label: "Deal ready", sub: "Waiting for your OK", state: "active" }
        : mission.status === "purchased"
          ? { label: "Purchased", sub: bestPrice !== null ? money(bestPrice) : "Approved", state: "done" }
          : mission.status === "no_deal"
            ? { label: "No deal", sub: "Nothing above budget", state: "muted" }
            : { label: "Your approval", sub: "Nothing bought without you", state: "pending" };

  return [
    {
      label: "Brief understood",
      sub: `${money(mission.budget)} max budget`,
      state: "done",
    },
    {
      label: hasConvos || resultsReady ? "Matches found" : "No matches",
      sub: resultsReady
        ? `${resultCount} ${resultCount === 1 ? "listing" : "listings"} found · review and pick`
        : hasConvos
          ? `${mission.conversations.length} ${mission.conversations.length === 1 ? "seller" : "sellers"} shortlisted`
          : "Try a new request",
      state: hasConvos || resultsReady ? "done" : "muted",
    },
    {
      label: live ? "Live offers" : "Negotiating",
      sub: resultsReady
        ? "Starts after your OK"
        : hasConvos
          ? live
            ? "You confirm every offer"
            : practice
              ? "Simulated replies · AI"
              : `${mission.conversations.length} in parallel`
          : "No one to message",
      state:
        mission.status === "negotiating"
          ? "active"
          : resultsReady
            ? "pending"
            : hasConvos
              ? "done"
              : "muted",
    },
    lastStep,
  ];
}

function StageTracker({ mission }: { mission: PublicMission }) {
  const stages = buildStages(mission);
  return (
    <div className="mission-stages" aria-label="Mission progress">
      {stages.map((stage, index) => (
        <div className={`stage-step stage-${stage.state}`} key={stage.label}>
          <span className="stage-bubble">
            {stage.state === "done" ? (
              <Check size={14} strokeWidth={3} />
            ) : stage.state === "active" ? (
              mission.status === "negotiating" ? (
                <Loader2 size={14} className="spin" />
              ) : (
                <Sparkles size={14} />
              )
            ) : stage.state === "muted" && index === stages.length - 1 ? (
              <X size={13} />
            ) : (
              <span className="stage-dot" />
            )}
          </span>
          <span className="stage-text">
            <strong>{stage.label}</strong>
            <small>{stage.sub}</small>
          </span>
        </div>
      ))}
    </div>
  );
}

function messageIcon(kind: Message["kind"]): { Icon: LucideIcon; className: string } {
  if (kind === "deal") return { Icon: Handshake, className: "note-deal" };
  if (kind === "walkaway") return { Icon: Footprints, className: "note-walkaway" };
  if (kind === "purchase") return { Icon: BadgeCheck, className: "note-purchase" };
  if (kind === "withdraw") return { Icon: Undo2, className: "note-withdraw" };
  return { Icon: Info, className: "note-system" };
}

interface MissionRoomProps {
  initialMission?: PublicMission;
}

export default function MissionRoom({ initialMission }: MissionRoomProps) {
  const params = useParams<{ id: string }>();
  const rawId = params?.id;
  const missionId = Array.isArray(rawId) ? rawId[0] : (rawId ?? "");

  const [mission, setMission] = useState<PublicMission | null>(initialMission ?? null);
  const [loading, setLoading] = useState(!initialMission);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (!initialMission) return null;
    if (initialMission.status === "purchased") {
      return (
        initialMission.approvedConversationId ??
        initialMission.recommendedConversationId ??
        initialMission.conversations[0]?.id ??
        null
      );
    }
    return (
      initialMission.recommendedConversationId ??
      initialMission.conversations[0]?.id ??
      null
    );
  });
  const [seen, setSeen] = useState<Record<string, number>>(() => {
    if (!initialMission) return {};
    return Object.fromEntries(
      initialMission.conversations.map((conv) => [conv.id, conv.thread.length]),
    );
  });
  const [approveTarget, setApproveTarget] = useState<string | null>(null);
  const [approving, setApproving] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);
  const [tickError, setTickError] = useState<string | null>(null);
  const [tickStalled, setTickStalled] = useState(false);
  const [resumeNonce, setResumeNonce] = useState(0);
  const [liveBusy, setLiveBusy] = useState<
    "sync" | "send" | "counter" | "accept" | "decline" | null
  >(null);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [acceptTarget, setAcceptTarget] = useState<string | null>(null);
  const [reverbConnected, setReverbConnected] = useState<boolean | null>(null);
  const [refineOpen, setRefineOpen] = useState(false);
  const [selectedPicks, setSelectedPicks] = useState<string[]>(() => {
    if (!initialMission || initialMission.status !== "results_ready") return [];
    const available = new Set(
      (initialMission.results ?? []).map((result) => result.listing.id),
    );
    return (initialMission.suggestedIds ?? [])
      .filter((id) => available.has(id))
      .slice(0, 4);
  });
  const [picksError, setPicksError] = useState<string | null>(null);
  const [startingNegotiation, setStartingNegotiation] = useState(false);

  const userSelectedRef = useRef(false);
  const chatBodyRef = useRef<HTMLDivElement | null>(null);
  const missionUpdatedAtRef = useRef<number | null>(initialMission?.updatedAt ?? null);
  const missionStatus = mission?.status;
  const missionMode = mission?.mode;
  const isReverb = missionMode === "reverb";
  const isPractice = isReverb && mission?.simulated === true;
  // "Live" means a token-backed Reverb mission that sends real offers.
  // Reverb missions without a token run as a private practice chat instead.
  const isLive = isReverb && !isPractice;

  useEffect(() => {
    missionUpdatedAtRef.current = mission?.updatedAt ?? null;
  }, [mission?.updatedAt]);

  // Load the mission on mount / route change.
  useEffect(() => {
    if (!missionId) {
      setLoading(false);
      setLoadError("Mission not found.");
      return;
    }
    let active = true;
    setLoading(true);
    setLoadError(null);
    setMission(null);
    setSelectedId(null);
    setSeen({});
    setRefineOpen(false);
    userSelectedRef.current = false;

    fetch(`/api/missions/${missionId}`, { cache: "no-store" })
      .then(async (response) => {
        const data = (await response.json().catch(() => null)) as
          | { mission?: PublicMission; error?: string }
          | null;
        if (!response.ok || !data?.mission) {
          throw new Error(data?.error || "Could not load this mission.");
        }
        return data.mission;
      })
      .then((loaded) => {
        if (!active) return;
        const initialSelection =
          loaded.status === "purchased"
            ? loaded.approvedConversationId ??
              loaded.recommendedConversationId ??
              loaded.conversations[0]?.id ??
              null
            : loaded.recommendedConversationId ??
              loaded.conversations[0]?.id ??
              null;
        setMission(loaded);
        setSelectedId(initialSelection);
        setSeen(
          Object.fromEntries(
            loaded.conversations.map((conv) => [conv.id, conv.thread.length]),
          ),
        );
        setRefineOpen(
          loaded.mode === "reverb" &&
            loaded.status !== "results_ready" &&
            (loaded.conversations.length === 0 || loaded.search?.level === "close"),
        );
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : "Could not load this mission.");
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [missionId]);

  // Start with the 4 best picks selected. The user can change them freely.
  useEffect(() => {
    if (!mission || mission.status !== "results_ready") {
      setStartingNegotiation(false);
      return;
    }
    const available = new Set(
      (mission.results ?? []).map((result) => result.listing.id),
    );
    const suggested = (mission.suggestedIds ?? [])
      .filter((id) => available.has(id))
      .slice(0, 4);
    const automatic =
      suggested.length > 0
        ? suggested
        : (mission.results ?? [])
            .filter((result) => result.suggested)
            .slice(0, 4)
            .map((result) => result.listing.id);
    setSelectedPicks(automatic);
    setPicksError(null);
    setStartingNegotiation(false);
  }, [mission?.id, mission?.status, mission?.updatedAt]);

  // Advance a demo negotiation one round at a time. Live missions sync with Reverb instead.
  useEffect(() => {
    if (!missionId || missionStatus !== "negotiating" || isLive || refineOpen) return;
    let active = true;
    setTickStalled(false);

    const run = async () => {
      let failures = 0;
      while (active) {
        await delay(1200);
        if (!active) return;
        try {
          const response = await fetch(`/api/missions/${missionId}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ since: missionUpdatedAtRef.current }),
          });
          const data = (await response.json().catch(() => null)) as
            | { mission?: PublicMission; error?: string }
            | null;
          if (!response.ok || !data?.mission) {
            throw new Error(data?.error || "Could not run the next round.");
          }
          if (!active) return;
          failures = 0;
          setTickError(null);
          setMission(data.mission);
          if (data.mission.status !== "negotiating") break;
        } catch (err) {
          if (!active) return;
          failures += 1;
          setTickError(
            err instanceof Error ? err.message : "Connection hiccup. Retrying…",
          );
          if (failures >= 4) {
            setTickStalled(true);
            break;
          }
          await delay(1400);
        }
      }
    };

    void run();
    return () => {
      active = false;
    };
  }, [missionId, missionStatus, resumeNonce, isLive, refineOpen]);

  // Check once whether the Reverb token is connected before polling.
  useEffect(() => {
    if (!isLive) return;
    let active = true;
    fetch("/api/reverb/status", { cache: "no-store" })
      .then(async (response) => (await response.json().catch(() => null)) as { connected?: boolean } | null)
      .then((data) => {
        if (active) setReverbConnected(Boolean(data?.connected));
      })
      .catch(() => {
        if (active) setReverbConnected(false);
      });
    return () => {
      active = false;
    };
  }, [isLive]);

  // Poll Reverb for seller replies while a live mission is still negotiating.
  useEffect(() => {
    if (!missionId || missionMode !== "reverb" || reverbConnected !== true) return;
    if (missionStatus !== "negotiating") return;
    let active = true;
    let firstRun = true;
    const run = async () => {
      if (firstRun) {
        firstRun = false;
      } else {
        setSyncing(true);
      }
      try {
        const response = await fetch(`/api/missions/${missionId}/reverb`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "sync" }),
        });
        const data = (await response.json().catch(() => null)) as
          | { mission?: PublicMission; error?: string }
          | null;
        if (!active) return;
        if (!response.ok || !data?.mission) {
          if (response.status === 401) setReverbConnected(false);
          throw new Error(data?.error || "Could not sync with Reverb.");
        }
        setMission(data.mission);
        setLastSyncedAt(Date.now());
        setLiveError(null);
      } catch (err) {
        if (active) {
          setLiveError(err instanceof Error ? err.message : "Could not sync with Reverb.");
        }
      } finally {
        if (active) setSyncing(false);
      }
    };
    void run();
    const timer = window.setInterval(() => {
      void run();
    }, 20_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [missionId, missionMode, missionStatus, reverbConnected]);

  const selected = useMemo(() => {
    if (!mission) return null;
    return (
      mission.conversations.find((conv) => conv.id === selectedId) ??
      mission.conversations[0] ??
      null
    );
  }, [mission, selectedId]);

  // If the user has not picked a thread, steer them to the recommended deal.
  useEffect(() => {
    if (!mission || userSelectedRef.current) return;
    if (mission.status === "deal_ready" && mission.recommendedConversationId) {
      setSelectedId((current) =>
        current === mission.recommendedConversationId
          ? current
          : mission.recommendedConversationId,
      );
    } else if (mission.status === "purchased" && mission.approvedConversationId) {
      setSelectedId((current) =>
        current === mission.approvedConversationId
          ? current
          : mission.approvedConversationId,
      );
    }
  }, [mission]);

  // Mark the open conversation as read.
  useEffect(() => {
    if (!selected) return;
    const count = selected.thread.length;
    setSeen((prev) =>
      prev[selected.id] === count ? prev : { ...prev, [selected.id]: count },
    );
  }, [selected]);

  // Keep the newest message in view inside the chat panel.
  useEffect(() => {
    const element = chatBodyRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [selectedId, selected?.thread.length, missionStatus]);

  // Modal keyboard + scroll handling.
  useEffect(() => {
    if (!approveTarget && !acceptTarget) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !approving && liveBusy !== "accept") {
        setApproveTarget(null);
        setAcceptTarget(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [approveTarget, acceptTarget, approving, liveBusy]);

  function selectConversation(convId: string) {
    userSelectedRef.current = true;
    setSelectedId(convId);
    const conv = mission?.conversations.find((item) => item.id === convId);
    if (conv) {
      setSeen((prev) => ({ ...prev, [convId]: conv.thread.length }));
    }
    if (typeof window !== "undefined" && window.innerWidth <= 840) {
      window.setTimeout(() => {
        document.getElementById("chat-anchor")?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }, 30);
    }
  }

  function openApprove(convId: string) {
    setApproveError(null);
    setApproveTarget(convId);
  }

  async function confirmApprove() {
    if (!approveTarget) return;
    setApproving(true);
    setApproveError(null);
    try {
      const response = await fetch(`/api/missions/${missionId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: approveTarget }),
      });
      const data = (await response.json().catch(() => null)) as
        | { mission?: PublicMission; error?: string }
        | null;
      if (!response.ok || !data?.mission) {
        throw new Error(data?.error || "Could not approve this deal.");
      }
      const approvedId = approveTarget;
      userSelectedRef.current = true;
      setMission(data.mission);
      setSelectedId(approvedId);
      setApproveTarget(null);
    } catch (err) {
      setApproveError(err instanceof Error ? err.message : "Could not approve this deal.");
    } finally {
      setApproving(false);
    }
  }

  async function runLiveAction(
    action: "sync" | "send" | "counter" | "accept" | "decline",
    fallback: string,
    conversationId?: string,
  ) {
    setLiveBusy(action);
    setLiveError(null);
    try {
      const response = await fetch(`/api/missions/${missionId}/reverb`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          conversationId ? { action, conversationId } : { action },
        ),
      });
      const data = (await response.json().catch(() => null)) as
        | { mission?: PublicMission; error?: string }
        | null;
      if (!response.ok || !data?.mission) {
        throw new Error(data?.error || fallback);
      }
      setMission(data.mission);
      setLastSyncedAt(Date.now());
      if (action === "sync") setReverbConnected(true);
      if (action === "accept" && conversationId) {
        userSelectedRef.current = true;
        setSelectedId(conversationId);
        setAcceptTarget(null);
      }
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : fallback);
    } finally {
      setLiveBusy(null);
    }
  }

  function openAccept(convId: string) {
    setLiveError(null);
    setAcceptTarget(convId);
  }

  async function confirmAccept() {
    if (!acceptTarget) return;
    const target = acceptTarget;
    await runLiveAction("accept", "Could not accept this counter.", target);
  }

  function togglePick(listingId: string) {
    setPicksError(null);
    if (selectedPicks.includes(listingId)) {
      setSelectedPicks(selectedPicks.filter((id) => id !== listingId));
    } else if (selectedPicks.length >= 4) {
      setPicksError("You can pick up to 4 listings. Remove one first.");
    } else {
      setSelectedPicks([...selectedPicks, listingId]);
    }
  }

  async function approvePicks() {
    if (!mission || startingNegotiation) return;
    if (selectedPicks.length === 0) {
      setPicksError("Pick at least one listing to negotiate.");
      return;
    }
    setStartingNegotiation(true);
    setPicksError(null);
    try {
      const response = await fetch(`/api/missions/${missionId}/negotiate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingIds: selectedPicks }),
      });
      const data = (await response.json().catch(() => null)) as
        | { mission?: PublicMission; error?: string }
        | null;
      if (!response.ok || !data?.mission) {
        throw new Error(data?.error || "Could not start negotiation.");
      }
      const updated = data.mission;
      userSelectedRef.current = false;
      setMission(updated);
      setSelectedId(
        updated.recommendedConversationId ?? updated.conversations[0]?.id ?? null,
      );
      setSeen(
        Object.fromEntries(
          updated.conversations.map((conv) => [conv.id, conv.thread.length]),
        ),
      );
      setRefineOpen(false);
      setTickError(null);
      setTickStalled(false);
      setLiveError(null);
      setResumeNonce((value) => value + 1);
    } catch (err) {
      setPicksError(
        err instanceof Error ? err.message : "Could not start negotiation.",
      );
    } finally {
      setStartingNegotiation(false);
    }
  }

  function openRefine() {
    setRefineOpen(true);
    if (typeof window !== "undefined") {
      window.setTimeout(() => {
        document.getElementById("refine-search")?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }, 30);
    }
  }

  function handleRefined(updated: PublicMission) {
    userSelectedRef.current = false;
    setMission(updated);
    setSelectedId(
      updated.recommendedConversationId ?? updated.conversations[0]?.id ?? null,
    );
    setSeen(
      Object.fromEntries(
        updated.conversations.map((conv) => [conv.id, conv.thread.length]),
      ),
    );
    setRefineOpen(false);
    setTickError(null);
    setTickStalled(false);
    setLiveError(null);
    setResumeNonce((value) => value + 1);
  }

  if (loading) {
    return (
      <div className="page-loading">
        <Loader2 size={26} className="spin" />
        Opening the negotiation room…
      </div>
    );
  }

  if (loadError || !mission) {
    return (
      <div className="page">
        <div className="container">
          <div className="empty-state panel">
            <span className="empty-icon">
              <Search size={24} />
            </span>
            <h2>We could not open this mission.</h2>
            <p>{loadError ?? "The mission may have been removed."}</p>
            <div className="empty-actions">
              <Link href="/missions" className="btn btn-secondary">
                <ArrowLeft size={16} />
                All missions
              </Link>
              <Link href="/#composer" className="btn btn-primary">
                <Plus size={16} />
                Start a new mission
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const hasConvos = mission.conversations.length > 0;
  const deals = mission.conversations.filter((conv) => conv.status === "deal");
  const recommended =
    mission.conversations.find(
      (conv) => conv.id === mission.recommendedConversationId,
    ) ??
    deals[0] ??
    null;
  const approved =
    mission.status === "purchased"
      ? mission.conversations.find(
          (conv) => conv.id === mission.approvedConversationId,
        ) ?? null
      : null;
  const searchFeedback = mission.search ?? null;
  const resultsBoard = mission.results ?? [];
  const resultsReady =
    isReverb && mission.status === "results_ready" && resultsBoard.length > 0;
  const closeSearch = isReverb && hasConvos && searchFeedback?.level === "close";
  const noExactMatch = (searchFeedback?.exactCount ?? 0) === 0;
  const filterSummary = searchFeedback?.filters ?? null;
  const appliedFilterLabels = filterSummary
    ? [
        filterSummary.category,
        filterSummary.make,
        filterSummary.condition,
        filterSummary.years,
        filterSummary.handedness,
        filterSummary.location,
        filterSummary.price,
        ...(filterSummary.extras ?? []),
        ...(filterSummary.exclude ?? []).map((word) => `No ${word}`),
      ].filter((label): label is string => Boolean(label))
    : [];
  const relaxedFilterLabels = filterSummary?.relaxed ?? [];
  const rankingLabels = filterSummary?.ranking ?? [];
  const pickCount = selectedPicks.length;
  const approvePicksLabel = startingNegotiation
    ? "Starting negotiation…"
    : pickCount === 0
      ? "Approve picks & negotiate"
      : `Approve ${pickCount} ${pickCount === 1 ? "pick" : "picks"} & negotiate`;
  const liveHasSentOffer =
    isLive && mission.conversations.some((conv) => conv.status !== "draft");
  const canRefine =
    isReverb && mission.status !== "purchased" && !liveHasSentOffer;

  const conditionText = mission.brief.condition
    ? `${mission.brief.condition} condition or better`
    : "Any condition";
  const engineText =
    mission.engine === "groq"
      ? `Groq AI${mission.llmModel ? ` · ${mission.llmModel}` : ""}`
      : mission.engine === "baseten"
        ? `Baseten AI${mission.llmModel ? ` · ${mission.llmModel}` : ""}`
        : mission.engine === "selfhosted"
          ? `Self-hosted AI${mission.llmModel ? ` · ${mission.llmModel}` : ""}`
          : "Built-in engine";

  const retryBudget = Math.max(5, Math.round((mission.budget * 1.2) / 5) * 5);
  const retryHref = `/?want=${encodeURIComponent(mission.brief.raw || mission.brief.item)}&budget=${retryBudget}&mode=${isReverb ? "reverb" : "demo"}`;
  const newMissionHref = isReverb ? "/?mode=reverb#composer" : "/#composer";
  const payUrl = mission.conversations.some((conv) => conv.live?.sandbox)
    ? "https://sandbox.reverb.com/my/buying/orders"
    : "https://reverb.com/my/buying/orders";

  const approveConv = approveTarget
    ? mission.conversations.find((conv) => conv.id === approveTarget) ?? null
    : null;
  const acceptConv = acceptTarget
    ? mission.conversations.find((conv) => conv.id === acceptTarget) ?? null
    : null;

  const isNegotiating = mission.status === "negotiating";
  const selectedLiveAction = selected?.live?.recommendedAction ?? null;
  const selectedDraftOffer = selected?.thread.find(
    (message) => message.pending && message.from === "buyer" && message.kind === "offer",
  );
  const selectedCounterAmount =
    selected?.live?.draftCounterAmount ?? selectedDraftOffer?.offer ?? null;

  return (
    <div className="mission-page">
      <div className="mission-top">
        <div>
          <Link href="/missions" className="back-link">
            <ArrowLeft size={15} />
            All missions
          </Link>
          <div className="mission-title-row">
            <h1>{mission.brief.item}</h1>
            <StatusPill status={mission.status} practice={isPractice} />
            {isReverb && (
              <span className="mode-chip">
                <Radio size={11} />
                {isLive ? "Reverb live" : "Reverb practice"}
              </span>
            )}
          </div>
          <p className="mission-sub">
            <span>{money(mission.budget)} budget</span>
            <span className="meta-dot">·</span>
            <span>{conditionText}</span>
            {isReverb && (
              <>
                <span className="meta-dot">·</span>
                <span>Item price in USD; shipping and tax extra</span>
              </>
            )}
            {mission.brief.mustHaves.length > 0 && (
              <>
                <span className="meta-dot">·</span>
                <span>Must have: {mission.brief.mustHaves.join(", ")}</span>
              </>
            )}
          </p>
        </div>
        <div className="mission-top-actions">
          {canRefine && (
            <button type="button" className="btn btn-secondary" onClick={openRefine}>
              <RefreshCw size={16} />
              Search again
            </button>
          )}
          <Link href={newMissionHref} className="btn btn-secondary">
            <Plus size={16} />
            New mission
          </Link>
        </div>
      </div>

      <StageTracker mission={mission} />

      {closeSearch && searchFeedback && (
        <div className="search-feedback" role="status">
          <span className="search-feedback-icon">
            <TriangleAlert size={18} />
          </span>
          <div className="search-feedback-copy">
            <strong>
              {noExactMatch
                ? "These listings are close matches, not exact matches."
                : "Some filters were relaxed to find matches."}
            </strong>
            <span>
              {searchFeedback.note}
              {noExactMatch && searchFeedback.missing.length > 0
                ? ` Missing: ${searchFeedback.missing.join(", ")}.`
                : ""}
            </span>
          </div>
          {canRefine && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={openRefine}
            >
              <RefreshCw size={14} />
              Add details or search again
            </button>
          )}
        </div>
      )}

      {canRefine && (
        <div id="refine-search">
          <RefineSearch
            missionId={mission.id}
            request={mission.request}
            budget={mission.budget}
            open={refineOpen}
            onOpenChange={setRefineOpen}
            onRefined={handleRefined}
          />
        </div>
      )}

      {isPractice && isNegotiating && hasConvos && (
        <div className="live-bar practice-bar">
          <div className="live-bar-copy">
            <Sparkles size={16} />
            <span>
              <strong>Reverb practice.</strong> Real Reverb listings, AI practice
              chat. Seller replies are simulated with AI — nothing is sent to
              Reverb and nothing is bought.
            </span>
          </div>
        </div>
      )}

      {mission.status === "deal_ready" && recommended && isLive && (
        <section className="deal-banner banner-deal banner-live">
          <span className="banner-icon">
            <PartyPopper size={24} />
          </span>
          <div className="banner-copy">
            <span className="banner-eyebrow">Deal accepted on Reverb</span>
            <h2>
              {recommended.listing.title} for{" "}
              <span className="banner-price">
                {money(recommended.agreedPrice ?? 0)}
              </span>
            </h2>
            <p>
              {recommended.listing.sellerName} accepted on Reverb. Reverb created
              an order for you. Pay on Reverb within 24 hours. Shipping and tax
              are extra; Haggle does not take payment.
            </p>
          </div>
          <div className="banner-actions">
            <a
              className="btn btn-cream"
              href={payUrl}
              target="_blank"
              rel="noreferrer"
            >
              <ArrowUpRight size={18} />
              Open Reverb to pay
            </a>
            <span className="banner-note">Payment happens on Reverb, not here</span>
          </div>
        </section>
      )}

      {mission.status === "deal_ready" && recommended && !isLive && (
        <section className="deal-banner banner-deal">
          <span className="banner-icon">
            <PartyPopper size={24} />
          </span>
          <div className="banner-copy">
            <span className="banner-eyebrow">{isPractice ? "Best practice deal" : "Best deal secured"}</span>
            <h2>
              {recommended.listing.title} for{" "}
              <span className="banner-price">
                {money(recommended.agreedPrice ?? 0)}
              </span>
            </h2>
            <p>
              {recommended.listing.sellerName} accepted{" "}
              {money(recommended.agreedPrice ?? 0)} —{" "}
              {money(recommended.askPrice - (recommended.agreedPrice ?? 0))} off
              the asking price. You still have{" "}
              {money(mission.budget - (recommended.agreedPrice ?? 0))} of your
              budget left.
              {deals.length > 1
                ? ` ${deals.length} sellers came in under budget; open any thread to compare before you choose.`
                : ""}
            </p>
          </div>
          <div className="banner-actions">
            <button
              type="button"
              className="btn btn-cream"
              onClick={() => openApprove(recommended.id)}
            >
              <BadgeCheck size={18} />
              {isPractice
                ? `Approve deal for ${money(recommended.agreedPrice ?? 0)}`
                : `Approve & buy for ${money(recommended.agreedPrice ?? 0)}`}
            </button>
            <span className="banner-note">
              {isPractice
                ? "Practice only — nothing is sent to Reverb"
                : "No payment is taken in this demo"}
            </span>
          </div>
        </section>
      )}

      {mission.status === "purchased" && approved && !isLive && (
        <section className="deal-banner banner-purchased">
          <span className="banner-icon">
            <CheckCircle2 size={24} />
          </span>
          <div className="banner-copy">
            <span className="banner-eyebrow">
              {isPractice ? "Practice deal approved" : "Purchase approved"}
            </span>
            <h2>
              {approved.listing.title} for {money(approved.agreedPrice ?? 0)}
            </h2>
            <p>
              {isPractice ? (
                <>
                  From {approved.listing.sellerName} ·{" "}
                  {approved.listing.location}. This was a practice chat on a real
                  Reverb listing. Nothing was sent to Reverb and no payment was
                  made.
                </>
              ) : (
                <>
                  From {approved.listing.sellerName} · pickup near{" "}
                  {approved.listing.location}. Haggle politely withdrew your other
                  conversations. No payment was taken in this demo.
                </>
              )}
            </p>
          </div>
          <div className="banner-actions">
            <Link href={newMissionHref} className="btn btn-secondary">
              <Plus size={16} />
              Start another mission
            </Link>
          </div>
        </section>
      )}

      {isLive && isNegotiating && hasConvos && (
        <div className="live-bar">
          <div className="live-bar-copy">
            <Radio size={16} />
            <span>
              <strong>Reverb live.</strong>{" "}
              {reverbConnected === false
                ? "Read-only preview. AI can scan and draft, but offers need a Reverb token saved in project secrets."
                : syncing
                  ? "Checking Reverb for seller replies…"
                  : lastSyncedAt
                    ? `Synced at ${clockTime(lastSyncedAt)}. You confirm every binding offer, counter and acceptance. Only one active offer at a time.`
                    : "AI drafts every offer. You confirm each binding step. Only one active offer at a time."}
            </span>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm sync-btn"
            onClick={() => void runLiveAction("sync", "Could not check Reverb for replies.")}
            disabled={liveBusy !== null || syncing}
          >
            <RefreshCw
              size={14}
              className={liveBusy === "sync" || syncing ? "spin" : undefined}
            />
            {liveBusy === "sync" || syncing ? "Checking…" : "Check Reverb"}
          </button>
        </div>
      )}

      {liveError && (
        <div className="tick-error" role="alert">
          <span>{liveError}</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setLiveError(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {mission.status === "no_deal" && (
        <section className="deal-banner banner-no-deal">
          <span className="banner-icon">
            {hasConvos ? <Footprints size={24} /> : <Search size={24} />}
          </span>
          <div className="banner-copy">
            <span className="banner-eyebrow">
              {hasConvos
                ? isLive
                  ? "Live negotiations closed"
                  : "Negotiations finished"
                : "No matches"}
            </span>
            <h2>
              {hasConvos
                ? isLive
                  ? "No accepted deal on Reverb this time."
                  : "No deal under budget this time."
                : isReverb
                  ? "No Reverb listings matched that request."
                  : "No listings matched that request."}
            </h2>
            <p>
              {hasConvos
                ? isLive
                  ? "Every live offer was declined, expired, or stayed above your budget. Raising your budget or trying another request usually helps."
                  : `Every seller stayed above Haggle's ${money(mission.budget)} limit for this item. Raising your budget or loosening the condition usually helps.`
                : isReverb
                  ? "Haggle searched live Reverb listings but could not find a fit. Try a broader description, or raise the budget."
                  : "Haggle searched the demo marketplace but could not find a fit. Try a broader description, or browse the board for inspiration."}
            </p>
          </div>
          <div className="banner-actions">
            {isReverb && canRefine ? (
              <button type="button" className="btn btn-primary" onClick={openRefine}>
                <RefreshCw size={16} />
                {hasConvos ? "Search again or add details" : "Adjust this search"}
              </button>
            ) : hasConvos ? (
              <Link href={retryHref} className="btn btn-primary">
                <RefreshCw size={16} />
                {isLive
                  ? `Retry live with ${money(retryBudget)}`
                  : `Retry with ${money(retryBudget)}`}
              </Link>
            ) : (
              <Link href={retryHref} className="btn btn-primary">
                <RefreshCw size={16} />
                Adjust this request
              </Link>
            )}
            {!isReverb && (
              <Link href="/marketplace" className="banner-link">
                Browse the marketplace
                <ArrowRight size={14} />
              </Link>
            )}
          </div>
        </section>
      )}

      {tickError && (
        <div className="tick-error" role="status">
          <span>{tickError}</span>
          {tickStalled && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setTickError(null);
                setTickStalled(false);
                setResumeNonce((value) => value + 1);
              }}
            >
              <RefreshCw size={14} />
              Resume
            </button>
          )}
        </div>
      )}

      <div className="mission-grid">
        {resultsReady ? (
          <section className="panel results-board" aria-label="Reverb matches">
            <div className="panel-head results-head">
              <div>
                <span className="panel-kicker">Matches first</span>
                <h2>
                  {mission.matchesCount === 1
                    ? "1 listing found"
                    : `${mission.matchesCount} listings found`}{" "}
                  — pick up to 4 to negotiate
                </h2>
                {searchFeedback && (
                  <p className="results-sub">
                    {searchFeedback.note}
                    {typeof searchFeedback.totalCount === "number" &&
                    typeof searchFeedback.shownCount === "number" &&
                    searchFeedback.totalCount > searchFeedback.shownCount
                      ? ` Showing the top ${searchFeedback.shownCount} of ${searchFeedback.totalCount} matches.`
                      : ""}
                  </p>
                )}
              </div>
              <span className="count-badge">{mission.matchesCount}</span>
            </div>

            <div className="results-filters">
              {appliedFilterLabels.length > 0 && (
                <div className="chip-row">
                  <span className="chip-label">
                    <ListFilter size={12} />
                    Filters from your words
                  </span>
                  {appliedFilterLabels.map((label) => (
                    <span key={label} className="filter-chip">
                      {label}
                    </span>
                  ))}
                </div>
              )}
              {relaxedFilterLabels.length > 0 && (
                <div className="chip-row">
                  <span className="chip-label warn">
                    <TriangleAlert size={12} />
                    Relaxed for more matches
                  </span>
                  {relaxedFilterLabels.map((label) => (
                    <span key={label} className="filter-chip relaxed">
                      {label}
                    </span>
                  ))}
                </div>
              )}
              {rankingLabels.length > 0 && (
                <div className="chip-row">
                  <span className="chip-label">
                    <Sparkles size={12} />
                    Ranked higher
                  </span>
                  {rankingLabels.map((label) => (
                    <span key={label} className="filter-chip soft">
                      {label}
                    </span>
                  ))}
                </div>
              )}
              {searchFeedback && !searchFeedback.aiUsed && (
                <p className="results-planner-note">
                  The built-in planner read this request because the AI planner
                  was busy. Check the filters above.
                </p>
              )}
            </div>

            <div className="results-grid">
              {resultsBoard.map((result) => {
                const listing = result.listing;
                const picked = selectedPicks.includes(listing.id);
                return (
                  <article
                    key={listing.id}
                    className={`result-card ${picked ? "picked" : ""} ${
                      result.suggested ? "suggested" : ""
                    }`}
                  >
                    <div className="result-media">
                      <ListingThumb listing={listing} />
                      <div className="result-badges">
                        {result.suggested && (
                          <span className="pick-badge">
                            <Sparkles size={11} />
                            Best pick {result.suggestedRank}
                          </span>
                        )}
                        {result.matchNote && (
                          <span className="close-badge">
                            <TriangleAlert size={11} />
                            Close match
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="result-body">
                      <h3 className="result-title">{listing.title}</h3>
                      <div className="result-price-row">
                        <strong>{money(listing.price)}</strong>
                        <span className="result-cond">
                          {listing.reverbCondition ?? listing.condition}
                        </span>
                      </div>
                      <p className="result-seller">
                        <span>{listing.sellerName}</span>
                        <span>·</span>
                        <Star size={11} />
                        <span>{listing.sellerRating.toFixed(1)}</span>
                        {listing.sellerSales > 0 && (
                          <span>({listing.sellerSales} sales)</span>
                        )}
                      </p>
                      <p className="result-reason">
                        <Check size={12} />
                        <span>{result.reason}</span>
                      </p>
                      {result.matchNote && (
                        <p className="result-missing">
                          <TriangleAlert size={12} />
                          <span>{result.matchNote}</span>
                        </p>
                      )}
                    </div>
                    <div className="result-foot">
                      <button
                        type="button"
                        className={`pick-btn ${picked ? "picked" : ""}`}
                        aria-pressed={picked}
                        onClick={() => togglePick(listing.id)}
                      >
                        {picked ? (
                          <Check size={15} strokeWidth={3} />
                        ) : (
                          <Plus size={15} />
                        )}
                        {picked ? "Picked" : "Pick for negotiation"}
                      </button>
                      {listing.url && (
                        <a
                          className="result-link"
                          href={listing.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Reverb
                          <ArrowUpRight size={13} />
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="results-actions">
              <div className="results-actions-copy">
                <strong>
                  {pickCount === 0
                    ? "No listings picked yet"
                    : `${pickCount} of 4 picks selected`}
                </strong>
                <span>
                  {isPractice
                    ? "Nothing is sent to Reverb. AI runs practice chats on the listings you approve."
                    : "Haggle drafts offers for the listings you approve. You confirm every live step."}
                </span>
                {picksError && (
                  <span className="results-error" role="alert">
                    {picksError}
                  </span>
                )}
              </div>
              <div className="results-actions-buttons">
                {canRefine && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    aria-label="Change search"
                    title="Change search"
                    onClick={openRefine}
                  >
                    <RefreshCw size={16} />
                    <span className="btn-wide-label">Change search</span>
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void approvePicks()}
                  disabled={startingNegotiation || pickCount === 0}
                >
                  {startingNegotiation ? (
                    <Loader2 size={16} className="spin" />
                  ) : (
                    <Handshake size={16} />
                  )}
                  {approvePicksLabel}
                </button>
              </div>
            </div>
          </section>
        ) : !hasConvos ? (
          <section className="panel empty-matches">
            <span className="empty-icon">
              <Search size={26} />
            </span>
            <h2>
              {isReverb
                ? "Nothing on Reverb matched that one."
                : "Nothing on the board matched that one."}
            </h2>
            <p>
              Haggle could not find {isReverb ? "a Reverb listing" : "a listing"} close enough to “{mission.brief.item}”
              {mission.brief.condition ? ` in ${mission.brief.condition.toLowerCase()} condition` : ""}.
              {isReverb
                ? " Try a simpler description, raise the budget, or add more details in Search again."
                : " Try a simpler description, raise the budget, or browse the demo marketplace."}
            </p>
            <div className="empty-actions">
              {isReverb && canRefine ? (
                <>
                  <button type="button" className="btn btn-primary" onClick={openRefine}>
                    <RefreshCw size={16} />
                    Search again or add details
                  </button>
                  <Link href={newMissionHref} className="btn btn-secondary">
                    <Plus size={16} />
                    New mission
                  </Link>
                </>
              ) : (
                <>
                  {!isReverb && (
                    <Link href="/marketplace" className="btn btn-primary">
                      Browse marketplace
                    </Link>
                  )}
                  <Link
                    href={newMissionHref}
                    className={isReverb ? "btn btn-primary" : "btn btn-secondary"}
                  >
                    <Plus size={16} />
                    New mission
                  </Link>
                </>
              )}
            </div>
          </section>
        ) : (
          <>
            <aside className="panel threads-panel" aria-label="Seller conversations">
              <div className="panel-head">
                <div>
                  <span className="panel-kicker">Shortlist</span>
                  <h2>{isReverb ? "Reverb sellers" : "Seller conversations"}</h2>
                </div>
                <span className="count-badge">{mission.conversations.length}</span>
              </div>

              <div className="thread-list">
                {mission.conversations.map((conv) => {
                  const isSelected = conv.id === selected?.id;
                  const unseen =
                    !isSelected && conv.thread.length > (seen[conv.id] ?? 0);
                  const price = conv.agreedPrice ?? conv.askPrice;
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      className={`thread-item ${isSelected ? "selected" : ""} thread-status-${conv.status}`}
                      onClick={() => selectConversation(conv.id)}
                      aria-pressed={isSelected}
                    >
                      <span className="thread-thumb">
                        <ProductArt art={conv.listing.art} tone={conv.listing.tone} />
                      </span>
                      <span className="thread-info">
                        <span className="thread-title">{conv.listing.title}</span>
                        <span className="thread-seller">
                          {conv.listing.sellerName} · Asking {money(conv.askPrice)}
                        </span>
                        {conv.matchMissing && conv.matchMissing.length > 0 && (
                          <span className="thread-match">
                            <TriangleAlert size={12} />
                            Close match · missing {conv.matchMissing.join(", ")}
                          </span>
                        )}
                        <span className="thread-state">
                          {conv.status === "draft" && (
                            <>
                              <PenLine size={13} />
                              Draft · offer {money(conv.currentOffer ?? conv.openingOffer)}
                            </>
                          )}
                          {conv.status === "awaiting" && (
                            <>
                              <Clock size={13} />
                              Offer sent · waiting for reply
                            </>
                          )}
                          {conv.status === "countered" && (
                            <>
                              <Tag size={13} />
                              {conv.live?.recommendedAction === "accept"
                                ? `Counter ${money(conv.sellerOffer ?? conv.currentOffer ?? conv.openingOffer)} · ready to accept`
                                : conv.live?.recommendedAction === "decline"
                                  ? `Counter ${money(conv.sellerOffer ?? conv.currentOffer ?? conv.openingOffer)} · above limit`
                                  : `Counter ${money(conv.sellerOffer ?? conv.currentOffer ?? conv.openingOffer)} · reply drafted`}
                            </>
                          )}
                          {conv.status === "active" && (
                            <>
                              <span className="mini-dot active" />
                              Negotiating · offer {money(conv.currentOffer ?? conv.openingOffer)}
                            </>
                          )}
                          {conv.status === "deal" && (
                            <>
                              <CheckCircle2 size={13} />
                              Deal at {money(price)}
                            </>
                          )}
                          {conv.status === "approved" && (
                            <>
                              <BadgeCheck size={13} />
                              Approved at {money(price)}
                            </>
                          )}
                          {conv.status === "walked" && (
                            <>
                              <Footprints size={13} />
                              Walked away
                            </>
                          )}
                          {conv.status === "withdrawn" && (
                            <>
                              <Undo2 size={13} />
                              Withdrawn
                            </>
                          )}
                        </span>
                      </span>
                      {unseen && <span className="unseen-dot" aria-label="New reply" />}
                    </button>
                  );
                })}
              </div>

              <div className="threads-foot">
                {isReverb ? <Radio size={14} /> : <Lock size={14} />}
                {isLive
                  ? "You confirm every binding offer. One active offer at a time."
                  : isPractice
                    ? "Practice chat · replies are simulated · nothing sent to Reverb"
                    : `Haggle never offers more than ${money(mission.budget)}.`}
              </div>
            </aside>

            {selected && (
              <section className="panel chat-panel" id="chat-anchor" aria-label="Conversation">
                <header className="chat-head">
                  <div className="chat-listing">
                    <span className="chat-listing-thumb">
                      <ProductArt art={selected.listing.art} tone={selected.listing.tone} />
                    </span>
                    <div className="chat-listing-info">
                      <span className="panel-kicker">
                        {isReverb
                          ? `${isLive ? "Reverb live" : "Reverb listing"} · ${selected.listing.location}`
                          : `${selected.listing.categoryLabel} · ${selected.listing.location} · ${selected.listing.distance.toFixed(1)} mi`}
                      </span>
                      <h2>{selected.listing.title}</h2>
                      <div className="chat-seller-row">
                        <span
                          className="avatar avatar-xs"
                          style={avatarStyle(selected.listing.sellerName)}
                        >
                          {initials(selected.listing.sellerName)}
                        </span>
                        <span className="seller-name">{selected.listing.sellerName}</span>
                        <span className="rating">
                          <Star size={12} fill="currentColor" strokeWidth={0} />
                          {selected.listing.sellerRating.toFixed(1)} ·{" "}
                          {selected.listing.sellerSales} sales
                        </span>
                        <span className="chat-condition">{selected.listing.condition}</span>
                        {isReverb && selected.listing.url && (
                          <a
                            className="reverb-item-link"
                            href={selected.listing.url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            View on Reverb
                            <ArrowUpRight size={12} />
                          </a>
                        )}
                      </div>
                    </div>
                    <div className="chat-ask">
                      <small>Asking</small>
                      <strong>{money(selected.askPrice)}</strong>
                    </div>
                  </div>
                </header>

                <div className="chat-body" ref={chatBodyRef}>
                  <div className="chat-day">
                    <span>
                      {isLive
                        ? "Reverb live · you confirm every binding step"
                        : isPractice
                          ? "Today · practice chat on a real Reverb listing"
                          : "Today · Haggle opened this negotiation"}
                    </span>
                  </div>

                  {selected.matchNote && (
                    <div className="live-wait-note match-warning">
                      <TriangleAlert size={14} />
                      <span>
                        <strong>Close match.</strong> {selected.matchNote}
                      </span>
                    </div>
                  )}

                  {isLive && selected.status === "draft" && (
                    <div className="live-wait-note">
                      <Info size={14} />
                      <span>
                        Draft only. This offer has not been sent to Reverb yet.
                        Review the message, then send it from the button below.
                      </span>
                    </div>
                  )}
                  {isLive && selected.status === "awaiting" && (
                    <div className="live-wait-note">
                      <Clock size={14} />
                      <span>
                        Offer sent on Reverb. Waiting for the seller. Offers stay
                        open for 24 hours; use Check Reverb to refresh.
                      </span>
                    </div>
                  )}

                  {selected.thread.map((message, index) => {
                    if (message.from === "system") {
                      const { Icon, className } = messageIcon(message.kind);
                      return (
                        <div className={`system-note ${className}`} key={message.id}>
                          <Icon size={14} />
                          <span>{message.text}</span>
                        </div>
                      );
                    }

                    const isBuyer = message.from === "buyer";
                    const previous = selected.thread[index - 1];
                    const showMeta =
                      index === 0 ||
                      !previous ||
                      previous.from !== message.from ||
                      message.at - previous.at > 45_000 ||
                      previous.kind === "system";

                    return (
                      <div
                        key={message.id}
                        className={`msg-row ${isBuyer ? "from-buyer" : "from-seller"} ${
                          showMeta ? "with-meta" : "no-meta"
                        } ${message.pending ? "is-pending" : ""}`}
                      >
                        {!isBuyer &&
                          (showMeta ? (
                            <span
                              className="avatar avatar-sm msg-avatar"
                              style={avatarStyle(selected.listing.sellerName)}
                            >
                              {initials(selected.listing.sellerName)}
                            </span>
                          ) : (
                            <span className="avatar-spacer" />
                          ))}

                        <div className="msg-content">
                          {showMeta && (
                            <div className="msg-meta">
                              <strong>
                                {isBuyer ? "Haggle" : selected.listing.sellerName}
                              </strong>
                              {isBuyer && (
                                <span className="agent-tag">
                                  {message.pending ? "Draft" : "Your agent"}
                                </span>
                              )}
                              <span>{shortTime(message.at)}</span>
                            </div>
                          )}
                          <div
                            className={`msg-bubble ${
                              isBuyer ? "buyer-bubble" : "seller-bubble"
                            } ${message.pending ? "pending-bubble" : ""}`}
                          >
                            <p>{message.text}</p>
                            {message.offer !== undefined && (
                              <span
                                className={`offer-chip ${
                                  isBuyer ? "buyer-offer" : "seller-offer"
                                }`}
                              >
                                {message.kind === "deal" ? (
                                  <Handshake size={13} />
                                ) : (
                                  <Tag size={13} />
                                )}
                                {message.kind === "deal"
                                  ? "Agreed"
                                  : isBuyer
                                    ? "Offer"
                                    : "Counter"}{" "}
                                {money(message.offer)}
                              </span>
                            )}
                            {message.pending && (
                              <span className="pending-tag">Draft · not sent</span>
                            )}
                          </div>
                        </div>

                        {isBuyer &&
                          (showMeta ? (
                            <span className="avatar avatar-sm msg-avatar buyer-avatar">
                              <Sparkles size={14} />
                            </span>
                          ) : (
                            <span className="avatar-spacer" />
                          ))}
                      </div>
                    );
                  })}

                  {!isLive && isNegotiating && selected.status === "active" && (
                    <div className="typing-row">
                      <span
                        className="avatar avatar-sm"
                        style={avatarStyle(selected.listing.sellerName)}
                      >
                        {initials(selected.listing.sellerName)}
                      </span>
                      <span className="typing-bubble" aria-label="Seller is typing">
                        <span />
                        <span />
                        <span />
                      </span>
                      <small>{firstName(selected.listing.sellerName)} is typing…</small>
                    </div>
                  )}
                </div>

                {!isLive && selected.status === "approved" && (
                  <div className="chat-foot approved-foot">
                    <div className="chat-foot-info">
                      <BadgeCheck size={17} />
                      <span>
                        <strong>
                          {isPractice
                            ? `Practice deal approved at ${money(selected.agreedPrice ?? selected.askPrice)}.`
                            : `Purchase approved at ${money(selected.agreedPrice ?? selected.askPrice)}.`}
                        </strong>{" "}
                        {isPractice
                          ? "Nothing was sent to Reverb and no payment was made."
                          : `Pickup near ${selected.listing.location} with ${selected.listing.sellerName}.`}
                      </span>
                    </div>
                  </div>
                )}

                {isLive && mission.status === "deal_ready" && selected.status === "deal" && (
                  <div className="chat-foot deal-foot live-deal-foot">
                    <div className="chat-foot-info">
                      <Handshake size={17} />
                      <span>
                        <strong>
                          Accepted at {money(selected.agreedPrice ?? selected.askPrice)} on Reverb.
                        </strong>{" "}
                        Pay on Reverb within 24 hours. Shipping and tax are extra.
                      </span>
                    </div>
                    <a
                      className="btn btn-primary btn-sm"
                      href={payUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open Reverb to pay
                      <ArrowUpRight size={15} />
                    </a>
                  </div>
                )}

                {!isLive && selected.status === "deal" && mission.status === "deal_ready" && (
                  <div className="chat-foot deal-foot">
                    <div className="chat-foot-info">
                      <Handshake size={17} />
                      <span>
                        <strong>
                          Deal at {money(selected.agreedPrice ?? selected.askPrice)}
                        </strong>{" "}
                        · {money(selected.askPrice - (selected.agreedPrice ?? selected.askPrice))}{" "}
                        below asking
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => openApprove(selected.id)}
                    >
                      <BadgeCheck size={16} />
                      {isPractice ? "Approve deal" : "Approve & buy"}
                    </button>
                  </div>
                )}

                {!isLive && selected.status === "deal" && mission.status === "negotiating" && (
                  <div className="chat-foot deal-foot">
                    <div className="chat-foot-info">
                      <Loader2 size={16} className="spin" />
                      <span>
                        <strong>
                          Deal at {money(selected.agreedPrice ?? selected.askPrice)}.
                        </strong>{" "}
                        Finishing the other conversations before you choose.
                      </span>
                    </div>
                  </div>
                )}

                {!isLive && selected.status === "active" && mission.status === "negotiating" && (
                  <div className="chat-foot">
                    <div className="chat-foot-info">
                      <Lock size={15} />
                      <span>
                        {isPractice
                          ? `Haggle is running this practice chat. Offers stay at or below ${money(mission.budget)} — nothing is sent to Reverb.`
                          : `Haggle is handling this chat. Offers stay at or below ${money(mission.budget)} — you approve any deal first.`}
                      </span>
                    </div>
                  </div>
                )}

                {isLive && mission.status === "negotiating" && selected.status === "draft" && (
                  <div className="chat-foot live-foot">
                    <div className="chat-foot-info">
                      <Lock size={15} />
                      <span>
                        <strong>
                          Draft offer of {money(selected.currentOffer ?? selected.openingOffer)} — not sent yet.
                        </strong>{" "}
                        Sending is binding if {selected.listing.sellerName} accepts.
                        You can have only one active offer at a time.
                      </span>
                    </div>
                    <div className="live-action-stack">
                      <div className="live-actions">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() =>
                            void runLiveAction("send", "Could not send this offer.", selected.id)
                          }
                          disabled={liveBusy !== null}
                        >
                          {liveBusy === "send" ? (
                            <Loader2 size={15} className="spin" />
                          ) : (
                            <Send size={15} />
                          )}
                          {liveBusy === "send"
                            ? "Sending…"
                            : `Send offer ${money(selected.currentOffer ?? selected.openingOffer)}`}
                        </button>
                      </div>
                      <span className="live-foot-note">
                        Binding if accepted · no payment taken here
                      </span>
                    </div>
                  </div>
                )}

                {isLive && mission.status === "negotiating" && selected.status === "awaiting" && (
                  <div className="chat-foot live-foot">
                    <div className="chat-foot-info">
                      {syncing ? <Loader2 size={16} className="spin" /> : <Clock size={16} />}
                      <span>
                        <strong>
                          Offer of {money(selected.currentOffer ?? selected.openingOffer)} sent on Reverb.
                        </strong>{" "}
                        Waiting for {selected.listing.sellerName}. Offers expire after 24 hours.
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => void runLiveAction("sync", "Could not check Reverb for replies.")}
                      disabled={liveBusy !== null || syncing}
                    >
                      <RefreshCw
                        size={14}
                        className={liveBusy === "sync" || syncing ? "spin" : undefined}
                      />
                      {liveBusy === "sync" || syncing ? "Checking…" : "Check Reverb"}
                    </button>
                  </div>
                )}

                {isLive && mission.status === "negotiating" && selected.status === "countered" && (
                  <div className="chat-foot live-foot live-counter-foot">
                    <div className="chat-foot-info">
                      <Tag size={16} />
                      <span>
                        {selected.sellerOffer != null && (
                          <>
                            <strong>
                              {selected.listing.sellerName} countered at {money(selected.sellerOffer)}.
                            </strong>{" "}
                          </>
                        )}
                        {selectedLiveAction === "accept"
                          ? "It is within your target. Accept on Reverb or decline."
                          : selectedLiveAction === "decline"
                            ? `It is above Haggle's limit of ${money(Math.min(selected.ceilingPrice, mission.budget))}. Decline it on Reverb.`
                            : selectedCounterAmount != null
                              ? `Haggle drafted a counter of ${money(selectedCounterAmount)}. Send it, accept, or decline.`
                              : "Choose how to answer on Reverb."}
                      </span>
                    </div>
                    <div className="live-action-stack">
                      <div className="live-actions">
                        {selectedLiveAction === "accept" && selected.sellerOffer != null && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => openAccept(selected.id)}
                            disabled={liveBusy !== null}
                          >
                            <Handshake size={15} />
                            Accept {money(selected.sellerOffer)}
                          </button>
                        )}
                        {selectedLiveAction === "counter" &&
                          selectedCounterAmount != null &&
                          selectedDraftOffer && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() =>
                                void runLiveAction("counter", "Could not send this counter.", selected.id)
                              }
                              disabled={liveBusy !== null}
                            >
                              {liveBusy === "counter" ? (
                                <Loader2 size={15} className="spin" />
                              ) : (
                                <Send size={15} />
                              )}
                              {liveBusy === "counter"
                                ? "Sending…"
                                : `Send counter ${money(selectedCounterAmount)}`}
                            </button>
                          )}
                        {selectedLiveAction === "counter" &&
                          selected.sellerOffer != null &&
                          selected.sellerOffer <= mission.budget && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openAccept(selected.id)}
                              disabled={liveBusy !== null}
                            >
                              Accept {money(selected.sellerOffer)}
                            </button>
                          )}
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            void runLiveAction("decline", "Could not decline this offer.", selected.id)
                          }
                          disabled={liveBusy !== null}
                        >
                          {liveBusy === "decline" ? (
                            <Loader2 size={15} className="spin" />
                          ) : (
                            <X size={15} />
                          )}
                          {liveBusy === "decline" ? "Declining…" : "Decline offer"}
                        </button>
                      </div>
                      <span className="live-foot-note">
                        Binding on Reverb · you confirm
                      </span>
                    </div>
                  </div>
                )}

                {!isLive && selected.status === "walked" && (
                  <div className="chat-foot">
                    <div className="chat-foot-info">
                      <Footprints size={16} />
                      <span>
                        <strong>Haggle walked away.</strong> The seller&apos;s lowest
                        price was above this item&apos;s limit.
                      </span>
                    </div>
                    {mission.status === "deal_ready" &&
                      mission.recommendedConversationId &&
                      mission.recommendedConversationId !== selected.id && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => selectConversation(mission.recommendedConversationId as string)}
                        >
                          See best deal
                          <ArrowRight size={15} />
                        </button>
                      )}
                    {mission.status === "purchased" &&
                      mission.approvedConversationId &&
                      mission.approvedConversationId !== selected.id && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => selectConversation(mission.approvedConversationId as string)}
                        >
                          View approved deal
                          <ArrowRight size={15} />
                        </button>
                      )}
                  </div>
                )}

                {!isLive && selected.status === "withdrawn" && (
                  <div className="chat-foot">
                    <div className="chat-foot-info">
                      <Undo2 size={16} />
                      <span>
                        <strong>Withdrawn.</strong> You chose another deal, so Haggle
                        politely closed this chat.
                      </span>
                    </div>
                    {mission.approvedConversationId && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => selectConversation(mission.approvedConversationId as string)}
                      >
                        View approved deal
                        <ArrowRight size={15} />
                      </button>
                    )}
                  </div>
                )}

                {isLive && selected.status === "walked" && (
                  <div className="chat-foot">
                    <div className="chat-foot-info">
                      <Footprints size={16} />
                      <span>
                        <strong>Closed on Reverb.</strong>{" "}
                        {selected.live?.reverbState === "declined"
                          ? "The offer was declined."
                          : selected.live?.reverbState === "expired"
                            ? "The offer expired after 24 hours."
                            : "There is no active offer for this listing."}{" "}
                        No payment was made.
                      </span>
                    </div>
                    {mission.status === "deal_ready" &&
                      mission.recommendedConversationId &&
                      mission.recommendedConversationId !== selected.id && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => selectConversation(mission.recommendedConversationId as string)}
                        >
                          See accepted deal
                          <ArrowRight size={15} />
                        </button>
                      )}
                  </div>
                )}

                {isLive && selected.status === "withdrawn" && (
                  <div className="chat-foot">
                    <div className="chat-foot-info">
                      <Undo2 size={16} />
                      <span>
                        <strong>Closed.</strong> Another seller accepted your offer on
                        Reverb, so this draft was not sent.
                      </span>
                    </div>
                    {mission.recommendedConversationId &&
                      mission.recommendedConversationId !== selected.id && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => selectConversation(mission.recommendedConversationId as string)}
                        >
                          View accepted deal
                          <ArrowRight size={15} />
                        </button>
                      )}
                  </div>
                )}
              </section>
            )}
          </>
        )}

        <aside className="side-column">
          <section className="panel activity-panel" aria-label="Agent activity">
            <div className="panel-head">
              <div>
                <span className="panel-kicker">Live log</span>
                <h2>Agent activity</h2>
              </div>
              {isNegotiating ? (
                <span className="live-pill">
                  <span className="live-dot" />
                  Live
                </span>
              ) : (
                <span className="done-pill">
                  <Check size={12} strokeWidth={3} />
                  Done
                </span>
              )}
            </div>

            <div className="activity-list">
              {[...mission.activity].reverse().map((event, index) => {
                const Icon = ACTIVITY_ICONS[event.type] ?? Info;
                return (
                  <div
                    key={event.id}
                    className={`activity-item type-${event.type} ${index === 0 ? "latest" : ""}`}
                  >
                    <span className="activity-icon" title={ACTIVITY_LABELS[event.type]}>
                      <Icon size={14} strokeWidth={2.3} />
                    </span>
                    <div className="activity-body">
                      <p className="activity-text">{event.text}</p>
                      <span className="activity-time">{clockTime(event.at)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="panel brief-panel" aria-label="Your brief">
            <div className="panel-head">
              <div>
                <span className="panel-kicker">Guardrails</span>
                <h2>Your brief</h2>
              </div>
              <ShieldCheck size={19} aria-hidden="true" />
            </div>
            <dl className="brief-list">
              <div>
                <dt>Item</dt>
                <dd>{mission.brief.item}</dd>
              </div>
              <div>
                <dt>Max budget</dt>
                <dd>
                  {money(mission.budget)}
                  <span className="brief-note">Never exceeded</span>
                </dd>
              </div>
              <div>
                <dt>Condition</dt>
                <dd>{conditionText}</dd>
              </div>
              {mission.brief.mustHaves.length > 0 && (
                <div>
                  <dt>Must-haves</dt>
                  <dd>{mission.brief.mustHaves.join(", ")}</dd>
                </div>
              )}
              {isReverb && (
                <div>
                  <dt>Source</dt>
                  <dd>
                    {isLive ? "Reverb live" : "Reverb practice"}
                    <span className="brief-note">
                      {isLive ? "Real sellers" : "Simulated chat"}
                    </span>
                  </dd>
                </div>
              )}
              {isReverb && searchFeedback && (
                <div>
                  <dt>Search used</dt>
                  <dd>
                    “{searchFeedback.query || mission.brief.item}”
                    <span className="brief-note">
                      {searchFeedback.exactCount > 0
                        ? `${searchFeedback.exactCount} exact ${
                            searchFeedback.exactCount === 1 ? "match" : "matches"
                          }${
                            (searchFeedback.filters?.relaxed?.length ?? 0) > 0
                              ? " · some filters relaxed"
                              : ""
                          }`
                        : searchFeedback.level === "close"
                          ? "Close matches only"
                          : "No matches"}
                    </span>
                  </dd>
                </div>
              )}
              <div>
                <dt>Negotiator</dt>
                <dd>{engineText}</dd>
              </div>
            </dl>
            <p className="brief-foot">
              {isReverb ? <ShieldCheck size={13} /> : <Lock size={13} />}
              {isLive
                ? "Offers are checked in code. Every binding step needs your OK."
                : isPractice
                  ? "Practice chat: offers stay at or below your budget. Nothing is sent to Reverb."
                  : "Offers, counters and walk-away limits are enforced in code."}
            </p>
          </section>
        </aside>
      </div>

      {approveConv && !isLive && (
        <div
          className="modal-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !approving) {
              setApproveTarget(null);
            }
          }}
        >
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="approve-title"
          >
            <button
              type="button"
              className="modal-close"
              onClick={() => setApproveTarget(null)}
              disabled={approving}
              aria-label="Close"
            >
              <X size={18} />
            </button>

            <span className="modal-eyebrow">
              <ShieldCheck size={14} />
              {isPractice ? "Finish this practice round" : "Confirm your purchase"}
            </span>
            <h2 id="approve-title">
              {isPractice ? "Approve this practice deal?" : "Approve this deal?"}
            </h2>

            <div className="modal-listing">
              <span className="modal-thumb">
                <ProductArt art={approveConv.listing.art} tone={approveConv.listing.tone} />
              </span>
              <div>
                <strong>{approveConv.listing.title}</strong>
                <span>
                  {approveConv.listing.condition} · {approveConv.listing.location} ·{" "}
                  {approveConv.listing.sellerName}
                </span>
              </div>
            </div>

            <div className="modal-price-row">
              <div>
                <small>Agreed price</small>
                <strong>{money(approveConv.agreedPrice ?? approveConv.askPrice)}</strong>
              </div>
              <div className="modal-savings">
                <small>You save</small>
                <span>
                  {money(
                    approveConv.askPrice -
                      (approveConv.agreedPrice ?? approveConv.askPrice),
                  )}{" "}
                  vs. asking
                </span>
              </div>
            </div>

            <div className="modal-details">
              <div>
                <Check size={15} />
                Within your {money(mission.budget)} max budget
              </div>
              <div>
                <Check size={15} />
                Haggle will politely withdraw your other conversations
              </div>
              <div>
                <Info size={15} />
                {isPractice
                  ? "Practice only: no payment is taken and nothing is sent to Reverb"
                  : "Demo only: no payment is taken and no real seller is contacted"}
              </div>
            </div>

            {approveError && (
              <p className="form-error" role="alert">
                {approveError}
              </p>
            )}

            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setApproveTarget(null)}
                disabled={approving}
              >
                Not yet
              </button>
              <button
                type="button"
                className="btn btn-primary btn-wide"
                onClick={confirmApprove}
                disabled={approving}
              >
                {approving ? (
                  <>
                    <Loader2 size={17} className="spin" />
                    Approving…
                  </>
                ) : (
                  <>
                    <BadgeCheck size={18} />
                    {isPractice
                      ? `Approve ${money(approveConv.agreedPrice ?? approveConv.askPrice)} deal`
                      : `Approve ${money(approveConv.agreedPrice ?? approveConv.askPrice)} purchase`}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {acceptConv && isLive && (
        <div
          className="modal-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && liveBusy !== "accept") {
              setAcceptTarget(null);
            }
          }}
        >
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="accept-title"
          >
            <button
              type="button"
              className="modal-close"
              onClick={() => setAcceptTarget(null)}
              disabled={liveBusy === "accept"}
              aria-label="Close"
            >
              <X size={18} />
            </button>

            <span className="modal-eyebrow">
              <ShieldCheck size={14} />
              Binding step on Reverb
            </span>
            <h2 id="accept-title">Accept this counter?</h2>

            <div className="modal-listing">
              <span className="modal-thumb">
                <ProductArt art={acceptConv.listing.art} tone={acceptConv.listing.tone} />
              </span>
              <div>
                <strong>{acceptConv.listing.title}</strong>
                <span>
                  {acceptConv.listing.sellerName}
                  {acceptConv.listing.location ? ` · ${acceptConv.listing.location}` : ""}
                </span>
              </div>
            </div>

            <div className="modal-price-row">
              <div>
                <small>Seller&apos;s counter</small>
                <strong>{money(acceptConv.sellerOffer ?? acceptConv.agreedPrice ?? 0)}</strong>
              </div>
              {acceptConv.askPrice > (acceptConv.sellerOffer ?? 0) && (
                <div className="modal-savings">
                  <small>Below asking</small>
                  <span>{money(acceptConv.askPrice - (acceptConv.sellerOffer ?? 0))} off</span>
                </div>
              )}
            </div>

            <div className="modal-details">
              <div>
                <Check size={15} />
                Within your {money(mission.budget)} max budget
              </div>
              <div>
                <Check size={15} />
                Reverb creates an order. You pay the seller on Reverb, not here.
              </div>
              <div>
                <Info size={15} />
                Payment is due within 24 hours. Shipping and tax are extra.
              </div>
            </div>

            {liveError && (
              <p className="form-error" role="alert">
                {liveError}
              </p>
            )}

            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setAcceptTarget(null)}
                disabled={liveBusy === "accept"}
              >
                Not yet
              </button>
              <button
                type="button"
                className="btn btn-primary btn-wide"
                onClick={() => void confirmAccept()}
                disabled={liveBusy === "accept"}
              >
                {liveBusy === "accept" ? (
                  <>
                    <Loader2 size={17} className="spin" />
                    Accepting…
                  </>
                ) : (
                  <>
                    <Handshake size={18} />
                    Accept {money(acceptConv.sellerOffer ?? 0)} on Reverb
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
