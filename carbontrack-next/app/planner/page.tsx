'use client';

/*
 * Net-Zero Transition Hub: its own page, for signed-in users only (it used to be a homepage section).
 * The planner markup is driven by public/js/script.js, so the page loads that script like the homepage.
 */

import { useEffect } from 'react';
import Link from 'next/link';
import Planner from '@/components/Planner';
import { AccountNav, Gate, I, SiteNavLinks, useSignedIn } from '@/components/workspace-ui';
import { useDb } from '@/lib/workspace';
import '../home-ui.css';
import '../team/team-ui.css';
import './planner-ui.css';

export default function PlannerPage() {
  const storeReady = useDb() !== null;
  const signedIn = useSignedIn();

  useEffect(() => {
    const loadScript = (src: string) =>
      new Promise<void>((resolve) => {
        document.querySelector(`script[data-ct-src="${src}"]`)?.remove();
        const script = document.createElement('script');
        script.src = src;
        script.setAttribute('data-ct-src', src);
        script.onload = () => resolve();
        script.onerror = () => resolve();
        document.body.appendChild(script);
      });
    const fireDCL = () => document.dispatchEvent(new Event('DOMContentLoaded', { bubbles: true }));

    loadScript('/js/script.js')
      .then(() => {
        fireDCL();
        return loadScript('/js/chatbot.js');
      })
      .then(fireDCL);

    return () => {
      document.querySelectorAll('script[data-ct-src]').forEach((s) => s.remove());
    };
  }, []);

  return (
    <div className="home-page planner-page">
      <header className="navbar" id="navbar">
        <div className="nav-container">
          <Link href="/#home" className="logo" id="nav-logo">
            <svg className="logo-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 3.5 1 8.5C18.4 18 14.5 20 11 20z"></path>
              <path d="M19 2c-2.26 4.33-5.27 7.14-8 10"></path>
            </svg>
            <span>
              Code<span>2Carbon</span>
            </span>
          </Link>

          <nav className="nav-menu" id="nav-menu">
            <SiteNavLinks current="planner" />
            <AccountNav mobile />
          </nav>

          <div className="nav-actions">
            <AccountNav />
            <button className="hamburger-toggle" id="hamburger-toggle" aria-label="Toggle Menu">
              <span></span>
              <span></span>
              <span></span>
            </button>
          </div>
        </div>
      </header>

      {storeReady && !signedIn && (
        <div className="team-page">
          <Gate
            icon={I.lock}
            title="Sign in to use the planner"
            message="The Net-Zero Transition Hub is available after you sign in."
            action={
              <div className="tm-modal-foot">
                <Link className="tm-btn tm-btn-outline" href="/login?next=/planner">Sign in</Link>
                <Link className="tm-btn tm-btn-primary" href="/signup">Create account</Link>
              </div>
            }
          />
        </div>
      )}

      {/* Stays mounted (script.js wires it once by ID) and is only hidden while signed out. */}
      <div hidden={!signedIn}>
        <Planner />
      </div>

      <div className="toast-container" id="toast-container"></div>
    </div>
  );
}
