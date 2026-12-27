import { describe, it } from "node:test";
import {
  assertNoMessages,
  assertSeveralMessages,
  assertSingleMessage,
  createMockReportError,
} from "../reporting/ReportError.testUtils.ts";
import { parsePkgValue } from "../utils/pkgJsonUtils.ts";
import {
  checkMissingSatisfiesVersions,
  checkSatisfiesVersion,
} from "./checkSatisfiesVersions.ts";

describe("checkSatisfiesVersion", () => {
  const { mockReportError, messages } = createMockReportError();

  const check = (value: string, range: string): void => {
    const parsedPkg = parsePkgValue({
      name: "test",
      devDependencies: { test: value },
    });
    checkSatisfiesVersion(
      mockReportError,
      parsedPkg.devDependencies!.test!,
      range,
    );
  };

  it("should return no error when the range is satisfied", () => {
    check("1.0.0", "^1.0.0");
    assertNoMessages(messages);
  });

  it('should return no error when the version is "workspace:*"', () => {
    check("workspace:*", "^2.0.0");
    assertNoMessages(messages);
  });

  it("should report a link: specifier instead of throwing", () => {
    check("link:../test", "^1.0.0");
    assertSingleMessage(messages, {
      errorMessage: "Invalid",
      errorTarget: "dependencyValue",
      errorDetails: '"link:../test" should satisfies "^1.0.0"',
      onlyWarns: undefined,
      dependency: {
        name: "test",
        fieldName: "devDependencies",
        value: "link:../test",
      },
    });
  });

  it("should return an error when the range is not satisfied", () => {
    check("1.0.0", "^2.0.0");
    assertSingleMessage(messages, {
      errorMessage: "Invalid",
      errorTarget: "dependencyValue",
      errorDetails: '"1.0.0" should satisfies "^2.0.0"',
      dependency: {
        name: "test",
        fieldName: "devDependencies",
        value: "1.0.0",
      },
      onlyWarns: undefined,
    });
  });

  it("should suggest the expected version when the range is an exact version", () => {
    check("1.0.0", "2.0.0");
    const dependency = {
      name: "test",
      fieldName: "devDependencies",
      value: "1.0.0",
    } as const;
    assertSeveralMessages(messages, [
      {
        errorMessage: "Invalid",
        errorTarget: "dependencyValue",
        errorDetails: '"1.0.0" should satisfies "2.0.0"',
        dependency,
        onlyWarns: undefined,
        suggestions: [[dependency, "2.0.0", "Use version 2.0.0"]],
      },
    ]);
  });
});

describe("checkMissingSatisfiesVersions", () => {
  const { mockReportError, messages } = createMockReportError();

  it("should return no error when the dependency is declared", () => {
    checkMissingSatisfiesVersions(
      mockReportError,
      parsePkgValue({ name: "test", devDependencies: { test: "1.0.0" } }),
      "devDependencies",
      { test: "^1.0.0" },
    );
    assertNoMessages(messages);
  });

  it("should return an error when the dependency is missing", () => {
    checkMissingSatisfiesVersions(
      mockReportError,
      parsePkgValue({ name: "test", devDependencies: { test2: "1.0.0" } }),
      "devDependencies",
      { test: "^1.0.0" },
    );
    assertSingleMessage(messages, {
      errorMessage: 'Missing "test" in "devDependencies"',
      errorDetails: 'should satisfies "^1.0.0"',
      dependency: { name: "test", fieldName: "devDependencies" },
      onlyWarns: undefined,
    });
  });

  it("should accept the dependency in any of the accepted types", () => {
    checkMissingSatisfiesVersions(
      mockReportError,
      parsePkgValue({ name: "test", dependencies: { test: "1.0.0" } }),
      ["devDependencies", "dependencies"],
      { test: "^1.0.0" },
    );
    assertNoMessages(messages);
  });

  it("should report several accepted types without a field name", () => {
    checkMissingSatisfiesVersions(
      mockReportError,
      parsePkgValue({ name: "test" }),
      ["devDependencies", "dependencies"],
      { test: "^1.0.0" },
    );
    assertSingleMessage(messages, {
      errorMessage: 'Missing "test" in "devDependencies" or "dependencies"',
      errorDetails: 'should satisfies "^1.0.0"',
      dependency: { name: "test" },
      onlyWarns: undefined,
    });
  });
});

describe("commented ranges", () => {
  const { mockReportError, messages } = createMockReportError();

  it("should report the comment of the configured range", () => {
    const parsedPkg = parsePkgValue({
      name: "test",
      devDependencies: { test: "1.0.0" },
    });
    checkSatisfiesVersion(mockReportError, parsedPkg.devDependencies!.test!, {
      range: "^2.0.0",
      comment: "2.x fixes a data loss",
    });
    assertSingleMessage(messages, {
      errorMessage: "Invalid",
      errorTarget: "dependencyValue",
      errorDetails: '"1.0.0" should satisfies "^2.0.0"',
      dependency: {
        name: "test",
        fieldName: "devDependencies",
        value: "1.0.0",
      },
      onlyWarns: undefined,
      comment: "2.x fixes a data loss",
    });
  });

  it("should report the comment of a missing dependency", () => {
    checkMissingSatisfiesVersions(
      mockReportError,
      parsePkgValue({ name: "test" }),
      "devDependencies",
      { test: { range: "^2.0.0", comment: "needed by the build" } },
    );
    assertSingleMessage(messages, {
      errorMessage: 'Missing "test" in "devDependencies"',
      errorDetails: 'should satisfies "^2.0.0"',
      dependency: { name: "test", fieldName: "devDependencies" },
      onlyWarns: undefined,
      comment: "needed by the build",
    });
  });
});
