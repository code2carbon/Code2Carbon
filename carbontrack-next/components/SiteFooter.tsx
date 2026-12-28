'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { canViewTeam, getSession, useDb } from '@/lib/workspace';
import './site-footer.css';

const Svg = ({ children, size = 18 }: { children: ReactNode; size?: number }) => (
  <svg
    viewBox="0 0 24 24"
    width={size}
    height={size}
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

const EXPLORE = [
  { id: 'home', label: 'Home' },
  { id: 'about', label: 'About Platform' },
  { id: 'methodology', label: 'Our Methodology' },
  { id: 'features', label: 'Core Features' },
  { id: 'privacy', label: 'Privacy Governance' },
];

/**
 * Shared site footer.
 * `onHome` makes section links plain in-page anchors; elsewhere they point back to the home page.
 */
export default function SiteFooter({ onHome = false }: { onHome?: boolean }) {
  const db = useDb();
  const session = getSession(db);

  const tools: { href: string; label: string }[] = session
    ? [
        { href: '/calculator', label: 'Footprint Calculator' },
        { href: '/planner', label: 'Reduction Planner' },
        session.active
          ? { href: '/workspace', label: 'Institution Workspace' }
          : { href: '/onboarding', label: 'Register Institute' },
        ...(session.active && canViewTeam(db, session) ? [{ href: '/workspace?tab=team', label: 'Team' }] : []),
        { href: '/profile', label: 'My Profile' },
        ...(session.active ? [{ href: '/access', label: 'My Access' }] : []),
      ]
    : [
        { href: '/login', label: 'Sign In' },
        { href: '/signup', label: 'Create an Account' },
      ];

  const sectionLink = (id: string, label: string) =>
    onHome ? <a href={`#${id}`}>{label}</a> : <Link href={`/#${id}`}>{label}</Link>;

  return (
    <footer className="footer site-footer">
      <div className="container">
        <div className="sf-grid">
          {/* Brand */}
          <div className="sf-brand">
            <Link href="/" className="sf-logo" aria-label="Code2Carbon home">
              <span className="sf-logo-mark">
                <Svg size={20}>
                  <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 3.5 1 8.5C18.4 18 14.5 20 11 20z" />
                  <path d="M19 2c-2.26 4.33-5.27 7.14-8 10" />
                </Svg>
              </span>
              <span>
                Code<span>2Carbon</span>
              </span>
            </Link>
            <p className="sf-quote">&ldquo;Small actions create a greener future.&rdquo;</p>
            <p className="sf-about">
              An academic research portal for campus carbon accounting: Scope 1, 2 &amp; 3 emissions, clean offsets
              and month-wise tracking across your reporting period.
            </p>
            <div className="sf-socials">
              <a href="https://github.com" target="_blank" rel="noopener noreferrer" aria-label="GitHub">
                <Svg>
                  <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22" />
                </Svg>
              </a>
              <a href="https://x.com" target="_blank" rel="noopener noreferrer" aria-label="X (Twitter)">
                <Svg>
                  <path d="M4 4l16 16M20 4 4 20" />
                </Svg>
              </a>
              <a href="mailto:research@code2carbon.org" aria-label="Email">
                <Svg>
                  <rect x="2" y="4" width="20" height="16" rx="2" />
                  <path d="m22 6-10 7L2 6" />
                </Svg>
              </a>
            </div>
          </div>

          {/* Explore */}
          <nav className="sf-col" aria-label="Explore">
            <h4>Explore</h4>
            <ul>
              {EXPLORE.map(({ id, label }) => (
                <li key={id}>{sectionLink(id, label)}</li>
              ))}
            </ul>
          </nav>

          {/* Platform tools (signed in) or account links */}
          <nav className="sf-col" aria-label={session ? 'Platform' : 'Account'}>
            <h4>{session ? 'Platform' : 'Get Started'}</h4>
            <ul>
              {tools.map(({ href, label }) => (
                <li key={href}>
                  <Link href={href}>{label}</Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Contact */}
          <div className="sf-col">
            <h4>Contact &amp; Research</h4>
            <ul className="sf-contact">
              <li>
                <span className="sf-contact-icon">
                  <Svg size={16}>
                    <rect x="2" y="4" width="20" height="16" rx="2" />
                    <path d="m22 6-10 7L2 6" />
                  </Svg>
                </span>
                <a href="mailto:research@code2carbon.org">research@code2carbon.org</a>
              </li>
              <li>
                <span className="sf-contact-icon">
                  <Svg size={16}>
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                    <circle cx="12" cy="10" r="3" />
                  </Svg>
                </span>
                <span>University Research Hub, Campus Green</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="sf-bottom">
          <p>
            &copy; 2026 Code2Carbon. Developed for the Environmental Sciences Research Project. All rights reserved.
          </p>
          <a href="#top" className="sf-top" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
            Back to top
            <Svg size={15}>
              <path d="m18 15-6-6-6 6" />
            </Svg>
          </a>
        </div>
      </div>
    </footer>
  );
}
