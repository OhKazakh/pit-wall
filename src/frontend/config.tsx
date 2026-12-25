import { view } from "@forge/bridge";
import ForgeReconciler, {
  Button,
  Heading,
  Label,
  SectionMessage,
  Select,
  Stack,
  Text,
  useProductContext,
} from "@forge/react";
import React, { useEffect, useState } from "react";
import { call, errorText } from "./call";
import { dropIfEmpty, seasonsUpTo } from "./seasons";

interface Option {
  label: string;
  value: string;
}

const yearOption = (year: string): Option => ({ label: year, value: year });

const Config = () => {
  const context = useProductContext();
  const saved = (context?.extension?.config ?? {}) as Record<string, string>;
  const [seasons, setSeasons] = useState(() => seasonsUpTo(new Date().getFullYear()));
  const [year, setYear] = useState<Option>(yearOption(seasons[0]));
  const [races, setRaces] = useState<Option[] | null>(null); // null while loading
  const [race, setRace] = useState<Option | null>(null);
  const [sessions, setSessions] = useState<Option[]>([]);
  const [session, setSession] = useState<Option | null>(null);
  const [racesFailed, setRacesFailed] = useState(false);
  const [projects, setProjects] = useState<Option[]>([]);
  const [projectsError, setProjectsError] = useState("");
  const [project, setProject] = useState<Option | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (saved.year) setYear(yearOption(saved.year));
    if (saved.projectKey) setProject({ label: saved.projectKey, value: saved.projectKey });
  }, [saved.year, saved.projectKey]);

  useEffect(() => {
    call<{ key: string; name: string }[]>("projects")
      .then((found) => {
        const options = found.map((p) => ({ label: `${p.name} (${p.key})`, value: p.key }));
        setProjects(options);
        setProjectsError("");
        const current = options.find((o) => o.value === saved.projectKey);
        if (current) setProject(current);
      })
      .catch((e) => setProjectsError(errorText(e)));
  }, [saved.projectKey]);

  // The saved settings arrive with the context, and a reply for an earlier choice must not win.
  const ready = Boolean(context);
  useEffect(() => {
    if (!ready) return;
    let current = true;
    setRace(null);
    setRaces(null);
    setRacesFailed(false);
    setSessions([]);
    setError("");
    call<{ key: number; name: string }[]>("meetings", { year: year.value })
      .then((found) => {
        if (!current) return;
        const offered = dropIfEmpty(seasons, year.value, found.length);
        if (offered !== seasons) {
          setSeasons(offered);
          setYear(yearOption(offered[0]));
          return;
        }
        const options = found.map((m) => ({ label: m.name, value: String(m.key) }));
        setRaces(options);
        if (saved.meetingKey) setRace(options.find((o) => o.value === saved.meetingKey) ?? null);
      })
      .catch((e) => {
        if (!current) return;
        setRaces([]);
        setRacesFailed(true);
        setError(errorText(e));
      });
    return () => {
      current = false;
    };
  }, [ready, year.value, saved.meetingKey]);

  useEffect(() => {
    setSession(null);
    if (!race) return;
    let current = true;
    setError("");
    call<{ key: number; name: string }[]>("sessions", { meetingKey: race.value })
      .then((found) => {
        if (!current) return;
        const options = found.map((s) => ({ label: s.name, value: String(s.key) }));
        setSessions(options);
        setSession(
          options.find((o) => o.value === saved.sessionKey) ?? options.find((o) => o.label === "Race") ?? null,
        );
      })
      .catch((e) => {
        if (current) setError(errorText(e));
      });
    return () => {
      current = false;
    };
  }, [race?.value]);

  const save = () =>
    view.submit({
      config: {
        year: year.value,
        meetingKey: race?.value ?? "",
        sessionKey: session?.value ?? "",
        title: race && session ? `${year.value} ${race.label}, ${session.label}` : "",
        projectKey: project?.value ?? "",
      },
    });

  return (
    <Stack space="space.200">
      <Heading size="small">Which session should this page debrief?</Heading>
      {error ? <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage> : null}
      <Stack space="space.050">
        <Label labelFor="season">Season</Label>
        <Select inputId="season" options={seasons.map(yearOption)} value={year} onChange={(o: Option) => setYear(o)} />
      </Stack>
      <Stack space="space.050">
        <Label labelFor="race">Grand Prix</Label>
        <Select
          inputId="race"
          options={races ?? []}
          value={race}
          onChange={(o: Option) => setRace(o)}
          isLoading={races === null}
          placeholder={racesFailed ? "Couldn't load the races" : races?.length === 0 ? "No races in this season yet" : "Choose a Grand Prix"}
        />
      </Stack>
      <Stack space="space.050">
        <Label labelFor="session">Session</Label>
        <Select inputId="session" options={sessions} value={session} onChange={(o: Option) => setSession(o)} isDisabled={!race} />
      </Stack>
      <Stack space="space.050">
        <Label labelFor="project">Jira project for findings (optional)</Label>
        <Select
          inputId="project"
          options={projects}
          value={project}
          onChange={(o: Option | null) => setProject(o)}
          isClearable
          placeholder={projects.length ? "Choose a project" : projectsError ? "Couldn't load your projects" : "No Jira projects found"}
        />
        {projectsError ? <Text>{projectsError} You can save without a project and add one later.</Text> : null}
      </Stack>
      <Text>Timing data comes from OpenF1, a free public API. A team would connect its own telemetry instead.</Text>
      <Button appearance="primary" onClick={save} isDisabled={!session}>
        Save
      </Button>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <Config />
  </React.StrictMode>,
);
