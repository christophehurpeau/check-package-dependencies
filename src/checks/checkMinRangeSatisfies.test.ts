import { describe, it } from "node:test";
import {
  assertNoMessages,
  assertSingleMessage,
  createMockReportError,
} from "../reporting/ReportError.testUtils.ts";
import type { PackageJson } from "../utils/packageTypes.ts";
import { parsePkgValue } from "../utils/pkgJsonUtils.ts";
import { checkDependencyMinRangeSatisfies } from "./checkMinRangeSatisfies.ts";

const checkDependencies = (
  reportError: Parameters<typeof checkDependencyMinRangeSatisfies>[0],
  pkgContent: PackageJson,
): void => {
  const parsedPkg = parsePkgValue({ name: "test", ...pkgContent });
  const dependencyValue = parsedPkg.dependencies?.test1;
  if (!dependencyValue) return;

  checkDependencyMinRangeSatisfies(
    reportError,
    dependencyValue,
    parsedPkg,
    "devDependencies",
  );
};

describe("checkDependencyMinRangeSatisfies", () => {
  const { mockReportError, messages } = createMockReportError();

  it("should return no error when the compared dependency type is not set", () => {
    checkDependencies(mockReportError, { dependencies: { test1: "^1.1.0" } });
    assertNoMessages(messages);
  });

  describe("expect no error", () => {
    const testCases: [string, PackageJson][] = [
      [
        "exact dev dependency and exact dependency",
        {
          dependencies: { test1: "1.1.0" },
          devDependencies: { test1: "1.1.0" },
        },
      ],
      [
        "exact dev dependency and caret range dependency",
        {
          dependencies: { test1: "^1.1.0" },
          devDependencies: { test1: "1.1.0" },
        },
      ],
      [
        "exact dev dependency and tilde range dependency",
        {
          dependencies: { test1: "~1.1.0" },
          devDependencies: { test1: "1.1.0" },
        },
      ],
      [
        "exact dev dependency and >= range dependency",
        {
          dependencies: { test1: ">=1.1.0" },
          devDependencies: { test1: "1.1.0" },
        },
      ],
      [
        "caret range dev dependency and >= range dependency",
        {
          dependencies: { test1: ">=1.1.0" },
          devDependencies: { test1: "^1.1.0" },
        },
      ],
      [
        "* dependency",
        {
          dependencies: { test1: "*" },
          devDependencies: { test1: "^1.1.0" },
        },
      ],
      [
        "workspace:* dependency",
        {
          dependencies: { test1: "workspace:*" },
          devDependencies: { test1: "^1.1.0" },
        },
      ],
      [
        "workspace:* dev dependency",
        {
          dependencies: { test1: "^1.1.0" },
          devDependencies: { test1: "workspace:*" },
        },
      ],
    ];

    for (const [description, pkgContent] of testCases) {
      it(`should have no error when ${description}`, () => {
        checkDependencies(mockReportError, pkgContent);
        assertNoMessages(messages);
      });
    }
  });

  describe("expect error when the dependency is invalid", () => {
    const testCases: [
      description: string,
      pkgContent: PackageJson,
      errorMessage: string,
      errorDetails: string,
      fixTo: string,
    ][] = [
      [
        "exact dev dependency is higher than exact dependency",
        {
          dependencies: { test1: "1.1.0" },
          devDependencies: { test1: "1.0.0" },
        },
        'Invalid "1.1.0" in "dependencies"',
        '"1.1.0" should satisfies "1.0.0" from "devDependencies"',
        "1.0.0",
      ],
      [
        "exact dev dependency is higher than caret range dependency",
        {
          dependencies: { test1: "^1.0.0" },
          devDependencies: { test1: "1.1.0" },
        },
        'Invalid "^1.0.0" in "dependencies"',
        '"^1.0.0" should satisfies "1.1.0" from "devDependencies"',
        "^1.1.0",
      ],
      [
        "exact dev dependency is lower than caret range dependency",
        {
          dependencies: { test1: "^1.1.0" },
          devDependencies: { test1: "1.0.0" },
        },
        'Invalid "^1.1.0" in "dependencies"',
        '"^1.1.0" should satisfies "1.0.0" from "devDependencies"',
        "^1.0.0",
      ],
      [
        "exact dev dependency is higher than tilde range dependency",
        {
          dependencies: { test1: "~1.0.0" },
          devDependencies: { test1: "1.1.0" },
        },
        'Invalid "~1.0.0" in "dependencies"',
        '"~1.0.0" should satisfies "1.1.0" from "devDependencies"',
        "~1.1.0",
      ],
      [
        "exact dev dependency is lower than tilde range dependency",
        {
          dependencies: { test1: "~1.1.0" },
          devDependencies: { test1: "1.0.0" },
        },
        'Invalid "~1.1.0" in "dependencies"',
        '"~1.1.0" should satisfies "1.0.0" from "devDependencies"',
        "~1.0.0",
      ],
      [
        "exact dev dependency is higher than >= range dependency",
        {
          dependencies: { test1: ">=1.0.0" },
          devDependencies: { test1: "1.1.0" },
        },
        'Invalid ">=1.0.0" in "dependencies"',
        '">=1.0.0" should satisfies "1.1.0" from "devDependencies"',
        ">=1.1.0",
      ],
      [
        "exact dev dependency is lower than >= range dependency",
        {
          dependencies: { test1: ">=1.1.0" },
          devDependencies: { test1: "1.0.0" },
        },
        'Invalid ">=1.1.0" in "dependencies"',
        '">=1.1.0" should satisfies "1.0.0" from "devDependencies"',
        ">=1.0.0",
      ],
    ];

    for (const [
      description,
      pkgContent,
      errorMessage,
      errorDetails,
      fixTo,
    ] of testCases) {
      it(`should error when ${description}`, () => {
        checkDependencies(mockReportError, pkgContent);
        assertSingleMessage(messages, {
          errorMessage,
          errorDetails,
          dependency: {
            name: "test1",
            fieldName: "dependencies",
            value: pkgContent.dependencies?.test1,
          },
          errorTarget: "dependencyValue",
          fixTo,
        });
      });
    }
  });

  describe("fix keeps the operator of the first comparator of the dependency range", () => {
    const testCases: [range: string, fixTo: string][] = [
      ["^1.2", "^2.0.0"],
      ["^1", "^2.0.0"],
      ["~1.2.3", "~2.0.0"],
      ["~>1.0.0", "~>2.0.0"],
      [">= 1.0.0", ">=2.0.0"],
      ["< 2.0.0", "<2.0.0"],
      ["<=1.0.0", "<=2.0.0"],
      [">1.0.0", ">2.0.0"],
      ["=1.0.0", "=2.0.0"],
      ["=1", "=2.0.0"],
      ["v1.0.0", "2.0.0"],
      ["^v1.0.0", "^2.0.0"],
      ["=v1.0.0", "=2.0.0"],
      ["  ^1.0.0  ", "^2.0.0"],
      ["^1.0.0-beta.1", "^2.0.0"],
      ["^1.0.0+build.1", "^2.0.0"],
      ["~1.0.0-rc.1+build", "~2.0.0"],
      ["1", "2.0.0"],
      ["1.2", "2.0.0"],
      ["1.x", "2.0.0"],
      ["1.2.x", "2.0.0"],
      ["^1.x", "^2.0.0"],
      ["~1.*", "~2.0.0"],
      ["x", "2.0.0"],
      ["~x", "2.0.0"],
      [">=1.0.0 <2.0.0", ">=2.0.0"],
      ["^1.0.0 || ^2.0.0", "^2.0.0"],
      ["1.0.0 - 1.0.5", "2.0.0"],
    ];

    for (const [range, fixTo] of testCases) {
      it(`should fix "${range}" to "${fixTo}"`, () => {
        checkDependencies(mockReportError, {
          dependencies: { test1: range },
          devDependencies: { test1: "2.0.0" },
        });
        assertSingleMessage(messages, {
          errorMessage: `Invalid "${range}" in "dependencies"`,
          errorDetails: `"${range}" should satisfies "2.0.0" from "devDependencies"`,
          dependency: {
            name: "test1",
            fieldName: "dependencies",
            value: range,
          },
          errorTarget: "dependencyValue",
          fixTo,
        });
      });
    }
  });
});
