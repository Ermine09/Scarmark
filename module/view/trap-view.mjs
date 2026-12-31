/**
 * The view model of the trap form (templates/trap/trap-form.hbs): the trap itself, then a section for each of its three rolls with its four results. Pure: the text comes through `localize`, the actions through `panelOf`.
 */
import { REGION_WHO, TRAP_WHEN_INSPECTED, TRAP_SHAPES, TRAP_SIZE, TRAP_AFTER, TRAP_DIFFICULTY, TRAP_TIER, TRAP_KINDS, TRAP_KIND_RIGGED, TRAP_WHEN_TRUE, TRAP_WHEN_RIGGED, TRAP_STEPS, TRAP_LEVELS, TRAP_THEN, TRAP_RESULT_DEFAULTS, trapMessageId, trapSlot } from "../config/index.mjs";
import { disarmNeedsRoll, trapChance, triggerOf } from "../rules/index.mjs";
import { option, optionsOf } from "./format.mjs";

/** The test roll-down of a trap: "no test" first, then the groups of tests (helpers/action-tests.mjs listActionTests), the stored one chosen; a stored test the list does not have stays as its own option. */
function testGroups(current, tests, t, none) {
  const groups = tests.map(group => ({ label: group.label, options: group.options.map(entry => option(entry.value, entry.label, current)) }));
  const known = groups.some(group => group.options.some(entry => entry.selected));
  return { none: option("", t(none), current), groups, unknown: current && !known ? option(current, current, current) : null };
}

/** The roll-down of the tier of a roll: its number, its name and the chance of an average character ("2 - Moderate (45 %)"). Disarm tier 0 is no roll. */
function tierOptions(step, { tier }, t) {
  const labelOf = value => (step === "disarm" && !disarmNeedsRoll(value) ? t("SCARMARK.Trap.noRoll") : `${t(`SCARMARK.Trap.tierName.${value}`)} (${trapChance(value)} %)`);
  return Array.from({ length: TRAP_TIER.max - TRAP_TIER.min + 1 }, (_, value) => option(value, `${value} - ${labelOf(value)}`, Number(tier) || 0));
}

/** What each roll is made of: where its tier, test and modifier are stored, and the test it makes when none is named. */
function stepFields(step, system, row, base, prefix, rigged) {
  const notice = row.notice ?? {};
  if (step === "spot") return { tierName: `${base}.spotTier`, tier: system.spotTier, testName: `${prefix}.notice.test`, test: notice.test ?? "", none: "SCARMARK.TrapActor.noTest", modifierName: `${prefix}.notice.difficulty`, modifier: notice.difficulty ?? 0 };
  if (step === "avoid") return { tierName: `${base}.tier`, tier: system.tier, testName: `${base}.avoidTest`, test: system.avoidTest ?? "", none: rigged ? "SCARMARK.Trap.avoidTestDefaultRigged" : "SCARMARK.Trap.avoidTestDefault", modifierName: `${base}.avoidModifier`, modifier: system.avoidModifier ?? 0 };
  return { tierName: `${base}.disarmTier`, tier: system.disarmTier, testName: `${base}.disarmTest`, test: system.disarmTest ?? "", none: "SCARMARK.Trap.disarmTestDefault", modifierName: `${base}.disarmModifier`, modifier: system.disarmModifier ?? 0 };
}

/** A result in one line, for its folded head: where it leads, whether the character learns the trap, what it does (the actions that are switched on) and says. */
function resultSummary({ then, learn }, rows, message, t) {
  const does = rows.filter(row => !row.disabled).map(row => row.injury?.name.value || row.effectName || row.label);
  return [t(`SCARMARK.Trap.then.${then}`), learn && t("SCARMARK.Trap.learns"), ...does, message && `"${message}"`].filter(Boolean).join(", ");
}

/**
 * The four results of one roll.
 *
 * @param {{stored: object[], panel: {rows: object[]}, open: Set<string>}} lists the stored actions of the behavior, its Actions panel (each row keeps the index of its action) and the unfolded slots
 */
function resultsOf(step, row, prefix, { stored, panel, open }, t) {
  return TRAP_LEVELS.map(level => {
    const slot = trapSlot(step, level);
    const chosen = row.results?.[slot] ?? TRAP_RESULT_DEFAULTS[slot];
    const messageId = trapMessageId(slot);
    const message = stored.find(action => action.id === messageId)?.message ?? "";
    const rows = (panel.rows ?? []).filter(entry => stored[entry.index]?.when === slot && stored[entry.index].id !== messageId);
    return {
      slot,
      label: t(`SCARMARK.Trap.result.${level}`),
      open: open.has(slot),
      // Whoever disarms a trap knows it already, so a disarm result offers nothing to learn.
      summary: resultSummary(step === "disarm" ? { ...chosen, learn: false } : chosen, rows, message, t),
      thenName: `${prefix}.results.${slot}.then`,
      thenOptions: TRAP_THEN[step].map(then => option(then, t(`SCARMARK.Trap.then.${then}`), chosen.then)),
      learnName: step === "disarm" ? null : `${prefix}.results.${slot}.learn`,
      learn: chosen.learn === true,
      message,
      panel: { ...panel, rows }
    };
  });
}

/** The section of one roll: its difficulty, test, modifier and results. */
function stepOf(step, fields, row, prefix, lists, t) {
  const { tierName, testName, modifierName, modifier } = fields;
  return {
    step,
    label: t(`SCARMARK.Trap.step.${step}`),
    tierName,
    tierOptions: tierOptions(step, fields, t),
    // A disarm at tier 0 is not rolled: its test and results would do nothing.
    rolls: step !== "disarm" || disarmNeedsRoll(fields.tier),
    testName,
    test: testGroups(fields.test, lists.tests, t, fields.none),
    modifierName,
    modifier,
    results: resultsOf(step, row, prefix, lists, t)
  };
}

/**
 * @param {object} system the trap settings (a trap actor's system, or a gear item's system.trap)
 * @param {string} base the data path of those settings ("system" or "system.trap"), the prefix of every field name
 * @param {{localize: (key: string) => string, tests: object[], panelOf: (id: string) => object, storedOf?: (id: string) => object[], editable?: boolean, container?: boolean, open?: Set<string>}} o `container`: a rigged container, whose form has no region, kind or trigger; `open`: what is unfolded (slots of results, "flow" for the explanation)
 */
export function buildTrapForm(system, base, { localize: t, tests, panelOf, storedOf = () => [], editable = true, container = false, open = new Set() }) {
  const rigged = !container && system.kind === TRAP_KIND_RIGGED;
  const whens = rigged ? TRAP_WHEN_RIGGED : TRAP_WHEN_TRUE;
  // A trap has one behavior; one that is not stored yet is shown with its defaults and made by the first change.
  const [id, row] = Object.entries(system.behaviors ?? {})[0] ?? ["main", { when: rigged || container ? TRAP_WHEN_INSPECTED : "crossed" }];
  const prefix = `${base}.behaviors.${id}`;
  const when = triggerOf(system, row);
  const lists = { tests, stored: storedOf(id), panel: panelOf(id), open };
  return {
    base,
    editable,
    container,
    flowOpen: open.has("flow"),
    region: !container && !rigged,
    behaviorId: id,
    actionsPath: `${prefix}.actions`,
    shapeOptions: optionsOf(TRAP_SHAPES, system.shape, t),
    size: system.size,
    sizeRange: TRAP_SIZE,
    difficultyRange: TRAP_DIFFICULTY,
    afterOptions: optionsOf(TRAP_AFTER, system.after, t),
    unarmed: system.unarmed === true,
    kindOptions: optionsOf(TRAP_KINDS, system.kind, t).map(kind => ({ ...kind, hint: t(TRAP_KINDS[kind.value].hint) })),
    passable: system.passable !== false,
    behavior: {
      prefix,
      whenOptions: optionsOf(whens, when, t),
      whenHint: t(whens[when].hint),
      // Only a player opens or takes a rigged thing, so it has no "who" and does not pause the game.
      whoOptions: rigged ? null : optionsOf(REGION_WHO, row.who, t),
      pause: row.pause === true,
      showPause: !container && !rigged
    },
    steps: TRAP_STEPS.map(step => stepOf(step, stepFields(step, system, row, base, prefix, rigged), row, prefix, lists, t))
  };
}
