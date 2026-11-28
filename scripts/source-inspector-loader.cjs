const ts = require("typescript");
const { CodeInspectorEscapeTags } = require("@code-inspector/core");

const textAttribute = "data-insp-text";
const propsAttribute = "data-insp-source-props";
const pathAttribute = "data-insp-path";
const excludedTags = new Set(CodeInspectorEscapeTags.map((tag) => tag.toLowerCase()));

function unwrap(expression) {
  while (expression && (ts.isParenthesizedExpression(expression)
    || ts.isAsExpression(expression) || ts.isTypeAssertionExpression(expression)
    || ts.isNonNullExpression(expression) || ts.isSatisfiesExpression(expression))) {
    expression = expression.expression;
  }
  return expression;
}

function componentName(node) {
  if (node.name && ts.isIdentifier(node.name) && /^[A-Z]/.test(node.name.text)) return node.name.text;
  let parent = node.parent;
  while (parent && (ts.isCallExpression(parent) || ts.isParenthesizedExpression(parent))) parent = parent.parent;
  return parent && ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name) ? parent.name.text : "";
}

// JSX discards indentation on separate lines, but preserves a same-line space.
function hasRenderedText(text) {
  const lines = text.split(/\r\n|\r|\n/);
  return lines.some((line, index) => {
    let value = line.replace(/\t/g, " ");
    if (index !== 0) value = value.replace(/^ +/, "");
    if (index !== lines.length - 1) value = value.replace(/ +$/, "");
    return value.length > 0;
  });
}

function transformSource(source, filename) {
  const options = { noLib: true, noResolve: true, jsx: ts.JsxEmit.Preserve, target: ts.ScriptTarget.Latest };
  const sourceFile = ts.createSourceFile(filename, source, options.target, true, ts.ScriptKind.TSX);
  const host = ts.createCompilerHost(options);
  const canonical = (name) => {
    const normalized = name.replace(/\\/g, "/");
    return ts.sys.useCaseSensitiveFileNames ? normalized : normalized.toLowerCase();
  };
  host.getSourceFile = (name) => canonical(name) === canonical(filename) ? sourceFile : undefined;
  const program = ts.createProgram([filename], options, host);
  const checker = program.getTypeChecker();
  const propertyBindings = new Map();
  const propsBindings = new Map();
  const excludedReactImports = new Set();
  const edits = [];
  const filePath = filename.replace(/\\/g, "/");

  const location = (node, start = node.getStart(sourceFile)) => {
    const { line, character } = sourceFile.getLineAndCharacterOfPosition(start);
    return { filePath, line: line + 1, column: character + 1 };
  };
  const symbol = (node) => checker.getSymbolAtLocation(node);

  function collectBindings(node) {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text === "react") {
      const bindings = node.importClause?.namedBindings;
      if (bindings && ts.isNamedImports(bindings)) {
        for (const imported of bindings.elements) {
          const name = imported.propertyName || imported.name;
          if (excludedTags.has(name.text.toLowerCase())) {
            const binding = symbol(imported.name);
            if (binding) excludedReactImports.add(binding);
          }
        }
      }
    }
    if ((ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node))
      && /^[A-Z]/.test(componentName(node))) {
      const parameter = node.parameters[0];
      if (parameter && ts.isIdentifier(parameter.name)) {
        const binding = symbol(parameter.name);
        if (binding) propsBindings.set(binding, node);
      } else if (parameter && ts.isObjectBindingPattern(parameter.name)) {
        for (const element of parameter.name.elements) {
          if (element.dotDotDotToken || !ts.isIdentifier(element.name)) continue;
          const property = element.propertyName || element.name;
          if (!ts.isIdentifier(property) && !ts.isStringLiteral(property)) continue;
          const binding = symbol(element.name);
          if (binding) propertyBindings.set(binding, { prop: property.text, owner: node });
        }
      }
    }
    ts.forEachChild(node, collectBindings);
  }
  collectBindings(sourceFile);

  function propFor(expression) {
    let owner = expression.parent;
    while (owner && !ts.isFunctionLike(owner)) owner = owner.parent;
    if (!owner) return undefined;
    expression = unwrap(expression);
    if (ts.isIdentifier(expression)) {
      const binding = propertyBindings.get(symbol(expression));
      return binding && binding.owner === owner ? binding.prop : undefined;
    }
    if (ts.isPropertyAccessExpression(expression) && ts.isIdentifier(expression.expression)
      && propsBindings.get(symbol(expression.expression)) === owner) return expression.name.text;
    if (ts.isElementAccessExpression(expression) && ts.isIdentifier(expression.expression)
      && propsBindings.get(symbol(expression.expression)) === owner && ts.isStringLiteral(expression.argumentExpression)) {
      return expression.argumentExpression.text;
    }
    return undefined;
  }

  function textSources(element) {
    const entries = [];
    let index = 0;
    for (const child of element.children) {
      if (ts.isJsxText(child)) {
        const raw = child.getFullText(sourceFile);
        if (!hasRenderedText(raw)) continue;
        const firstText = raw.search(/\S/);
        entries.push({ index, source: location(child, child.pos + Math.max(0, firstText)) });
      } else if (ts.isJsxExpression(child)) {
        if (!child.expression) continue;
        // A spread child can expand into an unknown number of React child slots.
        if (child.dotDotDotToken) return [];
        const expression = unwrap(child.expression);
        if (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression)
          || ts.isNumericLiteral(expression)) {
          entries.push({ index, source: location(expression) });
        } else {
          const prop = propFor(expression);
          if (prop) entries.push({ index, prop });
        }
      }
      index += 1;
    }
    return entries;
  }

  function literalProps(opening) {
    const entries = Object.create(null);
    for (const attribute of opening.attributes.properties) {
      if (ts.isJsxSpreadAttribute(attribute)) {
        // A later spread can replace every preceding literal value.
        for (const name of Object.keys(entries)) delete entries[name];
        continue;
      }
      const name = attribute.name.getText(sourceFile);
      delete entries[name];
      const initializer = attribute.initializer;
      if (!initializer || name.startsWith("data-insp-")) continue;
      const value = ts.isJsxExpression(initializer) ? unwrap(initializer.expression) : initializer;
      if (value && (ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value))) {
        entries[name] = location(value);
      }
    }
    if (ts.isJsxOpeningElement(opening) && opening.parent.children.some((child) =>
      ts.isJsxText(child) ? hasRenderedText(child.getFullText(sourceFile)) : !ts.isJsxExpression(child) || Boolean(child.expression))) {
      delete entries.children;
    }
    return entries;
  }

  function visit(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(sourceFile);
      if (excludedTags.has(tag.toLowerCase()) || excludedTags.has(tag.split(".").pop().toLowerCase())
        || ts.isIdentifier(node.tagName) && excludedReactImports.has(symbol(node.tagName))) {
        // React.Fragment accepts only key/children. Preserve Xray's excluded
        // tags while still visiting nested JSX (including fallback props).
        ts.forEachChild(node, visit);
        return;
      }
      const intrinsic = /^[a-z]/.test(tag) && !tag.includes(".");
      const existing = new Set(node.attributes.properties.filter(ts.isJsxAttribute)
        .map((attribute) => attribute.name.getText(sourceFile)));
      const attrs = [];
      if (!existing.has(pathAttribute)) {
        const own = location(node);
        attrs.push(`${pathAttribute}={${JSON.stringify(`${filePath}:${own.line}:${own.column}:${tag}`)}}`);
      }
      if (!intrinsic && !existing.has(propsAttribute)) {
        const sources = literalProps(node);
        if (Object.keys(sources).length) attrs.push(`${propsAttribute}={${JSON.stringify(sources)}}`);
      }
      if (intrinsic && ts.isJsxOpeningElement(node) && !existing.has(textAttribute)) {
        const entries = textSources(node.parent);
        if (entries.length) attrs.push(`${textAttribute}={${JSON.stringify(JSON.stringify(entries))}}`);
      }
      if (attrs.length) {
        const position = node.end - (ts.isJsxSelfClosingElement(node) ? 2 : 1);
        edits.push({ position, text: ` ${attrs.join(" ")} ` });
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
  // In-place insertions preserve source newlines; all coordinates above were
  // captured before insertion, including sibling elements on the same line.
  edits.sort((a, b) => b.position - a.position);
  for (const edit of edits) source = source.slice(0, edit.position) + edit.text + source.slice(edit.position);
  return source;
}

module.exports = function sourceInspectorLoader(source) {
  if (this.cacheable) this.cacheable(true);
  if (this.mode === "production") return source;
  return transformSource(source, this.resourcePath);
};
module.exports.transformSource = transformSource;

class SourceInspectorTextPlugin {
  apply(compiler) {
    if (compiler.options.mode !== "development") return;
    // Register after Xray in config.plugins. Webpack executes matching pre-loaders
    // from right to left, so this last rule receives the original source first.
    compiler.options.module.rules.push({
      test: /\.[jt]sx$/,
      include: compiler.context,
      exclude: /node_modules/,
      enforce: "pre",
      use: [{ loader: __filename }]
    });
  }
}
module.exports.SourceInspectorTextPlugin = SourceInspectorTextPlugin;
