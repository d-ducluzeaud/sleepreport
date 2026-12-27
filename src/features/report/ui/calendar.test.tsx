import { beforeEach, expect, jest, test } from "@jest/globals";
import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { useWindowDimensions } from "react-native";
import { NightCalendar } from "./calendar";

jest.mock("react-native", () => {
  const mock = { useWindowDimensions: jest.fn<typeof useWindowDimensions>() };
  Object.setPrototypeOf(mock, jest.requireActual<object>("react-native"));
  return mock;
});

function resize(width: number, fontScale = 1) {
  jest.mocked(useWindowDimensions).mockReturnValue({ width, height: 844, fontScale, scale: 2 });
}
beforeEach(() => resize(390));

const december = Array.from({ length: 31 }, (_, index) => ({
  date: "2026-12-" + String(index + 1).padStart(2, "0"),
  status: "complete" as const,
  minutes: 448,
}));
function calendar() {
  return {
    days: december,
    selectedDate: "2026-12-13",
    list: false,
    onListChange: jest.fn<(list: boolean) => void>(),
    onSelectDate: jest.fn<(date: string) => void>(),
  };
}
const sunday = "dimanche 13 décembre 2026, 7 heures 28 minutes de sommeil enregistré";

test("starts each week on Monday and selects an ISO morning without changing props", async () => {
  const props = calendar();
  await render(<NightCalendar {...props} />);
  expect(
    screen
      .getAllByText(/^(Lun|Mar|Mer|Jeu|Ven|Sam|Dim)$/, { includeHiddenElements: true })
      .map((node) => node.children[0]),
  ).toEqual(["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"]);
  const firstWeek = within(screen.getByTestId("calendar-week-0"));
  expect(firstWeek.getAllByRole("button")).toHaveLength(6);
  expect(firstWeek.getByRole("button", { name: /^mardi 1 décembre/ })).toHaveStyle({
    minWidth: 44,
    minHeight: 44,
  });
  expect(firstWeek.getByRole("button", { name: /^dimanche 6 décembre/ })).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: sunday, selected: true })).toBeOnTheScreen();
  expect(screen.getByText("Complète")).toBeOnTheScreen();
  expect(screen.queryByText("Incomplète")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: /^jeudi 31 décembre/ }));
  expect(props.onSelectDate).toHaveBeenCalledWith("2026-12-31");
  expect(screen.getByRole("button", { name: sunday, selected: true })).toBeOnTheScreen();
});

test("distinguishes gaps and conflicts, preserves selection and never displays partial totals", async () => {
  const props = calendar();
  const days = december.map((day, index) => {
    if (index === 3) return { ...day, status: "empty" as const };
    if (index === 4) return { ...day, status: "absent" as const };
    if (index === 17) return { ...day, status: "incomplete" as const };
    if (index === 18) return { ...day, status: "conflict" as const };
    return day;
  });
  await render(<NightCalendar {...props} days={days} />);
  for (const label of ["Complète", "Incomplète", "Sans données", "Données incohérentes"])
    expect(screen.getByText(label)).toBeOnTheScreen();
  expect(
    screen.getByRole("button", { name: "vendredi 4 décembre 2026, Sans données" }),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole("button", { name: "samedi 5 décembre 2026, Sans données" }),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole("button", { name: "samedi 19 décembre 2026, Données incohérentes" }),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Liste" }));
  expect(props.onListChange).toHaveBeenCalledWith(true);
  await screen.rerender(<NightCalendar {...props} days={days} list />);
  expect(screen.getByRole("button", { name: sunday, selected: true })).toContainElement(
    screen.getByText("Dimanche 13"),
  );
  expect(screen.getAllByText("7 h 28")).toHaveLength(27);
  expect(screen.getAllByText("Sans données")).toHaveLength(2);
  expect(screen.getByText("Données incohérentes")).toBeOnTheScreen();
  await fireEvent.press(screen.getByText("Nuit incomplète"));
  expect(props.onSelectDate).toHaveBeenCalledWith("2026-12-18");
  await fireEvent.press(screen.getByRole("button", { name: "Grille" }));
  expect(props.onListChange).toHaveBeenLastCalledWith(false);
  await screen.rerender(<NightCalendar {...props} days={days} selectedDate="2026-12-18" />);
  expect(
    screen.getByRole("button", {
      name: "vendredi 18 décembre 2026, Nuit incomplète",
      selected: true,
    }),
  ).toBeOnTheScreen();
});

test("keeps every date available in a month with no data, including a sixth week", async () => {
  const props = calendar();
  const days = december
    .slice(0, 30)
    .map((day) => ({ date: day.date.replace("-12-", "-11-"), status: "empty" as const }));
  await render(<NightCalendar {...props} days={days} selectedDate="2026-11-01" />);
  expect(screen.getAllByRole("button", { name: /Sans données/ })).toHaveLength(30);
  expect(within(screen.getByTestId("calendar-week-0")).getAllByRole("button")).toHaveLength(1);
  await fireEvent.press(
    within(screen.getByTestId("calendar-week-5")).getByRole("button", {
      name: /^lundi 30 novembre/,
    }),
  );
  expect(props.onSelectDate).toHaveBeenCalledWith("2026-11-30");
});

test("uses the available width and enlarged text to fall back without changing the saved mode", async () => {
  const props = calendar();
  const layout = (width: number) =>
    fireEvent(screen.getByTestId("night-calendar"), "layout", {
      nativeEvent: { layout: { width } },
    });
  await render(<NightCalendar {...props} />);
  await layout(307);
  expect(screen.queryByRole("button", { name: "Grille" })).toBeNull();
  expect(screen.getByText("Dimanche 13")).toBeOnTheScreen();
  await layout(308);
  expect(screen.getByRole("button", { name: "Grille", selected: true })).toHaveStyle({
    minWidth: 44,
    minHeight: 44,
  });
  resize(430, 2);
  await layout(390);
  expect(screen.getByRole("button", { name: sunday, selected: true })).toHaveStyle({
    minHeight: 44,
    flexDirection: "column",
  });
  expect(props.onListChange).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText("Lundi 14"));
  expect(props.onSelectDate).toHaveBeenCalledWith("2026-12-14");
});

test("distinguishes zero sleep from an unavailable duration on a narrow phone", async () => {
  resize(320);
  const days = december.map((day, index) => ({ ...day, minutes: [0, 1, 60, 61][index] ?? 448 }));
  await render(<NightCalendar {...calendar()} days={days} />);
  for (const [value, speech] of [
    ["0 min", "0 minute"],
    ["1 min", "1 minute"],
    ["1 h 00", "1 heure"],
    ["1 h 01", "1 heure 1 minute"],
  ] as const) {
    expect(
      screen.getByRole("button", { name: new RegExp(", " + speech + " de sommeil enregistré$") }),
    ).toContainElement(screen.getByText(value));
  }
});
