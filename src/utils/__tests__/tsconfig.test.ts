import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';
import ts from 'typescript';

const PROJECT_ROOT = process.cwd();

describe('TypeScript & TSX Configuration', () => {
  it('enables esModuleInterop, jsx, and strict mode explicitly in tsconfig.json', () => {
    const configPath = path.join(PROJECT_ROOT, 'tsconfig.json');
    const configFile = ts.readConfigFile(configPath, ts.sys.readFile);
    assert.equal(configFile.error, undefined);

    const parsed = ts.parseJsonConfigFileContent(
      configFile.config,
      ts.sys,
      PROJECT_ROOT
    );

    assert.equal(parsed.errors.length, 0);
    assert.equal(parsed.options.esModuleInterop, true);
    assert.equal(parsed.options.jsx, ts.JsxEmit.ReactNative);
    assert.equal(parsed.options.strict, true);
  });

  it('compiles app/(tabs)/_layout.tsx and all project TSX files without esModuleInterop or --jsx errors', () => {
    const configPath = path.join(PROJECT_ROOT, 'tsconfig.json');
    const configFile = ts.readConfigFile(configPath, ts.sys.readFile);
    const parsed = ts.parseJsonConfigFileContent(
      configFile.config,
      ts.sys,
      PROJECT_ROOT
    );

    const tabLayoutPath = path.join(PROJECT_ROOT, 'app', '(tabs)', '_layout.tsx');
    assert.ok(
      parsed.fileNames.includes(tabLayoutPath),
      'Expected app/(tabs)/_layout.tsx to be included by tsconfig.json'
    );

    const program = ts.createProgram({
      rootNames: parsed.fileNames,
      options: parsed.options,
    });

    const diagnostics = ts
      .getPreEmitDiagnostics(program)
      .filter((diag) => diag.category === ts.DiagnosticCategory.Error);

    const formatted = diagnostics.map((d) => {
      const msg = ts.flattenDiagnosticMessageText(d.messageText, '\n');
      const file = d.file ? path.relative(PROJECT_ROOT, d.file.fileName) : 'global';
      return `${file} (TS${d.code}): ${msg}`;
    });

    assert.deepEqual(formatted, []);
  });
});
