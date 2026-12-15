// What the macro's resolver and the Rovo actions share: cached debriefs and the page links.
import { buildDebrief, type Debrief } from "./calc/debrief";
import { claim, openf1, release, store } from "./data/kvs";
import { type CompactSession, loadSession } from "./data/session";

const VERSION = "v3";
const DEBRIEF_TTL_DAYS = 30;

export interface PageLink {
  sessionKey: number;
  projectKey: string;
  pageUrl: string;
}

export const session = (sessionKey: number): Promise<CompactSession> => loadSession(sessionKey, openf1(), store);

export async function debrief(sessionKey: number): Promise<Debrief> {
  const key = `debrief:${sessionKey}:${VERSION}`;
  const cached = await store.get<Debrief>(key);
  if (cached) return cached;
  const built = buildDebrief(await session(sessionKey));
  const finished = Date.parse(built.session.start) < Date.now() - 4 * 60 * 60 * 1000;
  if (finished) await store.set(key, built, DEBRIEF_TTL_DAYS);
  return built;
}

// The macro records which session a page debriefs, so the agent can answer "this page".
export const linkPage = (contentId: string, link: PageLink) => store.set(`page:${contentId}`, link, 0);
export const pageLink = (contentId: string) => store.get<PageLink>(`page:${contentId}`);

type Issue = { key: string; url: string };

export const issueKey = (sessionKey: number, findingId: string) =>
  store.get<Issue>(`issue:${sessionKey}:${findingId}`);
export const rememberIssue = (sessionKey: number, findingId: string, issue: Issue) =>
  store.set(`issue:${sessionKey}:${findingId}`, issue, 0);

const WAIT_MS = 300;
const WAITS = 30;

// One issue per finding, even when two people file it at once: the first takes the claim and
// creates the issue, the other waits for it and gets the same one back.
export async function fileOnce(
  sessionKey: number,
  findingId: string,
  create: () => Promise<Issue>,
): Promise<{ issue: Issue; created: boolean }> {
  const existing = await issueKey(sessionKey, findingId);
  if (existing) return { issue: existing, created: false };
  const claimKey = `claim:${sessionKey}:${findingId}`;
  if (!(await claim(claimKey))) {
    for (let i = 0; i < WAITS; i++) {
      await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
      const issue = await issueKey(sessionKey, findingId);
      if (issue) return { issue, created: false };
    }
    throw new Error("Someone else is filing this finding right now. Try again in a moment.");
  }
  let issue: Issue;
  try {
    issue = await create();
  } catch (error) {
    await release(claimKey); // nothing was filed, so the next try may go ahead
    throw error;
  }
  // If this write fails the claim stays, so a retry can't file a second issue within 5 minutes.
  await rememberIssue(sessionKey, findingId, issue);
  return { issue, created: true };
}
