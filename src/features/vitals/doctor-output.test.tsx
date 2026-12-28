import { afterEach, expect, jest, test } from "@jest/globals";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Share } from "react-native";
import { DoctorOutput } from "./doctor-output";
import { choices, makeConsultation, disclaimer, period } from "./model/consultation";
import { reportText } from "./report-text";
const nights = Array.from({ length: 7 }, (_, i) => ({
  date: "2026-12-" + String(7 + i).padStart(2, "0"),
  sleep: "7 h 28",
  awake: "24 min",
  sleepMinutes: 448,
  awakeMinutes: 24,
  onset: 6 + i + " déc. 23:12",
  wake: 7 + i + " déc. 07:04",
}));
const week = {
  period: "7 jours",
  complete: 7,
  total: 7,
  sleep: "7 h 28",
  awake: "24 min",
  sleepMinutes: 448,
  awakeMinutes: 24,
  nights: nights,
  months: [],
} as const;
afterEach(() => {
  jest.restoreAllMocks();
});
test("the text handoff includes only designated series for each of the 32 combinations", () => {
  for (let mask = 0; mask < 32; mask++) {
    const selected = new Set(choices.filter((_, i) => Boolean(mask & (1 << i))).map((c) => c.id));
    const result = reportText(makeConsultation(week, selected));
    for (const entry of choices) {
      expect(result.includes(entry.title)).toBe(selected.has(entry.id));
      expect(result.includes(entry.unit)).toBe(selected.has(entry.id));
    }
    expect(result).toContain(period);
    expect(result.includes("sans horaire de mesure")).toBe(mask !== 0);
    expect(result).toContain(disclaimer);
    expect(result).toContain("12 déc. 23:12");
    expect(result).toContain("13 déc. 07:04");
    expect(result).not.toContain("Fatigue");
  }
});
test("sharing requires a press and sends only the preview, including gaps and signed readings", async () => {
  const share = jest
    .spyOn(Share, "share")
    .mockResolvedValue({ action: Share.dismissedAction, activityType: undefined });
  const report = makeConsultation(week, new Set(["wristDeltaC"]));
  await render(<DoctorOutput report={report} />);
  expect(share).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: /PDF/ })).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Partager le texte" }));
  expect(share).toHaveBeenCalledTimes(1);
  expect(share).toHaveBeenCalledWith({ message: reportText(report) });
  expect(reportText(report)).toContain("−0,2");
  expect(reportText(report)).toContain("Non mesuré");
  expect(reportText(report)).toContain("0 °C");
  expect(reportText(report)).not.toContain("bpm");
});
test("a failed share does not expose errors and can be retried", async () => {
  const share = jest
    .spyOn(Share, "share")
    .mockRejectedValueOnce(new Error("PRIVATE DATA"))
    .mockResolvedValue({ action: Share.sharedAction, activityType: "text" });
  await render(<DoctorOutput report={makeConsultation(week, new Set())} />);
  const press = () => fireEvent.press(screen.getByRole("button", { name: "Partager le texte" }));
  await press();
  expect(await screen.findByRole("alert")).toBeVisible();
  expect(screen.queryByText(/PRIVATE DATA/)).toBeNull();
  await press();
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  expect(share).toHaveBeenCalledTimes(2);
});
