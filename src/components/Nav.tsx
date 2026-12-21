"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Handshake,
  Menu,
  ShoppingBag,
  Tag,
} from "lucide-react";

export default function Nav() {
  const pathname = usePathname() ?? "/";
  const onMarketplace = pathname.startsWith("/marketplace");
  const onMissions = pathname.startsWith("/missions");
  const onSeller = pathname.startsWith("/seller");
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    function handlePointer(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <header className="site-header">
      <div className="nav-shell">
        <Link href="/" className="brand" aria-label="Haggle home">
          <span className="brand-mark">
            <Handshake size={19} strokeWidth={2.3} />
          </span>
          <span className="brand-word">
            haggle<span className="brand-dot">.</span>
          </span>
        </Link>

        <nav className="nav-links" aria-label="Main navigation">
          <Link
            href="/marketplace"
            className={`nav-link ${onMarketplace ? "active" : ""}`}
          >
            Marketplace
          </Link>
          <Link
            href="/missions"
            className={`nav-link ${onMissions ? "active" : ""}`}
          >
            My missions
          </Link>
        </nav>

        <div className="nav-right">
          <span className="demo-pill">
            {onSeller ? "Seller mode" : "Demo marketplace"}
          </span>
          <Link href="/#composer" className="nav-cta">
            Start a mission
            <ArrowUpRight size={15} strokeWidth={2.5} />
          </Link>

          <div className="nav-menu" ref={menuRef}>
            <button
              type="button"
              className={`nav-menu-btn ${open ? "open" : ""}`}
              aria-haspopup="menu"
              aria-expanded={open}
              onClick={() => setOpen((value) => !value)}
            >
              <Menu size={16} strokeWidth={2.5} />
              <span>Menu</span>
              <ChevronDown
                size={14}
                strokeWidth={2.5}
                className={`nav-menu-chevron ${open ? "open" : ""}`}
              />
            </button>

            {open && (
              <div
                className="nav-menu-panel"
                role="menu"
                aria-label="Mode and pages"
              >
                <p className="nav-menu-label">Mode</p>
                <Link
                  href="/"
                  role="menuitemradio"
                  aria-checked={!onSeller}
                  className={`nav-menu-mode ${!onSeller ? "active" : ""}`}
                  onClick={() => setOpen(false)}
                >
                  <span className="nav-menu-icon">
                    <ShoppingBag size={17} strokeWidth={2.2} />
                  </span>
                  <span className="nav-menu-copy">
                    <strong>Demo mode</strong>
                    <small>Haggle buys for you</small>
                  </span>
                  {!onSeller && (
                    <Check size={16} strokeWidth={2.8} className="nav-menu-check" />
                  )}
                </Link>
                <Link
                  href="/seller"
                  role="menuitemradio"
                  aria-checked={onSeller}
                  className={`nav-menu-mode ${onSeller ? "active" : ""}`}
                  onClick={() => setOpen(false)}
                >
                  <span className="nav-menu-icon">
                    <Tag size={17} strokeWidth={2.2} />
                  </span>
                  <span className="nav-menu-copy">
                    <strong>Seller mode</strong>
                    <small>You sell, the AI buys</small>
                  </span>
                  {onSeller && (
                    <Check size={16} strokeWidth={2.8} className="nav-menu-check" />
                  )}
                </Link>

                <div className="nav-menu-sep" role="separator" />

                <p className="nav-menu-label">Pages</p>
                <Link
                  href="/marketplace"
                  role="menuitem"
                  className="nav-menu-link"
                  onClick={() => setOpen(false)}
                >
                  Marketplace
                </Link>
                <Link
                  href="/missions"
                  role="menuitem"
                  className="nav-menu-link"
                  onClick={() => setOpen(false)}
                >
                  My missions
                </Link>
                <Link
                  href="/#how-it-works"
                  role="menuitem"
                  className="nav-menu-link"
                  onClick={() => setOpen(false)}
                >
                  How it works
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
