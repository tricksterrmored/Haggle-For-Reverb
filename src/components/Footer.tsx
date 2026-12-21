import Link from "next/link";
import { Handshake } from "lucide-react";

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-shell">
        <div className="footer-brand">
          <span className="brand-mark brand-mark-sm">
            <Handshake size={16} strokeWidth={2.3} />
          </span>
          <div>
            <strong>haggle.</strong>
            <p>
              An AI buying agent. Demo listings and sellers are simulated.
              Reverb practice missions use real Reverb listings with an AI
              practice chat — nothing is sent to Reverb.
            </p>
          </div>
        </div>
        <nav className="footer-links" aria-label="Footer navigation">
          <Link href="/marketplace">Marketplace</Link>
          <Link href="/missions">My missions</Link>
          <Link href="/seller">Seller mode</Link>
          <Link href="/#how-it-works">How it works</Link>
        </nav>
      </div>
    </footer>
  );
}
