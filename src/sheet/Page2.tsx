// Page 2 for spellcasters, following the approved page 2 wireframes
// (design/wireframes/page2-<class>.dc.html) and docs/character-sheet-spec.md.
// Wizards and Bards list their spellbook; other casters see their whole class list and tick what
// they prepare, up to the number they can prepare (Player's Handbook v3).
import { useState } from "preact/hooks";
import { CLASS_NAMES, hasSpellbook, spells, spellsPrepared, turnUndead, type ClassName } from "../rules";
import { copyCost, recordCopy, spellLevelOf, type CopySource } from "../engine/spellbook";
import { costText, gpToCopper, pay } from "../engine/coins";
import { emptyCasting, type Character } from "../model/character";
import type { Caster } from "../engine/derive";
import { slotTable, turnUndeadColumn } from "./derived";
import { PAGE2_LAYOUT, type BoxId } from "./page2Layout";
import { useSpellInfo } from "../spells/SpellInfo";
import type { Update } from "./Page1";

const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);
const ordinal = (n: number) => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;

export function Page2({ c, caster, castingOff, update }: { c: Character; caster: Caster; castingOff?: string; update: Update }) {
  const cls = caster.cls;
  const list = spells[cls]?.levels ?? {};
  const layout = PAGE2_LAYOUT[cls];
  if (!layout) return null;
  const slots = slotTable(cls, caster.level);
  const isWizard = cls === "Wizard";
  const book = hasSpellbook(cls);
  const mine = c.play.casting[cls] ?? emptyCasting();
  const maxPrepared = spellsPrepared(cls, caster.level) ?? 0;
  const full = mine.prepared.length >= maxPrepared;
  const setCasting = (patch: Partial<typeof mine>) =>
    update((ch) => ({ ...ch, play: { ...ch.play, casting: { ...ch.play.casting, [cls]: { ...(ch.play.casting[cls] ?? emptyCasting()), ...patch } } } }));
  const togglePrepared = (name: string) => setCasting({ prepared: mine.prepared.includes(name) ? mine.prepared.filter((p) => p !== name) : [...mine.prepared, name] });
  const setSpent = (i: number, n: number) => {
    const next = [...mine.slotsSpent];
    next[i] = n;
    setCasting({ slotsSpent: next });
  };
  const attackTotal = caster.spellAttack + mine.spellAttackMisc;
  const statPart = caster.spellAttackStat;
  const tu = turnUndeadColumn(cls, caster.level);
  const showTurnUndead = layout.turnUndead;
  const rowStyle = `height:${layout.rowHeight}px`;
  const cantrips = c.cantrips[cls] ?? [];
  const owned = new Set([...c.knownSpells, ...c.magicalSecrets.map((m) => m.spell)]);
  const [copying, setCopying] = useState<{ spell: string; level: number; onList: boolean; own: boolean } | null>(null);
  // Every spell in the spellbook with its level, for copying into another book.
  const ownSpells = [
    ...c.knownSpells.map((s) => ({ spell: s, level: spellLevelOf(s, cls) })),
    ...(cls === "Bard" ? c.magicalSecrets.map((m) => ({ spell: m.spell, level: spellLevelOf(m.spell, m.from) })) : []),
  ].filter((x): x is { spell: string; level: number } => x.level !== null);

  const square = (key: number, filled: boolean) => <span key={key} class={filled ? "sq have" : "sq"} />;
  const slotBand = (i: number) => {
    const { max, now } = slots[i] ?? { max: 0, now: 0 };
    const spent = Math.min(mine.slotsSpent[i] ?? 0, now);
    const have = Array.from({ length: max }, (_, k) => square(k, k < now));
    const spentBoxes = Array.from({ length: max }, (_, k) =>
      k < now ? (
        <input key={k} type="checkbox" class="sq-check" aria-label={`${ordinal(i + 1)} level slot ${k + 1} spent`} checked={k < spent} onChange={() => setSpent(i, k < spent ? k : k + 1)} />
      ) : (
        square(k, false)
      ),
    );
    if (max === 0) return null;
    return layout.twoLineSlots ? (
      <div class="sb2">
        <div class="sbr">
          <span class="t">Slots</span>
          {have}
        </div>
        <div class="sbr">
          <span class="t">Spent</span>
          {spentBoxes}
        </div>
      </div>
    ) : (
      <div class="sb1">
        <span>Slots</span>
        {have}
        <span class="gap">Spent</span>
        {spentBoxes}
      </div>
    );
  };
  const prepRow = (s: string, label: string, isBook: boolean, key: string | number = s) => {
    const on = mine.prepared.includes(s);
    return <SpellRow key={key} book={isBook} name={s} label={label} style={rowStyle} checked={on} disabled={!on && full} onToggle={() => togglePrepared(s)} />;
  };
  const spellRow = (s: string, label: string = s) => prepRow(s, label, false);
  const box = (id: BoxId) => {
    if (id === "cantrips") {
      const lines = Math.max(layout.cantripLines, cantrips.length);
      return (
        <div key="c" class="bx">
          <div class="bh">Cantrips</div>
          <div class="pad">
            {Array.from({ length: lines }, (_, k) =>
              cantrips[k] ? (
                <CantripLine key={k} name={cantrips[k]!} />
              ) : (
                <div key={k} class="wl">
                  <div class="nm" />
                </div>
              ),
            )}
          </div>
        </div>
      );
    }
    const level = id;
    const all = list[String(level)] ?? [];
    const locked = (slots[level - 1]?.now ?? 0) === 0;
    if (book) {
      const known = c.knownSpells.filter((s) => spellLevelOf(s, cls) === level);
      // A Bard's spellbook keeps the space its whole class list used, so the printed page keeps its size.
      const lines = Math.max(layout.spellbookLines?.[level - 1] ?? all.length, known.length);
      return (
        <div key={level} class={locked ? "bx locked" : "bx"}>
          <div class="bh">{ordinal(level)} level</div>
          {slotBand(level - 1)}
          {Array.from({ length: lines }, (_, k) => {
            const s = known[k];
            return s ? (
              prepRow(s, s, true, k)
            ) : (
              <div key={k} class="rw book" style={rowStyle}>
                <span class="ck" />
                <span class="nm" />
              </div>
            );
          })}
          {!locked && (
            <AddSpell
              classList={all.filter((s) => !owned.has(s))}
              scroll={scrollSpells(cls, level).filter((s) => !owned.has(s))}
              onAdd={(s) => setCopying({ spell: s, level, onList: all.includes(s), own: false })}
            />
          )}
          <div style="height:4px" />
        </div>
      );
    }
    return (
      <div key={level} class={locked ? "bx locked" : "bx"}>
        <div class="bh">{ordinal(level)} level</div>
        {slotBand(level - 1)}
        <div class="pad">{all.map((sp) => spellRow(sp))}</div>
      </div>
    );
  };

  return (
    <div class={`pg page2 page2-${cls.toLowerCase()}`}>
      <div class="hdr2">
        <div class="name">
          <div class="l">Name</div>
          <div class="b val">{c.name}</div>
        </div>
        <div class="cls">
          <div class="l">Class and level</div>
          <div class="b val">{`${cls} ${caster.level}`}</div>
        </div>
        <div class="atk">
          <div>
            <div class="l">Spell atk</div>
            <div class="b val thick">{sign(attackTotal)}</div>
          </div>
          <div class="op">=</div>
          <div>
            <div class="l">Base</div>
            <div class="b val">{sign(caster.spellAttack - statPart)}</div>
          </div>
          {isWizard && (
            <>
              <div class="op">+</div>
              <div>
                <div class="l">INT</div>
                <div class="b val">{sign(statPart)}</div>
              </div>
            </>
          )}
          <div class="op">+</div>
          <div>
            <div class="l">Misc</div>
            <input
              class="b in num"
              type="text"
              inputMode="numeric"
              aria-label="Spell attack misc"
              value={mine.spellAttackMisc ? String(mine.spellAttackMisc) : ""}
              onChange={(e) => setCasting({ spellAttackMisc: Number.parseInt((e.target as HTMLInputElement).value, 10) || 0 })}
            />
          </div>
        </div>
        <div class="pot">
          <div class="l">{caster.potencyKind === "arcane" ? "Arcane potency" : "Divine potency"}</div>
          <div class="b val thick">{sign(caster.potency)}</div>
        </div>
      </div>

      <p class="spell-hint no-print">
        To read a spell, rest the pointer on it, or on a touch screen press and hold it. Prepared: {mine.prepared.length} of {maxPrepared}.
      </p>
      {book && (
        <p class="spell-hint no-print">
          Copying a spell from another spellbook or a scroll takes 2 hours and 50 gp per spell level. A scroll spell need not be on the {cls} list; copying it also needs an Intelligence
          check, and the scroll is destroyed whether it succeeds or fails. Copying your own spell into another book takes 1 hour and 10 gp per level. To record a copy and pay for it,
          pick the spell under "Copy into the spellbook" in its level, or here:{" "}
          <select
            class="add-own"
            aria-label="Copy one of your spells into another book"
            value=""
            onChange={(e) => {
              const x = ownSpells.find((o) => o.spell === (e.target as HTMLSelectElement).value);
              if (x) setCopying({ ...x, onList: true, own: true });
            }}
          >
            <option value="">Copy your spell into another book...</option>
            {ownSpells.map((o) => (
              <option key={o.spell} value={o.spell}>
                {o.spell} ({ordinal(o.level)})
              </option>
            ))}
          </select>
        </p>
      )}
      {copying && (
        <CopyDialog
          c={c}
          cls={cls}
          {...copying}
          onClose={() => setCopying(null)}
          onCopy={(source) => {
            const next = recordCopy(c, cls, copying.spell, copying.level, source);
            if (next) update(() => next);
            setCopying(null);
          }}
        />
      )}
      {castingOff && (
        <div class="banner" role="status">
          No spellcasting: {castingOff}
        </div>
      )}
      <div class={showTurnUndead ? "levels with-tu" : "levels"} style={`grid-template-columns:repeat(${layout.columns.length},minmax(0,1fr))`}>
        {layout.columns.map((col, k) => (
          <div key={k} class={isWizard ? "lcol wide" : "lcol"}>
            {col.map(box)}
            {k === 0 && cls === "Bard" && c.magicalSecrets.length > 0 && (
              <div class="bx">
                <div class="bh">Magical Secrets</div>
                <div class="pad">{c.magicalSecrets.map((m) => spellRow(m.spell, `${m.spell} (${m.from})`))}</div>
              </div>
            )}
          </div>
        ))}
      </div>

      {showTurnUndead && (
        <div class="turn">
          <div class="sh">Turn undead{cls === "Paladin" ? " (two levels lower)" : ""}</div>
          <table class="tu">
            <thead>
              <tr>
                <th>DL</th>
                {turnUndead.columns.map((col, i) => (
                  <th key={col} class={i === tu ? "on" : ""}>
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {turnUndead.rows.map((r) => (
                <tr key={r.dl}>
                  <th>{r.dl}</th>
                  {r.values.map((v, i) => (
                    <td key={i} class={i === tu ? "on" : ""}>
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p class="note">{turnUndead.note}</p>
        </div>
      )}
    </div>
  );
}

/** A spell with its Prepared tick box; hovering it (or holding it on a touch screen) shows the spell card. */
function SpellRow({ name, label, style, checked, onToggle, book, disabled }: { name: string; label: string; style: string; checked: boolean; onToggle: () => void; book?: boolean; disabled?: boolean }) {
  const info = useSpellInfo(name);
  return (
    <label class={book ? "rw book" : "rw"} style={style} {...info}>
      <input type="checkbox" class="ck" aria-label={`${name} prepared`} checked={checked} disabled={disabled} onChange={onToggle} />
      <span class={book ? "nm" : ""}>{label}</span>
    </label>
  );
}

/** A cantrip on its line; hovering it (or holding it on a touch screen) shows the spell card. */
function CantripLine({ name }: { name: string }) {
  const info = useSpellInfo(name);
  return (
    <div class="wl" {...info}>
      <div class="nm">{name}</div>
    </div>
  );
}

/**
 * Spells a scroll can hold that are not on the class's list (a scroll has no class), at the given
 * level. A spell from another list is filed at its Spell Compendium level, as the spellbook shows it.
 */
function scrollSpells(cls: ClassName, level: number): string[] {
  const out = new Set<string>();
  for (const from of CLASS_NAMES) for (const list of Object.values(spells[from]?.levels ?? {})) for (const s of list) out.add(s);
  const own = new Set(Object.values(spells[cls]?.levels ?? {}).flat());
  return [...out].filter((s) => !own.has(s) && spellLevelOf(s, cls) === level).sort((a, b) => a.localeCompare(b));
}

function AddSpell({ classList, scroll, onAdd }: { classList: string[]; scroll: string[]; onAdd: (s: string) => void }) {
  if (classList.length === 0 && scroll.length === 0) return null;
  return (
    <select class="add no-print" aria-label="Copy a spell into the spellbook" value="" onChange={(e) => onAdd((e.target as HTMLSelectElement).value)}>
      <option value="">Copy into the spellbook...</option>
      {classList.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
      {scroll.length > 0 && (
        <optgroup label="From a scroll only (other lists)">
          {scroll.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  );
}

/** Records copying one spell (Player's Handbook v3): shows the time and cost and pays from the coins on hand. */
function CopyDialog({ c, cls, spell, level, onList, own, onCopy, onClose }: { c: Character; cls: ClassName; spell: string; level: number; onList: boolean; own: boolean; onCopy: (source: CopySource) => void; onClose: () => void }) {
  const [source, setSource] = useState<CopySource>(own ? "own" : onList ? "book" : "scroll");
  const cost = copyCost(cls, source, level);
  const purse = c.play.coins;
  const affordable = pay(purse, gpToCopper(cost.gp)) !== null;
  return (
    <div class="overlay no-print" role="dialog" aria-modal="true" aria-labelledby="copy-title" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="panel">
        <h2 id="copy-title">{own ? `Copy ${spell} into another book` : `Copy ${spell} into the spellbook`}</h2>
        {!own && (
          <div class="chips" role="group" aria-label="Copy from">
            {onList && (
              <button type="button" class={source === "book" ? "chip on" : "chip"} aria-pressed={source === "book"} onClick={() => setSource("book")}>
                Another {cls}'s spellbook
              </button>
            )}
            <button type="button" class={source === "scroll" ? "chip on" : "chip"} aria-pressed={source === "scroll"} onClick={() => setSource("scroll")}>
              A scroll
            </button>
          </div>
        )}
        <p>
          {ordinal(level)} level spell: {cost.hours} hours and {costText(cost.gp)}.
        </p>
        {source === "scroll" && (
          <p>
            The {cls} also makes an Intelligence check. If the check succeeds, the spell is copied. Whether the check succeeds or fails, the scroll is destroyed. Record the copy only if the
            check succeeds; remove the scroll from the inventory either way.
          </p>
        )}
        {own && <p>The spell stays in the spellbook; this records the cost of the other book's copy.</p>}
        <p class="hint">
          Coins: {purse.pp} pp, {purse.gp} gp, {purse.sp} sp, {purse.cp} cp.{affordable ? "" : " Not enough coins."}
        </p>
        <div class="actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="button" class="primary" disabled={!affordable} onClick={() => onCopy(source)}>
            {`Copy and pay ${costText(cost.gp)}`}
          </button>
        </div>
      </div>
    </div>
  );
}
