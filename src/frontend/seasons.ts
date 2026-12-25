// OpenF1 has timing data from the 2023 season on.
const FIRST_SEASON = 2023;

export const seasonsUpTo = (year: number) =>
  Array.from({ length: year - FIRST_SEASON + 1 }, (_, i) => String(year - i));

// From New Year until its first race, the newest season has nothing to pick, so it's left out.
export const dropIfEmpty = (seasons: string[], season: string, races: number) =>
  races === 0 && season === seasons[0] && seasons.length > 1 ? seasons.slice(1) : seasons;
