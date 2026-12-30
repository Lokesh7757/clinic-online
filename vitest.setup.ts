// Safe test-only environment defaults so unit/integration tests that import
// SQL Server service modules do not fail env schema parsing at import time.
process.env.AUTH_SECRET ||= "test-only-auth-secret-32-chars-minimum";
process.env.MONGODB_URI ||= "mongodb://127.0.0.1:27017/clinic-test-unused";
