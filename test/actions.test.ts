import { beforeEach, expect, test, vi } from "vitest";
import { monza } from "./monza";

const saved = new Map<string, unknown>();
const requestJira = vi.fn();
vi.mock("../src/data/kvs", () => ({
  store: { get: async (key: string) => saved.get(key), set: async (key: string, value: unknown) => void saved.set(key, value) },
  openf1: () => ({ get: async () => [] }),
  claim: async (key: string) => !saved.has(key) && !!saved.set(key, { at: 0 }),
  release: async (key: string) => void saved.delete(key),
}));
vi.mock("@forge/api", () => ({
  asUser: () => ({ requestJira }),
  route: (parts: TemplateStringsArray, ...values: unknown[]) => String.raw({ raw: parts }, ...values),
}));

const { createFinding, driverCode, findSession } = await import("../src/index");
const { projects } = await import("../src/jira/issues");

const reply = (body: unknown) => ({ ok: true, status: 200, json: async () => body, text: async () => "" });
const meeting = (key: number, name: string, location: string, country: string, circuit = location) => ({
  meeting_key: key,
  meeting_name: name,
  location,
  country_name: country,
  circuit_short_name: circuit,
});

beforeEach(() => {
  saved.clear();
  requestJira.mockReset();
});

test("a race name that fits two Grands Prix is asked about, not guessed", async () => {
  saved.set("meetings:2025:v1", [
    meeting(1, "Emilia Romagna Grand Prix", "Imola", "Italy"),
    meeting(2, "Italian Grand Prix", "Monza", "Italy"),
  ]);
  saved.set("sessions:2:v1", [{ session_key: 9, session_name: "Race" }]);
  expect(await findSession({ year: 2025, race: "Italy" })).toMatchObject({ answered: false });
  expect(await findSession({ year: 2025, race: " " })).toMatchObject({ answered: false });
  expect(await findSession({ year: 2025, race: "Monza", session: "" })).toMatchObject({ sessionKey: 9 });
});

test("a race is found whether or not the name is typed with its accents, or by its circuit", async () => {
  saved.set("meetings:2025:v1", [meeting(3, "São Paulo Grand Prix", "São Paulo", "Brazil", "Interlagos")]);
  saved.set("sessions:3:v1", [{ session_key: 7, session_name: "Race" }]);
  for (const race of ["Sao Paulo", "São Paulo", "são paulo", "Interlagos"]) {
    expect(await findSession({ year: 2025, race })).toMatchObject({ sessionKey: 7 });
  }
});

test("a driver is found when the surname is typed with accents OpenF1 leaves out", () => {
  const drivers = [{ number: 27, code: "HUL", name: "Nico HULKENBERG", team: "Kick Sauber" }];
  expect(driverCode(drivers, "Hülkenberg")).toBe("HUL");
});

test("an issue links the page only when the page debriefs that session", async () => {
  const data = monza();
  const key = data.info.key;
  saved.set(`session:${key}:v1`, { ...data, laps: undefined, chunks: 1 });
  saved.set(`session:${key}:v1:laps:0`, data.laps);
  const pageUrl = "https://team.atlassian.net/wiki/pages/viewpage.action?pageId=1";
  saved.set("page:1", { sessionKey: 1, projectKey: "PW", pageUrl });
  requestJira.mockImplementation(async (path: string) =>
    reply(path.includes("createmeta") ? { issueTypes: [{ id: "3", name: "Task" }] } : { key: "PW-1" }),
  );
  const payload = { sessionKey: key, findingId: "stop-NOR-46", context: { confluence: { contentId: "1" } } };

  expect(await createFinding({ ...payload, projectKey: "Pit Wall" })).toMatchObject({ answered: false });
  expect(requestJira).not.toHaveBeenCalled();

  expect(await createFinding(payload)).toEqual({ created: true, issue: { key: "PW-1", url: "https://team.atlassian.net/browse/PW-1" } });
  expect(requestJira.mock.calls.at(-1)?.[1].body).toContain("not linked");
});

test("an issue filed away from a debrief page still gets a full link", async () => {
  saved.set("debrief:1:v5", {
    session: { key: 1, year: 2025, meetingName: "Italian Grand Prix", name: "Race" },
    findings: [{ id: "stop-NOR-46", kind: "slow-stop", title: "t", detail: "d", numbers: {} }],
  });
  requestJira.mockImplementation(async (path: string) => {
    if (path.includes("serverInfo")) return reply({ baseUrl: "https://team.atlassian.net" });
    return reply(path.includes("createmeta") ? { issueTypes: [{ id: "3", name: "Task" }] } : { key: "PW-1" });
  });

  expect(await createFinding({ sessionKey: 1, findingId: "stop-NOR-46", projectKey: "PW" })).toEqual({
    created: true,
    issue: { key: "PW-1", url: "https://team.atlassian.net/browse/PW-1" },
  });
});

test("every page of Jira projects is listed", async () => {
  requestJira
    .mockResolvedValueOnce(reply({ values: [{ key: "A", name: "a" }], isLast: false }))
    .mockResolvedValueOnce(reply({ values: [{ key: "B", name: "b" }], isLast: true }));
  expect((await projects()).map((p) => p.key)).toEqual(["A", "B"]);
});

test("a refused project list is an error, not an empty list", async () => {
  requestJira.mockResolvedValueOnce({ ...reply({}), ok: false, status: 403 });
  await expect(projects()).rejects.toThrow("Jira didn't list your projects (403).");
});

test("two people filing one finding at once get one issue", async () => {
  const data = monza();
  const key = data.info.key;
  saved.set(`session:${key}:v1`, { ...data, laps: undefined, chunks: 1 });
  saved.set(`session:${key}:v1:laps:0`, data.laps);
  saved.set("page:1", { sessionKey: key, projectKey: "PW", pageUrl: "https://team.atlassian.net/wiki/pages/viewpage.action?pageId=1" });
  let posts = 0;
  requestJira.mockImplementation(async (path: string, init?: { method?: string }) => {
    if (path.includes("createmeta")) return reply({ issueTypes: [{ id: "3", name: "Task" }] });
    posts++;
    await new Promise((resolve) => setTimeout(resolve, 100)); // Jira takes a moment
    return reply({ key: "PW-1" });
  });
  const payload = { sessionKey: key, findingId: "stop-NOR-46", context: { confluence: { contentId: "1" } } };

  const [a, b] = await Promise.all([createFinding(payload), createFinding(payload)]);

  expect(posts).toBe(1);
  expect([a, b].map((r) => (r as { created: boolean }).created).sort()).toEqual([false, true]);
  expect((a as { issue: unknown }).issue).toEqual((b as { issue: unknown }).issue);
});

test("a failed attempt gives the claim back so the next try can file", async () => {
  const data = monza();
  const key = data.info.key;
  saved.set(`session:${key}:v1`, { ...data, laps: undefined, chunks: 1 });
  saved.set(`session:${key}:v1:laps:0`, data.laps);
  saved.set("page:1", { sessionKey: key, projectKey: "PW", pageUrl: "" });
  requestJira.mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({}), text: async () => "no" });
  const payload = { sessionKey: key, findingId: "stop-NOR-46", context: { confluence: { contentId: "1" } } };
  expect(await createFinding(payload)).toMatchObject({ answered: false });
  expect(saved.has(`claim:${key}:stop-NOR-46`)).toBe(false);
});
