/**
 * Who eats here: the household list with portion sizes and away dates, and who is left out of one night. The list
 * lives in the household settings and the nights in the week, so neither needs a database change. A household
 * that has not made a list is counted by its "people eating at home" number.
 */
import { extraPeople } from './guests.js';
import type { Settings, Week } from './planner.js';

export interface Away { from: string; to: string } // both days included
export interface Eater { id: string; name: string; portion: number; away?: Away[]; likes?: string[] } // portion 1 is an adult's

export const DEFAULT_AT_HOME = 2;

export const roster = (settings: Settings) => settings.eaters ?? [];
const total = (eaters: Eater[]) => eaters.reduce((n, e) => n + e.portion, 0);

export const isAway = (e: Eater, date: string) => !!e.away?.some((a) => a.from <= date && date <= a.to);
export const isIn = (e: Eater, date: string, week: Week) => !isAway(e, date) && !week.absent?.[date]?.includes(e.id);
export const notEating = (date: string, week: Week, settings: Settings) => roster(settings).filter((e) => !isIn(e, date, week));

/** Portions when everyone in the household is eating. */
export const fullHome = (settings: Settings) =>
  roster(settings).length ? total(roster(settings)) : settings.people ?? DEFAULT_AT_HOME;

/** Household portions eating on one night, without guests. */
export const homeOn = (date: string, week: Week, settings: Settings) =>
  fullHome(settings) - total(notEating(date, week, settings));

/** Nobody from the household and no guests, so there is nothing to cook. */
export const nobodyEating = (date: string, week: Week, settings: Settings) =>
  roster(settings).length > 0 && notEating(date, week, settings).length === roster(settings).length &&
  !extraPeople(week.guestNights?.[date], settings);

/** The week with one person left out of a night, or put back. */
export function withAbsent(week: Week, date: string, id: string, out: boolean): Week {
  const { [date]: before = [], ...rest } = week.absent ?? {};
  const ids = out ? [...before.filter((x) => x !== id), id] : before.filter((x) => x !== id);
  return { ...week, absent: ids.length ? { ...rest, [date]: ids } : rest };
}

const dayAfter = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** Marks these people away, joining dates that overlap or touch and dropping trips that ended before `keepFrom`. */
export function addAway(eaters: Eater[], ids: string[], trip: Away, keepFrom: string): Eater[] {
  return eaters.map((e) => {
    if (!ids.includes(e.id)) return e;
    const away: Away[] = [];
    for (const a of [...(e.away ?? []), trip].sort((x, y) => x.from.localeCompare(y.from))) {
      const last = away[away.length - 1];
      if (last && a.from <= dayAfter(last.to)) { if (a.to > last.to) last.to = a.to; } else away.push({ ...a });
    }
    return { ...e, away: away.filter((a) => a.to >= keepFrom) };
  });
}

/** One tap on the away calendar: the first day, then the last. A third tap, or an earlier day, starts again. */
export const pickDay = (picked: Away | undefined, day: string): Away =>
  picked && picked.from === picked.to && day > picked.from ? { from: picked.from, to: day } : { from: day, to: day };

/** The settings with a new household list. The plain headcount is kept in step for older copies of the apps. */
export const withEaters = (settings: Settings, eaters: Eater[]): Settings =>
  ({ ...settings, eaters, people: eaters.length ? Math.max(1, Math.ceil(total(eaters))) : settings.people });
