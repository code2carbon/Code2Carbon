import Link from 'next/link';

/** Code2Carbon wordmark linking home, as used on the auth cards. */
export default function LeafLogo() {
  return (
    <Link href="/" className="logo">
      <svg className="logo-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 3.5 1 8.5C18.4 18 14.5 20 11 20z" />
        <path d="M19 2c-2.26 4.33-5.27 7.14-8 10" />
      </svg>
      <span>
        Code<span>2Carbon</span>
      </span>
    </Link>
  );
}
