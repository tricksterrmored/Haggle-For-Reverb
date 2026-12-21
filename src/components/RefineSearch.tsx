"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Loader2, RefreshCw, Search, SlidersHorizontal } from "lucide-react";
import type { PublicMission } from "@/lib/types";

interface RefineSearchProps {
  missionId: string;
  request: string;
  budget: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRefined: (mission: PublicMission) => void;
}

/**
 * Lets the shopper run the Reverb search again with the same words, a changed
 * request or extra details. The mission id stays the same.
 */
export default function RefineSearch({
  missionId,
  request,
  budget,
  open,
  onOpenChange,
  onRefined,
}: RefineSearchProps) {
  const [want, setWant] = useState(request);
  const [details, setDetails] = useState("");
  const [budgetText, setBudgetText] = useState(String(budget));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setWant(request);
    setBudgetText(String(budget));
    setDetails("");
  }, [request, budget]);

  const changed =
    want.trim() !== request.trim() ||
    details.trim().length > 0 ||
    budgetText.trim() !== String(budget);

  function toggle() {
    setError(null);
    onOpenChange(!open);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const cleanWant = want.trim();
    const cleanDetails = details.trim();
    const amount = Number(budgetText);
    const base = cleanWant.replace(/[.!?]+$/, "");
    const fullRequest = cleanDetails ? `${base}. ${cleanDetails}` : cleanWant;

    if (cleanWant.length < 3) {
      setError("Tell Haggle what to search for.");
      return;
    }
    if (fullRequest.length > 500) {
      setError("Please keep the request and details under 500 characters together.");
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

    setBusy(true);
    try {
      const response = await fetch(`/api/missions/${missionId}/refine`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          request: cleanWant,
          details: cleanDetails,
          budget: Math.round(amount),
        }),
      });
      const data = (await response.json().catch(() => null)) as
        | { mission?: PublicMission; error?: string }
        | null;
      if (!response.ok || !data?.mission) {
        throw new Error(data?.error || "Haggle could not search again. Please try again.");
      }
      setDetails("");
      setError(null);
      onOpenChange(false);
      onRefined(data.mission);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Haggle could not search again. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`refine-search ${open ? "is-open" : ""}`.trim()} aria-label="Search again">
      <button
        type="button"
        className="refine-toggle"
        onClick={toggle}
        aria-expanded={open}
        aria-controls="refine-search-form"
      >
        <span className="refine-toggle-icon">
          <SlidersHorizontal size={16} />
        </span>
        <span className="refine-toggle-text">
          <strong>Not the item you wanted?</strong>
          <small>Search again, change the request or budget, or add more details.</small>
        </span>
        <span className="refine-toggle-action">{open ? "Close" : "Search again"}</span>
      </button>

      {open && (
        <form
          id="refine-search-form"
          className="refine-form"
          onSubmit={handleSubmit}
          noValidate
        >
          <div className="refine-field refine-field-wide">
            <label htmlFor="refine-want" className="field-label">
              What should Haggle search for?
            </label>
            <textarea
              id="refine-want"
              name="refine-want"
              rows={2}
              maxLength={400}
              value={want}
              onChange={(event) => setWant(event.target.value)}
              autoComplete="off"
            />
          </div>

          <div className="refine-row">
            <div className="refine-field refine-field-grow">
              <label htmlFor="refine-details" className="field-label">
                Add more details <span>(optional)</span>
              </label>
              <input
                id="refine-details"
                name="refine-details"
                type="text"
                maxLength={150}
                value={details}
                onChange={(event) => setDetails(event.target.value)}
                placeholder="e.g. made in Mexico, with hard case, left-handed"
                autoComplete="off"
              />
            </div>
            <div className="refine-field refine-field-budget">
              <label htmlFor="refine-budget" className="field-label">
                Max budget
              </label>
              <div className="budget-input-wrap">
                <span aria-hidden="true">$</span>
                <input
                  id="refine-budget"
                  name="refine-budget"
                  type="number"
                  min={5}
                  max={100000}
                  step={1}
                  inputMode="numeric"
                  value={budgetText}
                  onChange={(event) => setBudgetText(event.target.value)}
                />
              </div>
            </div>
          </div>

          <p className="refine-hint">
            Searching again replaces the listings and chats in this mission. Leave
            the details empty to run the same search again.
          </p>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <div className="refine-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={toggle}
              disabled={busy}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? (
                <Loader2 size={16} className="spin" />
              ) : changed ? (
                <Search size={16} />
              ) : (
                <RefreshCw size={16} />
              )}
              {busy
                ? "Searching Reverb…"
                : changed
                  ? "Search with these changes"
                  : "Search again"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
