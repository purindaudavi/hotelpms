const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const ts = require("typescript");
const { transformSource, SourceInspectorTextPlugin } = require("../scripts/source-inspector-loader.cjs");

const fixturePath = "D:/Project with spaces/app/fixture.tsx";
function evaluate(code) {
  const compiled = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    reportDiagnostics: true
  });
  assert.equal(compiled.diagnostics.length, 0);
  const loaded = new Module(__filename, module);
  loaded.filename = __filename;
  loaded.paths = module.paths;
  loaded._compile(compiled.outputText, __filename);
  return loaded.exports;
}
function build(code) {
  return evaluate(transformSource(code, fixturePath));
}
function descriptors(element) {
  return JSON.parse(element.props["data-insp-text"] || "[]");
}

test("two instances of a shared component retain their own title literal sources", () => {
  const source = [
    'function Card({title: heading}) { return <dt>{heading}<span>icon</span></dt>; }',
    'export const first = <Card title="Arrivals" />;',
    'export const second = <Card title="Checkouts today" />;'
  ].join("\n");
  const { first, second } = build(source);
  assert.deepEqual(descriptors(first.type(first.props)), [{ index: 0, prop: "title" }]);
  assert.deepEqual(descriptors(second.type(second.props)), [{ index: 0, prop: "title" }]);
  assert.deepEqual(first.props["data-insp-source-props"].title, { filePath: fixturePath, line: 2, column: 34 });
  assert.deepEqual(second.props["data-insp-source-props"].title, { filePath: fixturePath, line: 3, column: 35 });
});

test("props member access and function expressions preserve explicit prop identity", () => {
  const { first, second } = build([
    'const Card = (props) => <p>{props.title}</p>;',
    'const Other = function render({title: label}) { return <p>{label}</p>; };',
    'export const first = <Card title={"First"} />;',
    'export const second = <Other title={`Second`} />;'
  ].join("\n"));
  assert.deepEqual(descriptors(first.type(first.props)), [{ index: 0, prop: "title" }]);
  assert.deepEqual(descriptors(second.type(second.props)), [{ index: 0, prop: "title" }]);
});

test("native Windows resource paths and CRLF files retain symbol bindings and coordinates", () => {
  const code = 'function Card({title}) { return <p>{title}</p>; }\r\nexport const card = <Card title="Title" />;';
  const transformed = transformSource(code, fixturePath.replace(/\//g, "\\"));
  const { card } = evaluate(transformed);
  assert.deepEqual(descriptors(card.type(card.props)), [{ index: 0, prop: "title" }]);
  assert.deepEqual(card.props["data-insp-source-props"].title, { filePath: fixturePath, line: 2, column: 33 });
  assert.equal(transformed.split("\r\n").length, 2);
});

test("child indices follow emitted React slots through indentation, comments, spaces, and nested elements", () => {
  const { card } = build([
    'function Card({title}) { return <dt>',
    '  {/* comment */}',
    '  {title} <span>icon</span>{"tail"}',
    '</dt>; }',
    'export const card = <Card title="Checkouts today" />;'
  ].join("\n"));
  const host = card.type(card.props);
  assert.equal(host.props.children[0], "Checkouts today");
  assert.equal(host.props.children[1], " ");
  assert.equal(host.props.children[2].type, "span");
  assert.equal(host.props.children[3], "tail");
  assert.deepEqual(descriptors(host).map(({ index }) => index), [0, 1, 3]);
});

test("instrumentation does not evaluate render expressions a second time", () => {
  const { card, count } = build([
    'let calls = 0;',
    'function read() { calls++; return "once"; }',
    'export const card = <p>{read()}{"literal"}</p>;',
    'export const count = calls;'
  ].join("\n"));
  assert.equal(count, 1);
  assert.deepEqual(card.props.children, ["once", "literal"]);
  assert.deepEqual(descriptors(card).map(({ index }) => index), [1]);
});

test("shadowed bindings and captured outer props cannot be attributed to a different component", () => {
  const { outer, mapped } = build([
    'function Outer({title}) {',
    '  function Inner({title: own}) { return <p>{title}</p>; }',
    '  return <Inner title="Inner" />;',
    '}',
    'function List({title}) { return ["item"].map(title => <p>{title}</p>); }',
    'export const outer = <Outer title="Outer" />;',
    'export const mapped = <List title="List" />;'
  ].join("\n"));
  const inner = outer.type(outer.props);
  assert.deepEqual(descriptors(inner.type(inner.props)), []);
  assert.deepEqual(descriptors(mapped.type(mapped.props)[0]), []);
});

test("later spreads or expressions do not retain stale literal-prop provenance", () => {
  const { items } = build([
    'function Card(props) { return <p>{props.title}</p>; }',
    'const props = { title: "Override" };',
    'export const items = [<Card title="First" {...props} />, <Card {...props} title="Last" />];'
  ].join("\n"));
  assert.equal(items[0].props["data-insp-source-props"], undefined);
  assert.equal(items[1].props["data-insp-source-props"].title.line, 3);
});

test("Xray preserves original coordinates for adjacent JSX tags after instrumentation", async () => {
  const source = 'export const items = <><span>one</span><span>two</span></>;';
  const transformed = transformSource(source, __filename);
  const { transformCode } = require("@code-inspector/core");
  const processed = await transformCode({ content: transformed, filePath: __filename, fileType: "jsx" });
  const { items } = evaluate(processed);
  assert.ok(items.props.children[0].props["data-insp-path"].endsWith(":1:24:span"));
  assert.ok(items.props.children[1].props["data-insp-path"].endsWith(":1:40:span"));
  assert.equal(transformed.split("\n").length, source.split("\n").length);
});

test("the preloader is last in development and absent from production", () => {
  const plugin = new SourceInspectorTextPlugin();
  const development = { context: "/project", options: { mode: "development", module: { rules: [{ loader: "xray" }] } } };
  plugin.apply(development);
  assert.equal(development.options.module.rules.length, 2);
  assert.equal(development.options.module.rules[1].enforce, "pre");
  const production = { options: { mode: "production", module: { rules: [] } } };
  plugin.apply(production);
  assert.deepEqual(production.options.module.rules, []);
});

test("Fragment and React.Fragment retain valid props through both inspector transforms", async () => {
  const source = [
    'import React, { Fragment } from "react";',
    'export const first = <Fragment key="one"><span>First</span></Fragment>;',
    'export const second = <React.Fragment key="two"><span>Second</span></React.Fragment>;'
  ].join("\n");
  const { transformCode } = require("@code-inspector/core");
  const transformed = await transformCode({ content: transformSource(source, __filename), filePath: __filename, fileType: "jsx" });
  const { first, second } = evaluate(transformed);
  assert.deepEqual(Object.keys(first.props), ["children"]);
  assert.deepEqual(Object.keys(second.props), ["children"]);
  assert.ok(first.props.children.props["data-insp-path"].endsWith(":2:42:span"));
  assert.ok(second.props.children.props["data-insp-path"].endsWith(":3:49:span"));
});

test("the provenance loader recognizes aliased React Fragment imports", () => {
  const { group } = build('import {Fragment as Group} from "react"; export const group = <Group><span>Text</span></Group>;');
  assert.deepEqual(Object.keys(group.props), ["children"]);
  assert.ok(group.props.children.props["data-insp-path"]);
});
