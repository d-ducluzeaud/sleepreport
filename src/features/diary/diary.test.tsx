import { expect, jest, test } from "@jest/globals";
import { render, screen, fireEvent } from "@testing-library/react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { Diary } from "./diary";

const openDiary = () =>
  render(
    <SafeAreaInsetsContext.Provider value={{ left: 0, top: 44, right: 0, bottom: 34 }}>
      <Diary onHome={jest.fn()} />
    </SafeAreaInsetsContext.Provider>,
  );
const button = (name: string) => screen.getByRole("button", { name });
const press = (name: string) => fireEvent.press(button(name));

test("an explicit negative answer is distinct from skipping a question", async () => {
  await openDiary();
  const choice = "Fatigue au réveil, Aucune";
  expect(button(choice)).not.toBeSelected();
  await press(choice);
  expect(button(choice)).toBeSelected();
  await press("Relire mes réponses");
  expect(screen.getByLabelText("Fatigue au réveil, Aucune")).toBeVisible();
  expect(screen.getAllByText("Sans réponse")).toHaveLength(3);
});

test("the morning review allows changing, removing and clearing optional answers", async () => {
  await openDiary();
  const fatigue = "Fatigue au réveil, Forte";
  const rest = "Sommeil réparateur, Non";
  const sleepy = "Somnolence hier en journée, Légère";
  const context = "Élément marquant cette nuit, Bruit";
  for (const name of [fatigue, rest, sleepy, context]) await press(name);
  await press("Relire mes réponses");
  for (const name of [fatigue, rest, sleepy, context])
    expect(screen.getByLabelText(name)).toBeVisible();
  await press("Modifier mes réponses");
  await press(fatigue);
  expect(button(fatigue)).not.toBeSelected();
  await press("Sommeil réparateur, Oui");
  expect(button(rest)).not.toBeSelected();
  await press("Relire mes réponses");
  for (const name of [
    "Fatigue au réveil, Sans réponse",
    "Sommeil réparateur, Oui",
    sleepy,
    context,
  ])
    expect(screen.getByLabelText(name)).toBeVisible();
  await press("Tout effacer");
  expect(screen.queryAllByRole("button", { selected: true })).toHaveLength(0);
  await press("Relire mes réponses");
  expect(screen.getAllByText("Sans réponse")).toHaveLength(4);
  expect(screen.queryByRole("button", { name: "Tout effacer" })).toBeNull();
});
