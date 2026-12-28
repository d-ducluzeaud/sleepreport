import { expect, jest, test } from "@jest/globals";
import { act } from "react";
import { createRoot } from "test-renderer";
import { ConsultationScreen } from "./consultation-screen";

jest.mock("./doctor-output", () => jest.requireActual("./doctor-output.web"));
jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

test("the visible consultation controls inherit French on the web", async () => {
  const root = createRoot({ createRefValue: () => new EventTarget() });
  try {
    await act(async () =>
      root.render(<ConsultationScreen onHome={jest.fn()} readSleep={async () => null} />),
    );
    const controls = root.container.queryAll(
      (node) =>
        node.props["lang"] === "fr" &&
        node.queryAll((child) => child.props["role"] === "checkbox").length === 5,
    );
    expect(controls).toHaveLength(1);
  } finally {
    await act(async () => root.unmount());
  }
});

const nights = Array.from({ length: 7 }, (_, index) => ({
  date: "2026-12-" + String(7 + index).padStart(2, "0"),
  onset: "23:00",
  wake: "07:00",
  sleep: "7 h 45",
  awake: "15 min",
  sleepMinutes: 465,
  awakeMinutes: 15,
}));
const week = {
  period: "7 jours",
  complete: 7,
  total: 7,
  sleep: "7 h 45",
  awake: "15 min",
  sleepMinutes: 465,
  awakeMinutes: 15,
  nights: nights,
  months: [],
} as const;

// The Expo preset's window lacks the browser event API.
function browserEvents() {
  const events = new EventTarget();
  const add = jest.fn(events.addEventListener.bind(events));
  const remove = jest.fn(events.removeEventListener.bind(events));
  const previous = {
    addEventListener: Object.getOwnPropertyDescriptor(window, "addEventListener"),
    removeEventListener: Object.getOwnPropertyDescriptor(window, "removeEventListener"),
  };
  Object.defineProperties(window, {
    addEventListener: { configurable: true, value: add },
    removeEventListener: { configurable: true, value: remove },
  });
  return {
    dispatch: (type: string, persisted = false) =>
      act(async () => {
        events.dispatchEvent(Object.assign(new Event(type), { persisted }));
      }),
    restore() {
      for (const key of ["addEventListener", "removeEventListener"] as const) {
        if (previous[key]) Object.defineProperty(window, key, previous[key]);
        else Reflect.deleteProperty(window, key);
      }
    },
    add,
    remove,
  };
}

test.each([
  ["pageshow", "selection"],
  ["pageshow", "preview"],
  ["pagehide", "preview"],
] as const)("persisted %s clears the %s without leaving consultation", async (event, step) => {
  const root = createRoot({ createRefValue: () => new EventTarget() });
  const browser = browserEvents();
  const home = jest.fn();
  const choices = () =>
    root.container
      .queryAll((node) => node.props["role"] === "checkbox")
      .map((node): unknown => node.props["aria-checked"]);
  const paper = () => root.container.queryAll((node) => node.props["id"] === "minuit-paper");
  const text = (value: string) => root.container.queryAll((node) => node.children.includes(value));
  async function press(title: string) {
    const [control] = root.container.queryAll(
      (node) =>
        node.props["aria-label"] === title ||
        (node.type === "button" &&
          node.queryAll((child) => child.children.includes(title)).length > 0),
    );
    const props:
      | { onClick?: (event: Pick<MouseEvent, "altKey" | "stopPropagation">) => void }
      | undefined = control?.props;
    const click = props?.onClick;
    if (typeof click !== "function") throw new Error("Missing control: " + title);
    await act(async () => click({ altKey: false, stopPropagation: jest.fn() }));
  }
  try {
    await act(async () =>
      root.render(
        <ConsultationScreen
          onHome={home}
          readSleep={async () => ({
            ...week,
            period: "30 jours",
            complete: 28,
            total: 30,
            nights: [],
            months: [
              {
                label: "14–30 novembre",
                start: "2026-11-14",
                end: "2026-11-30",
                complete: 16,
                total: 17,
                sleep: "7 h 45",
                awake: "15 min",
                sleepMinutes: 465,
                awakeMinutes: 15,
              },
              {
                label: "1–13 décembre",
                start: "2026-12-01",
                end: "2026-12-13",
                sleepMinutes: 465,
                awakeMinutes: 15,
                complete: 12,
                total: 13,
                sleep: "7 h 45",
                awake: "15 min",
              },
            ],
          })}
        />,
      ),
    );
    await press("30 jours");
    expect(text("Du 14 novembre au 13 décembre 2026")).toHaveLength(1);
    await press("Fréquence cardiaque");
    expect(choices()).toEqual([true, false, false, false, false]);
    if (step === "preview") await press("Voir l’aperçu");
    await browser.dispatch("pageshow");
    await browser.dispatch("focus");
    await browser.dispatch("afterprint");
    if (step === "preview") {
      expect(paper()).toHaveLength(1);
      const paragraph =
        "Données simulées. Réveils du 14 novembre au 13 décembre 2026, heure de Paris. 28 nuits complètes sur 30. 2 nuits exclues faute de données suffisantes. Par nuit complète, on compte en moyenne 7\u00a0h\u00a045 de sommeil et 15\u00a0min d’éveil cumulé pendant l’enregistrement. Ce relevé ne permet pas de poser un diagnostic.";
      expect(text(paragraph)).toHaveLength(2);
      expect(text("1–13 décembre")).toHaveLength(2);
      expect(text("Constantes du 7 au 13 décembre 2026 uniquement")).toHaveLength(2);
      expect(text("Imprimer ou enregistrer en PDF")).toHaveLength(1);
      expect(text("Télécharger le texte")).toHaveLength(1);
      expect(text("Télécharger le CSV")).toHaveLength(1);
    } else {
      expect(choices()).toEqual([true, false, false, false, false]);
    }
    await browser.dispatch(event, true);
    expect(choices()).toEqual([false, false, false, false, false]);
    expect(text("Du 7 au 13 décembre 2026")).toHaveLength(1);
    expect(text("Sommeil seul")).toHaveLength(1);
    expect(text("Aperçu du rapport")).toHaveLength(0);
    expect(text("Imprimer ou enregistrer en PDF")).toHaveLength(0);
    expect(text("Télécharger le texte")).toHaveLength(0);
    expect(text("Télécharger le CSV")).toHaveLength(0);
    expect(paper()).toHaveLength(0);
    expect(home).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    browser.restore();
  }
  for (const [type, listener] of browser.add.mock.calls) {
    if (type === "pageshow" || type === "pagehide")
      expect(browser.remove).toHaveBeenCalledWith(type, listener);
  }
});
