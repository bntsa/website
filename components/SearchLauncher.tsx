"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

const SUGGESTIONS = ["Petrov", "Cambridge", "Eötvös", "Moscow", "Kós"];

export default function SearchLauncher() {
  const router = useRouter();
  const [q, setQ] = useState("");

  function go(term: string) {
    const t = term.trim();
    router.push(t ? `/unicomp/results?who=${encodeURIComponent(t)}` : "/unicomp/results");
  }

  return (
    <div className="launcher">
      <form
        className="launcher-form"
        onSubmit={(e) => {
          e.preventDefault();
          go(q);
        }}
        role="search"
      >
        <input
          type="search"
          autoComplete="off"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search contestants and universities"
          aria-label="Search contestants and universities"
        />
        <button type="submit">Search</button>
      </form>
      <p className="launcher-hints">
        <Link href="/unicomp/browse" className="muted launcher-alt">
          …or search the problems →
        </Link>
      </p>
    </div>
  );
}
