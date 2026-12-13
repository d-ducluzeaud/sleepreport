import assert from "node:assert/strict";
import { test } from "node:test";

import { selectIosPilotRevision } from "./ios-pilot-revision.ts";

const main = "1".repeat(64);
const head = "2".repeat(64);
const base = "3".repeat(64);
const repo = { id: 76 };
const baseline = { main, repositoryId: "76", pullRequest: "", expectedHead: "" };
const targetingPr = { ...baseline, pullRequest: "7", expectedHead: head };
const openPr = {
  number: 7,
  state: "open",
  head: { sha: head, repo },
  base: { ref: "main", sha: base, repo },
};

test("uses the immutable main revision when no PR inputs are provided", () => {
  assert.deepEqual(
    selectIosPilotRevision(baseline, () => assert.fail("unnecessary GitHub call")),
    {
      head: main,
      base: main,
      pullRequest: "",
    },
  );
});

test("resolves the selected PR's exact head and observed base", () => {
  assert.deepEqual(
    selectIosPilotRevision(targetingPr, (number) => {
      assert.equal(number, "7");
      return openPr;
    }),
    { head, base, pullRequest: "7" },
  );
});

test("accepts SHA-1 GitHub repositories alongside SHA-256", () => {
  const sha1 = "a".repeat(40);
  assert.deepEqual(
    selectIosPilotRevision({ ...baseline, main: sha1 }, () =>
      assert.fail("unnecessary GitHub call"),
    ),
    { head: sha1, base: sha1, pullRequest: "" },
  );
});

test("rejects malformed main and repository context before any GitHub call", () => {
  for (const input of [
    { ...baseline, main: "refs/heads/main" },
    { ...baseline, repositoryId: "0" },
  ]) {
    assert.throws(
      () => selectIosPilotRevision(input, () => assert.fail("unexpected GitHub call")),
      /Invalid dispatch revision or repository identifier/,
    );
  }
});

test("rejects unpaired, malformed, nonhex or noncanonical inputs before any GitHub call", () => {
  for (const input of [
    { ...baseline, pullRequest: "7" },
    { ...baseline, expectedHead: head },
    ...["0", "07", "-7", "7?foo", "/7", "7\n8"].map((pullRequest) => ({
      ...targetingPr,
      pullRequest,
    })),
    ...["abc", "A".repeat(40), "x".repeat(64), head + "\n", "a".repeat(63), "a".repeat(65)].map(
      (expectedHead) => ({ ...targetingPr, expectedHead }),
    ),
  ]) {
    assert.throws(
      () => selectIosPilotRevision(input, () => assert.fail("unexpected GitHub call")),
      /Provide a PR number and its full commit SHA together/,
    );
  }
});

test("rejects a stale head, fork, closed PR, wrong base, and malformed metadata", () => {
  for (const response of [
    null,
    {},
    { ...openPr, number: 8 },
    { ...openPr, state: "closed" },
    { ...openPr, head: null },
    { ...openPr, head: { ...openPr.head, sha: "4".repeat(64) } },
    { ...openPr, head: { ...openPr.head, repo: null } },
    { ...openPr, head: { ...openPr.head, repo: { id: 77 } } },
    { ...openPr, base: null },
    { ...openPr, base: { ...openPr.base, ref: "release" } },
    { ...openPr, base: { ...openPr.base, sha: "main" } },
    { ...openPr, base: { ...openPr.base, sha: [base] } },
    { ...openPr, base: { ...openPr.base, sha: base + "\n" } },
    { ...openPr, base: { ...openPr.base, repo: null } },
    { ...openPr, base: { ...openPr.base, repo: { id: 77 } } },
  ]) {
    assert.throws(
      () => selectIosPilotRevision(targetingPr, () => response),
      /Expected an open same-repository PR targeting main at the requested head/,
    );
  }
});
