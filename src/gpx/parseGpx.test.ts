import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { GpxParseError, parseGpx } from "./parseGpx";

class XmlElement {
  readonly children: XmlElement[] = [];
  readonly localName: string;
  text = "";

  constructor(
    readonly tagName: string,
    private readonly attributes: Record<string, string> = {},
  ) {
    this.localName = tagName.split(":").at(-1)!;
  }

  get textContent(): string {
    return this.text + this.children.map((child) => child.textContent).join("");
  }

  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null;
  }
}

class XmlDocument {
  constructor(readonly documentElement: XmlElement) {}

  getElementsByTagName(): XmlElement[] {
    const elements: XmlElement[] = [];
    const visit = (element: XmlElement): void => {
      elements.push(element);
      element.children.forEach(visit);
    };
    visit(this.documentElement);
    return elements;
  }
}

function parserErrorDocument(): XmlDocument {
  return new XmlDocument(new XmlElement("parsererror"));
}

// Production uses the native browser API. This minimal test DOM keeps Vitest's
// Node environment dependency-free while exercising namespace/localName behavior.
class TestDomParser {
  parseFromString(xml: string): XmlDocument {
    const tokens = xml
      .replace(/<\?[^>]*\?>|<!--[\s\S]*?-->/g, "")
      .match(/<[^>]+>|[^<]+/g);
    if (!tokens) return parserErrorDocument();

    const stack: XmlElement[] = [];
    let root: XmlElement | undefined;
    for (const token of tokens) {
      if (!token.startsWith("<")) {
        if (stack.length > 0) stack.at(-1)!.text += token;
        continue;
      }
      if (token.startsWith("<!")) continue;
      if (token.startsWith("</")) {
        const closingName = token.slice(2, -1).trim();
        if (stack.pop()?.tagName !== closingName) return parserErrorDocument();
        continue;
      }

      const selfClosing = token.endsWith("/>");
      const content = token.slice(1, selfClosing ? -2 : -1).trim();
      const tagName = content.match(/^[^\s]+/)?.[0];
      if (!tagName) return parserErrorDocument();
      const attributes: Record<string, string> = {};
      for (const match of content.matchAll(/([^\s=]+)\s*=\s*["']([^"']*)["']/g)) {
        attributes[match[1]] = match[2];
      }
      const element = new XmlElement(tagName, attributes);
      if (stack.length > 0) stack.at(-1)!.children.push(element);
      else if (root) return parserErrorDocument();
      else root = element;
      if (!selfClosing) stack.push(element);
    }

    return root && stack.length === 0 ? new XmlDocument(root) : parserErrorDocument();
  }
}

beforeAll(() => vi.stubGlobal("DOMParser", TestDomParser));
afterAll(() => vi.unstubAllGlobals());

describe("parseGpx", () => {
  it("parses namespace-prefixed route points and ignores waypoints", () => {
    const route = parseGpx(`
      <g:gpx xmlns:g="urn:test">
        <g:wpt lat="50" lon="19"><g:name>Not on route</g:name></g:wpt>
        <g:rte>
          <g:name>Ridge route</g:name>
          <g:rtept lat="50" lon="19"><g:ele>410.5</g:ele></g:rtept>
          <g:rtept lat="50.001" lon="19" />
        </g:rte>
      </g:gpx>
    `);

    expect(route.name).toBe("Ridge route");
    expect(route.segments).toHaveLength(1);
    expect(route.segments[0].points).toHaveLength(2);
    expect(route.segments[0].points[0].elevationM).toBe(410.5);
    expect(route.totalDistanceM).toBeCloseTo(111.2, 0);
  });

  it("preserves track segments without adding a connecting distance", () => {
    const route = parseGpx(`
      <gpx><trk><trkseg>
        <trkpt lat="0" lon="0"/><trkpt lat="0" lon="0.001"/>
      </trkseg><trkseg>
        <trkpt lat="1" lon="1"/><trkpt lat="1" lon="1.001"/>
      </trkseg></trk></gpx>
    `);

    expect(route.segments).toHaveLength(2);
    expect(route.segments[1].points[0].distanceM).toBe(
      route.segments[0].points[1].distanceM,
    );
    expect(route.totalDistanceM).toBeCloseTo(222.4, 0);
    expect(route.warnings).toEqual([
      expect.objectContaining({ code: "disconnected-segment", segmentIndex: 1 }),
    ]);
  });

  it("warns about large gaps inside a segment", () => {
    const route = parseGpx(
      `<gpx><trk><trkseg><trkpt lat="0" lon="0"/><trkpt lat="0" lon="0.02"/></trkseg></trk></gpx>`,
    );
    expect(route.warnings[0]).toEqual(
      expect.objectContaining({ code: "large-gap", segmentIndex: 0, pointIndex: 1 }),
    );
  });

  it.each([
    ["", "empty"],
    ["<gpx><trk></gpx>", "valid XML"],
    ["<not-gpx/>", "not a GPX"],
    ["<gpx><wpt lat=\"1\" lon=\"2\"/></gpx>", "track or route points"],
    ["<gpx><rte><rtept lat=\"1\" lon=\"2\"/></rte></gpx>", "no usable path"],
    [
      "<gpx><rte><rtept lat=\"91\" lon=\"2\"/><rtept lat=\"1\" lon=\"2\"/></rte></gpx>",
      "invalid latitude or longitude",
    ],
    [
      "<gpx><rte><rtept lon=\"2\"/><rtept lat=\"1\" lon=\"2\"/></rte></gpx>",
      "invalid latitude or longitude",
    ],
  ])("reports invalid input: %s", (xml, message) => {
    expect(() => parseGpx(xml)).toThrowError(GpxParseError);
    expect(() => parseGpx(xml)).toThrow(message);
  });
});
