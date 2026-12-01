"use client";

import type { DeckSize } from "../engine/cards";
import { maxPlayersFor } from "../engine/reducer";
import type { AttackCap, RoomConfig, ThrowInRule } from "../engine/types";
import styles from "../durak.module.css";

interface Props {
  value: RoomConfig;
  onChange: (next: RoomConfig) => void;
  /** Non-hosts see the settings but cannot move them. */
  disabled?: boolean;
  /** Seated players, so deck sizes that cannot deal to everyone grey out. */
  seated?: number;
}

const DECK_SIZES: { value: DeckSize; label: string }[] = [
  { value: 20, label: "20" },
  { value: 24, label: "24" },
  { value: 36, label: "36" },
  { value: 52, label: "52" },
];

const THROW_IN: { value: ThrowInRule; label: string; note: string }[] = [
  { value: "attacker", label: "Attacker", note: "Only the player who opened the attack may add cards." },
  { value: "neighbours", label: "Neighbours", note: "The attacker and the player sitting after the defender may add cards." },
  { value: "all", label: "Everyone", note: "Anyone still in the game may pile on." },
];

const CAPS: { value: AttackCap; label: string }[] = [
  { value: 4, label: "4" },
  { value: 5, label: "5" },
  { value: 6, label: "6" },
  { value: 8, label: "8" },
  { value: "hand", label: "No cap" },
];

const TIMERS: { value: number; label: string }[] = [
  { value: 0, label: "Off" },
  { value: 15, label: "15s" },
  { value: 30, label: "30s" },
  { value: 60, label: "60s" },
  { value: 120, label: "2m" },
];

function Segmented<T extends string | number>({
  name,
  options,
  value,
  onPick,
  disabled,
  isDisabled,
}: {
  name: string;
  options: { value: T; label: string }[];
  value: T;
  onPick: (v: T) => void;
  disabled?: boolean;
  isDisabled?: (v: T) => boolean;
}) {
  return (
    <div className={styles.segmented} role="group" aria-label={name}>
      {options.map((opt) => {
        const off = disabled || isDisabled?.(opt.value) === true;
        const on = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            className={`${styles.segment} ${on ? styles.segmentOn : ""}`}
            aria-pressed={on}
            disabled={off && !on}
            onClick={() => onPick(opt.value)}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

function Toggle({
  label,
  note,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  note: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className={`${styles.toggle} ${checked ? styles.toggleOn : ""}`}>
      <input
        type="checkbox"
        className={styles.srOnly}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className={styles.toggleBox} aria-hidden="true" />
      <span className={styles.toggleText}>
        <span className={styles.toggleLabel}>{label}</span>
        <span className={styles.optionNote}>{note}</span>
      </span>
    </label>
  );
}

/** The party settings, shared by the create form and the room's lobby. */
export function Options({ value, onChange, disabled, seated = 0 }: Props) {
  const set = <K extends keyof RoomConfig>(key: K, v: RoomConfig[K]) =>
    onChange({ ...value, [key]: v });

  const seats = maxPlayersFor(value.deckSize);

  return (
    <div className={styles.options}>
      <div className={styles.optionRow}>
        <div className={styles.optionHead}>
          <span className={styles.optionName}>Deck</span>
          <span className={styles.optionNote}>
            {value.deckSize === 20
              ? "10 to ace"
              : value.deckSize === 24
                ? "9 to ace"
                : value.deckSize === 36
                  ? "6 to ace"
                  : "2 to ace"}{" "}
            · seats {seats}
          </span>
        </div>
        <Segmented
          name="Deck size"
          options={DECK_SIZES}
          value={value.deckSize}
          onPick={(v) => set("deckSize", v)}
          disabled={disabled}
          isDisabled={(v) => seated > maxPlayersFor(v)}
        />
      </div>

      <div className={styles.optionRow}>
        <div className={styles.optionHead}>
          <span className={styles.optionName}>Throw-ins</span>
        </div>
        <Segmented
          name="Throw-in rule"
          options={THROW_IN}
          value={value.throwIn}
          onPick={(v) => set("throwIn", v)}
          disabled={disabled}
        />
        <span className={styles.optionNote}>
          {THROW_IN.find((r) => r.value === value.throwIn)?.note}
        </span>
      </div>

      <div className={styles.optionRow}>
        <div className={styles.optionHead}>
          <span className={styles.optionName}>Cards per attack</span>
        </div>
        <Segmented
          name="Maximum attack size"
          options={CAPS}
          value={value.attackCap}
          onPick={(v) => set("attackCap", v)}
          disabled={disabled}
        />
        <span className={styles.optionNote}>
          A bout never grows past what the defender was holding when it began.
        </span>
      </div>

      <div className={styles.optionRow}>
        <div className={styles.optionHead}>
          <span className={styles.optionName}>Time per move</span>
        </div>
        <Segmented
          name="Seconds per move"
          options={TIMERS}
          value={value.moveSeconds}
          onPick={(v) => set("moveSeconds", v)}
          disabled={disabled}
        />
        <span className={styles.optionNote}>
          Run out of time and the defender takes, or the attack is closed.
        </span>
      </div>

      <Toggle
        label="Show the draw pile"
        note="Turn the stock face up so everybody can read the order of the cards to come."
        checked={value.openDeck}
        onChange={(v) => set("openDeck", v)}
        disabled={disabled}
      />

      <Toggle
        label="Passing on (perevod)"
        note="Answer an untouched attack with the same rank to hand it to the next player."
        checked={value.allowTransfer}
        onChange={(v) => set("allowTransfer", v)}
        disabled={disabled}
      />
    </div>
  );
}
