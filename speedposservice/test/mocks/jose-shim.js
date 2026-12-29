// jose@6 is ESM-only (no "require" export condition at all). Tests never
// hit real JWT verification - PermissionsGuard is overridden to attach a
// fixed AuthClaims object directly - so TokenVerifierService's constructor
// and methods are never actually called; these stubs only need to exist
// so requiring the module doesn't crash the whole test suite.
function createRemoteJWKSet() {
  return () => {
    throw new Error('jose is stubbed in tests - TokenVerifierService should never be called when PermissionsGuard is overridden');
  };
}

async function jwtVerify() {
  throw new Error('jose is stubbed in tests - TokenVerifierService should never be called when PermissionsGuard is overridden');
}

module.exports = { createRemoteJWKSet, jwtVerify };
