export type SourceLocation = {
  filePath: string;
  line: string;
  column: string;
};

type Props = Record<string, unknown> & { children?: unknown };
type Fiber = {
  memoizedProps?: Props;
  alternate?: Fiber | null;
  _debugOwner?: Fiber | null;
};
type TextSource = { index: number; prop?: string; source?: unknown };
export type SourceSelection = { source: SourceLocation; rect: DOMRect };

function sourceLocation(value: unknown): SourceLocation | null {
  if (!value || typeof value !== "object") return null;
  const { filePath, line, column } = value as Record<string, unknown>;
  if (typeof filePath !== "string" || !filePath || !/^[1-9]\d*$/.test(String(line))
    || !/^[1-9]\d*$/.test(String(column))) return null;
  return { filePath, line: String(line), column: String(column) };
}

export function parseSourceLocation(value: string): SourceLocation | null {
  // Parse from the right so Windows drive letters remain part of the path.
  const match = /^(.*):(\d+):(\d+):[^:]+$/.exec(value);
  return match ? sourceLocation({ filePath: match[1], line: match[2], column: match[3] }) : null;
}

function committedFiber(element: Element): Fiber | null {
  const properties = element as unknown as Record<string, unknown>;
  const keys = Object.keys(properties);
  const fiberKey = keys.find((key) => key.startsWith("__reactFiber$"));
  const propsKey = keys.find((key) => key.startsWith("__reactProps$"));
  const fiber = fiberKey ? properties[fiberKey] as Fiber : null;
  const props = propsKey ? properties[propsKey] : null;
  if (!fiber || !props) return null;
  // React keeps the mount fiber on the DOM node, but updates committed props.
  if (fiber.memoizedProps === props) return fiber;
  if (fiber.alternate && fiber.alternate.memoizedProps === props) return fiber.alternate;
  return null;
}

function directText(child: unknown): string {
  if (typeof child === "string" || typeof child === "number" || typeof child === "bigint") return String(child);
  if (Array.isArray(child)) return child.map(directText).join("");
  if (child && typeof child === "object") {
    const element = child as { type?: unknown; props?: Props };
    if (element.type === Symbol.for("react.fragment")) return directText(element.props?.children);
  }
  return "";
}

function textRange(nodes: Text[], start: number, end: number): Range | null {
  const range = document.createRange();
  let offset = 0;
  let started = false;
  for (const node of nodes) {
    const next = offset + node.length;
    if (!started && start < next) {
      range.setStart(node, start - offset);
      started = true;
    }
    if (started && end <= next) {
      range.setEnd(node, end - offset);
      return range;
    }
    offset = next;
  }
  return null;
}

function textSelection(element: Element, x: number, y: number): SourceSelection | null {
  const metadata = element.getAttribute("data-insp-text");
  if (!metadata) return null;
  let descriptors: TextSource[];
  try {
    descriptors = JSON.parse(metadata);
  } catch {
    return null;
  }
  if (!Array.isArray(descriptors)) return null;
  const fiber = committedFiber(element);
  if (!fiber?.memoizedProps) return null;
  const children = fiber.memoizedProps.children;
  const slots = Array.isArray(children) ? children : [children];
  const texts = slots.map(directText);
  const nodes = Array.from(element.childNodes).filter((node): node is Text => node.nodeType === Node.TEXT_NODE);
  // Components may produce additional DOM text. Never guess its provenance.
  if (nodes.map((node) => node.data).join("") !== texts.join("")) return null;

  for (const descriptor of descriptors) {
    if (!Number.isInteger(descriptor.index) || descriptor.index < 0 || descriptor.index >= slots.length) continue;
    const value = slots[descriptor.index];
    if (typeof value !== "string" && typeof value !== "number" && typeof value !== "bigint") continue;
    const text = texts[descriptor.index];
    if (!text) continue;
    let source = sourceLocation(descriptor.source);
    if (descriptor.prop) {
      // _debugOwner identifies the JSX author even when a wrapper renders children.
      const ownerProps = fiber._debugOwner?.memoizedProps;
      const sources = ownerProps?.["data-insp-source-props"];
      if (ownerProps?.[descriptor.prop] !== value || !sources || typeof sources !== "object") continue;
      source = sourceLocation((sources as Record<string, unknown>)[descriptor.prop]);
    }
    if (!source) continue;
    const start = texts.slice(0, descriptor.index).reduce((total, part) => total + part.length, 0);
    const range = textRange(nodes, start, start + text.length);
    if (!range) continue;
    for (const rect of Array.from(range.getClientRects())) {
      if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
        return { source, rect: range.getBoundingClientRect() };
      }
    }
  }
  return null;
}

export function findSourceSelection(element: Element, x: number, y: number): SourceSelection | null {
  const text = textSelection(element, x, y);
  if (text) return text;
  let current: Element | null = element;
  while (current) {
    const value = current.getAttribute("data-insp-path");
    const source = value ? parseSourceLocation(value) : null;
    if (source) return { source, rect: element.getBoundingClientRect() };
    current = current.parentElement;
  }
  return null;
}
