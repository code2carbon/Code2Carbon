import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Code2Carbon — Carbon Footprint Emission Assessment Platform",
  description:
    "An advanced data-driven assessment platform to measure, analyze, and optimize carbon footprint emissions. Clean environmental themes, interactive calculator, and sustainability reports.",
  keywords:
    "carbon footprint, carbon emission, sustainability, greenhouse gases, climate change calculator, eco tracker",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/*
          Some browser extensions (Edge form autofill, Bitdefender, password managers) add attributes
          such as fdprocessedid to inputs and buttons before React hydrates, which React reports as a
          hydration mismatch. Strip them as they appear, during page start-up only.
        */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){var A=['fdprocessedid','bis_skin_checked','bis_register','__processed'];var clean=function(el){for(var i=0;i<A.length;i++){if(el.hasAttribute&&el.hasAttribute(A[i]))el.removeAttribute(A[i]);}};var sweep=function(){var sel=A.map(function(a){return '['+a+']';}).join(',');document.querySelectorAll(sel).forEach(clean);};var mo=new MutationObserver(function(list){for(var i=0;i<list.length;i++){var m=list[i];if(m.type==='attributes')clean(m.target);else m.addedNodes.forEach(function(n){if(n.nodeType===1){clean(n);n.querySelectorAll&&n.querySelectorAll(A.map(function(a){return '['+a+']';}).join(',')).forEach(clean);}});}});mo.observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:A});document.addEventListener('DOMContentLoaded',sweep);setTimeout(function(){sweep();mo.disconnect();},10000);})();`,
          }}
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=Sora:wght@400;600;700;800&display=swap"
          rel="stylesheet"
        />
        {/* Load original Code2Carbon styles.css from public */}
        <link rel="stylesheet" href="/styles.css" />
      </head>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
