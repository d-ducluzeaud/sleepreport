import { expect, test } from "@jest/globals";
import { consultationPdf } from "./consultation-pdf.ts";

test("the portable adapter offers no native PDF handoff", () => {
  expect(consultationPdf).toBeNull();
});
