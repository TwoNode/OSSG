import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CaseListRow } from "@/ossg/domain/cases";
import {
  checkLabel,
  PlanRowActions,
} from "@/ossg/web/components/regularization/PlanRowActions";

const row = (over: Partial<CaseListRow> = {}): CaseListRow => ({
  id: "plan-1",
  nameOnPlan: "MR TEST OWNERONE",
  planNumber: "LS/D/RG/LA 538",
  areaName: "West",
  stage: "EXAMINATION",
  returned: false,
  updatedAt: "2026-12-18T10:00:00.000Z",
  version: 3,
  pdfId: "pdf-1",
  cadId: "cad-1",
  signedCopy: false,
  verification: { status: "PASSED", score: 98.4, problems: [], current: true },
  can: { submit: false, approve: true },
  next: "SURVEYOR_GENERAL",
  ...over,
});

const html = (
  r: CaseListRow,
  service: "REGULARIZATION" | "REVOCATION" = "REGULARIZATION"
) =>
  renderToStaticMarkup(
    createElement(PlanRowActions, {
      row: r,
      service,
      onOutcome: () => {},
      onChanged: async () => {},
    })
  );

describe("the buttons on a list row", () => {
  it("gives an officer on their own queue every button, and approval to send on", () => {
    const out = html(row());
    for (const label of [
      "View PDF",
      "Download CAD",
      "View on map",
      "View check",
      "Approve and send on",
    ]) {
      expect(out).toContain(label);
    }
    expect(out).not.toContain("Download signed copy");
    expect(out).toContain("/ossg/regularization/map?plan=plan-1");
  });

  it("offers the first stage's officer 'Check and send', not approval", () => {
    const out = html(
      row({ can: { submit: true, approve: false }, next: "EXAMINATION" })
    );
    expect(out).toContain("Check and send");
    expect(out).not.toContain("Approve and send on");
  });

  it("on All plans: the PDF, the signed copy and the map, and nothing that changes the plan", () => {
    const out = html(
      row({
        stage: "SIGNED",
        can: { submit: false, approve: false },
        next: null,
        signedCopy: true,
      })
    );
    expect(out).toContain("View PDF");
    expect(out).toContain("Download signed copy");
    expect(out).toContain("View on map");
    expect(out).not.toContain("Approve and send");
    expect(out).not.toContain("Check and send");
    expect(out).not.toContain("No CAD yet");
  });

  it("says plainly when a file is not there yet", () => {
    const out = html(row({ pdfId: null, cadId: null, verification: null }));
    expect(out).toContain("No PDF yet");
    expect(out).toContain("No CAD yet");
  });

  it("points Revocation's map link at Revocation's map", () => {
    expect(html(row(), "REVOCATION")).toContain(
      "/ossg/revocation/map?plan=plan-1"
    );
  });
});

describe("the line a row shows for the drawing's check", () => {
  it("reads each result, with its score, and marks one that is out of date", () => {
    expect(checkLabel(row())).toEqual({
      text: "Drawing passed 98%",
      tone: "success",
    });
    expect(
      checkLabel(
        row({
          verification: {
            status: "FAILED",
            score: 41,
            problems: ["x"],
            current: false,
          },
        })
      )
    ).toEqual({ text: "Drawing failed 41% (out of date)", tone: "error" });
    expect(
      checkLabel(
        row({
          verification: {
            status: "NEEDS_REVIEW",
            score: null,
            problems: [],
            current: true,
          },
        })
      )
    ).toEqual({ text: "Drawing needs a look", tone: "warning" });
    expect(checkLabel(row({ verification: null }))).toEqual({
      text: "Drawing not checked",
      tone: "muted",
    });
  });
});
