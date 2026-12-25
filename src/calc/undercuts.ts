import { gapsToLeader, type Gap } from "./gaps";
import type { LapRecord } from "./laps";
import { isNeutralised } from "./status";
import { round } from "./stats";

// A car this close behind can hope to gain the place by stopping first.
export const UNDERCUT_GAP_S = 3;
// The car ahead has to answer within this many laps, or it's on another strategy.
export const UNDERCUT_WINDOW = 5;

export interface Undercut {
  lap: number; // the attacker's in-lap
  attacker: string;
  defender: string;
  gap: number; // s behind the defender the lap before
  replyLap: number; // the defender's in-lap
  worked: boolean; // the attacker was ahead once both had stopped
}

// Did stopping first gain the place? Ported from Formula Analyst.
export function undercuts(laps: LapRecord[], gaps: Gap[] = gapsToLeader(laps)): Undercut[] {
  const at = (driver: string, lap: number) => gaps.find((g) => g.driver === driver && g.lap === lap);
  // A stop under a safety car, VSC or red flag gains or loses time for other reasons.
  const greenStop = (l: LapRecord) => {
    const out = laps.find((o) => o.car === l.car && o.lap === l.lap + 1);
    return l.pitIn && !isNeutralised(l.status) && !(out && isNeutralised(out.status));
  };
  const found: Undercut[] = [];
  for (const stop of laps.filter(greenStop)) {
    const own = at(stop.driver, stop.lap - 1);
    const ahead = own && gaps.find((g) => g.lap === own.lap && g.position === own.position - 1);
    if (!own || !ahead) continue;
    const gap = round(own.gap - ahead.gap, 1);
    if (gap > UNDERCUT_GAP_S) continue;
    // A rival that stopped on the same lap or the one before has nothing left to answer.
    const reply = laps.find(
      (l) => l.driver === ahead.driver && l.pitIn && l.lap >= stop.lap - 1 && l.lap <= stop.lap + UNDERCUT_WINDOW,
    );
    if (!reply || reply.lap <= stop.lap || !greenStop(reply)) continue;
    const after = at(stop.driver, reply.lap + 1);
    const rival = at(ahead.driver, reply.lap + 1);
    if (!after || !rival) continue;
    found.push({
      lap: stop.lap,
      attacker: stop.driver,
      defender: ahead.driver,
      gap,
      replyLap: reply.lap,
      worked: after.position < rival.position,
    });
  }
  return found.sort((a, b) => a.lap - b.lap);
}
