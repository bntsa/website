"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Options } from "./components/Options";
import { playerId, setPlayerName, suggestName, usePlayerName } from "./net/identity";
import { DEFAULT_CONFIG, type RoomConfig } from "./engine/types";
import styles from "./durak.module.css";

const CODE_RE = /^[A-Za-z0-9]{4,8}$/;

/** The front door: name yourself, then open a table or walk into one. */
export default function Entry() {
  const router = useRouter();
  const storedName = usePlayerName();
  const [name, setName] = useState<string | null>(null);
  const [config, setConfig] = useState<RoomConfig>(DEFAULT_CONFIG);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // `null` means "not edited yet", so the field can follow the stored name
  // until the moment the player types over it.
  const value = name ?? storedName;

  const finalName = () => {
    const chosen = value.trim().slice(0, 18) || suggestName();
    setPlayerName(chosen);
    return chosen;
  };

  async function createParty() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/durak/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pid: playerId(), name: finalName(), config }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "failed");
      const { code: newCode } = (await res.json()) as { code: string };
      router.push(`/durak/room/${newCode}`);
    } catch {
      setError("Could not open a table. Check your connection and try again.");
      setBusy(false);
    }
  }

  function joinParty(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = code.trim().toUpperCase();
    if (!CODE_RE.test(trimmed)) {
      setError("A party code is 5 letters and digits.");
      return;
    }
    finalName();
    router.push(`/durak/room/${trimmed}`);
  }

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <Link href="/" className={styles.brand}>
          bentsa<span>.eu</span>
        </Link>
        <div className={styles.topbarSpacer} />
        <span className={styles.chip}>Open Durak</span>
      </header>

      <main className={styles.entry}>
        <div className={styles.hero}>
          <h1 className={styles.heroTitle}>
            Open <em>Durak</em>
          </h1>
          <div className={styles.vineRule} aria-hidden="true" />
          <p className={styles.heroBlurb}>
            The Russian card game with the hands turned face up. Nobody is guessing
            what you are holding — everyone can see every card, so the only thing
            left to win with is the order you play them in.
          </p>
        </div>

        <div className={styles.entryGrid}>
          <section className={`${styles.panel} ${styles.card2}`}>
            <h2 className={styles.sectionTitle}>Open a table</h2>
            <p className={styles.sectionHint}>
              You get a five-character code to send to your friends. Nobody without
              it can join.
            </p>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Your name</span>
              <input
                className={styles.input}
                value={value}
                maxLength={18}
                placeholder="Player"
                onChange={(e) => setName(e.target.value)}
                autoComplete="nickname"
              />
            </label>

            <Options value={config} onChange={setConfig} />

            <p style={{ marginTop: "1.1rem" }}>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnPrimary}`}
                onClick={createParty}
                disabled={busy}
              >
                {busy ? "Opening…" : "Open the table"}
              </button>
            </p>
          </section>

          <div style={{ display: "grid", gap: "1rem" }}>
            <section className={`${styles.panel} ${styles.card2}`}>
              <h2 className={styles.sectionTitle}>Join a party</h2>
              <p className={styles.sectionHint}>
                Got a code, or a link from a friend? Either works.
              </p>
              <form onSubmit={joinParty}>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Your name</span>
                  <input
                    className={styles.input}
                    value={value}
                    maxLength={18}
                    placeholder="Player"
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="nickname"
                  />
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Party code</span>
                  <div className={styles.joinRow}>
                    <input
                      className={styles.input}
                      value={code}
                      maxLength={8}
                      placeholder="ABCDE"
                      inputMode="text"
                      autoCapitalize="characters"
                      autoCorrect="off"
                      spellCheck={false}
                      onChange={(e) => setCode(e.target.value)}
                    />
                    <button type="submit" className={styles.btn}>
                      Join
                    </button>
                  </div>
                </label>
              </form>
            </section>

            <section className={`${styles.panel} ${styles.card2}`}>
              <h2 className={styles.sectionTitle}>How it goes</h2>
              <ul className={styles.rulesList}>
                <li>
                  <strong>Attack</strong> by putting a card down. The defender must
                  beat it with a higher card of the same suit, or with any trump.
                </li>
                <li>
                  <strong>Throw in</strong> more cards, as long as their rank already
                  shows somewhere on the table.
                </li>
                <li>
                  <strong>Take</strong> the pile if you cannot cover it — and lose your
                  turn to attack.
                </li>
                <li>
                  Refill to six from the stock. When the stock is gone and your hand is
                  empty, you are out. The last player holding cards is the{" "}
                  <strong>durak</strong>.
                </li>
              </ul>
            </section>
          </div>
        </div>

        {error && <p className={styles.error}>{error}</p>}
      </main>
    </div>
  );
}
