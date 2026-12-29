// @nestjs/config@12 ships ESM-only (no CJS build at all - see its
// package.json "exports"), which ts-jest/CommonJS Jest can't require().
// The app only ever calls ConfigModule.forRoot({ isGlobal }) and
// ConfigService.get()/getOrThrow() - both trivial over process.env - so
// tests map the real package to this shim (see jest-e2e.json's
// moduleNameMapper) instead of fighting Jest's ESM loader for one package.
// Production code is untouched; this file is never part of the real build.
class ConfigService {
  get(key, defaultValue) {
    return process.env[key] ?? defaultValue;
  }

  getOrThrow(key) {
    const value = process.env[key];
    if (value === undefined) {
      throw new Error(`Configuration key "${key}" does not exist`);
    }
    return value;
  }
}

class ConfigModule {
  static forRoot(options) {
    return {
      module: ConfigModule,
      global: options?.isGlobal ?? false,
      providers: [ConfigService],
      exports: [ConfigService],
    };
  }
}

module.exports = { ConfigModule, ConfigService };
