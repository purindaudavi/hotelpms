module.exports = function compileFixture(source) {
  const ts = require(this.getOptions().typescript);
  return ts.transpileModule(source, {
    fileName: this.resourcePath,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.ReactJSXDev,
      esModuleInterop: true,
    },
  }).outputText;
};
