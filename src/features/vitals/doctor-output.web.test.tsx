import { expect, jest, test } from "@jest/globals";
import { act } from "react";
import { createRoot } from "test-renderer";
import { DoctorOutput, PrintPrivacy } from "./doctor-output.web";
import { makeConsultation } from "./model/consultation";

jest.mock("react-native", () => jest.requireActual("react-native-web"));

const rows = Array.from({ length: 7 }, (_, i) => ({
  date: "2026-12-" + String(7 + i).padStart(2, "0"),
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
  nights: rows,
  months: [],
} as const;

test("web export warns about external copies without promising local storage", async () => {
  const root = createRoot({ createRefValue: () => new EventTarget() });
  try {
    await act(async () => root.render(<DoctorOutput report={makeConsultation(week, new Set())} />));
    const paragraphs = root.container
      .queryAll((node) => node.type === "p")
      .map((node) => String(node.props["children"]));
    expect(paragraphs).toContain(
      "Une copie peut être conservée hors de l’application. Vérifiez l’emplacement et le destinataire.",
    );
    expect(paragraphs.join(" ")).not.toContain("restera sur votre appareil");
  } finally {
    await act(async () => root.unmount());
  }
});

test("print privacy hides the app during printing outside the report preview", async () => {
  const root = createRoot({ createRefValue: () => new EventTarget() });
  try {
    await act(async () => root.render(<PrintPrivacy />));
    const styles = root.container.queryAll((node) => node.type === "style");
    expect(styles.map((node) => String(node.props["children"]))).toContain(
      "@media print {body>div {display:none!important}}",
    );
  } finally {
    await act(async () => root.unmount());
  }
});

test("the print surface removes withdrawn columns and never renders the journal", async () => {
  const root = createRoot({ createRefValue: () => new EventTarget() });
  const headings = () =>
    root.container
      .queryAll((node) => node.type === "th" && node.props["scope"] === "row")
      .map((node) => String(node.props["children"]));
  try {
    await act(async () =>
      root.render(
        <DoctorOutput
          report={makeConsultation(week, new Set(["sdnnMs", "spo2Percent", "wristDeltaC"]))}
        />,
      ),
    );
    expect(headings()).toContain("Variabilité de la fréquence cardiaque");
    expect(headings()).toContain("Saturation en oxygène");
    expect(headings()).toContain("Température au poignet (écart)");
    expect(headings()).not.toContain("Fréquence cardiaque");
    expect(headings()).not.toContain("Fatigue au réveil");
    await act(async () => root.render(<DoctorOutput report={makeConsultation(week, new Set())} />));
    expect(root.container.queryAll((node) => node.type === "table")).toHaveLength(1);
    expect(headings()).not.toContain("Variabilité de la fréquence cardiaque");
    expect(headings()).not.toContain("Saturation en oxygène");
    expect(headings()).not.toContain("Température au poignet (écart)");
  } finally {
    await act(async () => root.unmount());
  }
});

function webOutput() {
  const root = createRoot({ createRefValue: () => new EventTarget() });
  const report = makeConsultation(week, new Set(["wristDeltaC"]));
  const alertText = () =>
    root.container
      .queryAll((node) => node.props["role"] === "alert")
      .flatMap((node) => node.children);
  async function press(title: string) {
    const [button] = root.container.queryAll(
      (node) =>
        node.type === "button" &&
        node.queryAll((child) => child.children.includes(title)).length > 0,
    );
    const props:
      | { onClick?: (event: Pick<MouseEvent, "altKey" | "stopPropagation">) => void }
      | undefined = button?.props;
    const click = props?.onClick;
    if (typeof click !== "function") throw new Error("Missing button: " + title);
    await act(async () => {
      click({ altKey: false, stopPropagation: jest.fn() });
    });
  }
  return {
    render: () => act(async () => root.render(<DoctorOutput report={report} />)),
    unmount: () => act(async () => root.unmount()),
    press,
    alertText,
  };
}

// The Expo Jest preset provides a window without browser APIs.
function installBrowserApi(name: "print" | "document" | "CSS", value: unknown) {
  const previous = Object.getOwnPropertyDescriptor(window, name);
  Object.defineProperty(window, name, { configurable: true, value });
  return () => {
    if (previous) Object.defineProperty(window, name, previous);
    else Reflect.deleteProperty(window, name);
  };
}

function unavailable() {
  throw new Error("synthetic-private-marker");
}

test("printing requires a click and a successful retry clears the generic alert", async () => {
  const view = webOutput();
  const print = jest.fn<() => void>().mockImplementationOnce(unavailable);
  const restore = installBrowserApi("print", print);
  const supports = jest.fn((query: string) => query === "selector(:has(#minuit-paper))");
  const restoreCss = installBrowserApi("CSS", { supports });
  try {
    await view.render();
    expect(print).not.toHaveBeenCalled();
    expect(supports).not.toHaveBeenCalled();
    await view.press("Imprimer ou enregistrer en PDF");
    expect(supports).toHaveBeenCalledWith("selector(:has(#minuit-paper))");
    expect(print).toHaveBeenCalledTimes(1);
    expect(view.alertText()).toEqual(["Export indisponible. Réessayez."]);
    await view.press("Imprimer ou enregistrer en PDF");
    expect(print).toHaveBeenCalledTimes(2);
    expect(view.alertText()).toEqual([]);
  } finally {
    restoreCss();
    restore();
    await view.unmount();
  }
});

test.each([undefined, {}, { supports: () => false }])(
  "without :has() support, printing offers text instead of a blank page (CSS = %p)",
  async (css) => {
    const view = webOutput();
    const print = jest.fn();
    const restore = installBrowserApi("print", print);
    const restoreCss = installBrowserApi("CSS", css);
    try {
      await view.render();
      expect(view.alertText()).toEqual([]);
      await view.press("Imprimer ou enregistrer en PDF");
      expect(print).not.toHaveBeenCalled();
      expect(view.alertText()).toEqual([
        "Ce navigateur ne permet pas d’imprimer le rapport. Utilisez « Télécharger le texte » pour obtenir un fichier TXT.",
      ]);
    } finally {
      restoreCss();
      restore();
      await view.unmount();
    }
  },
);

test("a webview with :has() but no print dialog offers a text download", async () => {
  const view = webOutput();
  const restore = installBrowserApi("print", undefined);
  const restoreCss = installBrowserApi("CSS", { supports: () => true });
  try {
    await view.render();
    await view.press("Imprimer ou enregistrer en PDF");
    expect(view.alertText()).toEqual([
      "Ce navigateur ne permet pas d’imprimer le rapport. Utilisez « Télécharger le texte » pour obtenir un fichier TXT.",
    ]);
  } finally {
    restoreCss();
    restore();
    await view.unmount();
  }
});

test.each([
  ["Télécharger le texte", "Minuit.txt", "text/plain;charset=utf-8", ["−0,2 °C", "Non mesuré"]],
  [
    "Télécharger le CSV",
    "Minuit.csv",
    "text/csv;charset=utf-8",
    ['"-0,2"', '"2026-12-10"', '"Sommeil (min)"'],
  ],
] as const)(
  "download exports only the preview on click and revokes each URL even if the click fails (%s)",
  async (title, filename, mime, expected) => {
    const view = webOutput();
    const link = {
      href: "",
      download: "",
      click: jest.fn<() => void>().mockImplementationOnce(unavailable),
    };
    const createElement = jest.fn<(tag: string) => typeof link>().mockReturnValue(link);
    const restore = installBrowserApi("document", { createElement });
    try {
      jest.useFakeTimers();
      const create = jest
        .spyOn(URL, "createObjectURL")
        .mockReturnValueOnce("blob:first")
        .mockReturnValueOnce("blob:retry");
      const revoke = jest.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
      await view.render();
      expect(create).not.toHaveBeenCalled();
      expect(link.click).not.toHaveBeenCalled();

      await view.press(title);
      expect(link.click).toHaveBeenCalledTimes(1);
      expect(link.href).toBe("blob:first");
      expect(view.alertText()).toEqual(["Export indisponible. Réessayez."]);
      jest.runOnlyPendingTimers();
      expect(revoke).toHaveBeenCalledTimes(1);
      expect(revoke).toHaveBeenCalledWith("blob:first");

      await view.press(title);
      expect(view.alertText()).toEqual([]);
      expect(createElement).toHaveBeenCalledWith("a");
      expect(link.click).toHaveBeenCalledTimes(2);
      expect(link.download).toBe(filename);
      expect(link.href).toBe("blob:retry");
      expect(create).toHaveBeenCalledTimes(2);
      const file = create.mock.calls[1]?.[0];
      if (!(file instanceof Blob)) throw new Error("Missing text download");
      expect(file.type).toBe(mime);
      const text = await file.text();
      expect(text).toContain("Température au poignet");
      for (const value of expected) expect(text).toContain(value);
      expect(text).toContain("Données simulées. Ce relevé ne permet pas de poser un diagnostic.");
      expect(text).not.toMatch(/cardiaque|respiratoire|oxygène|SDNN|Fatigue/);
      jest.runOnlyPendingTimers();
      expect(revoke).toHaveBeenCalledTimes(2);
      expect(revoke).toHaveBeenLastCalledWith("blob:retry");
    } finally {
      jest.restoreAllMocks();
      jest.useRealTimers();
      restore();
      await view.unmount();
    }
  },
);
