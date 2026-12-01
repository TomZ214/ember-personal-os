import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The React Compiler memoises components and hooks at build time, so a
  // change re-renders only what really depends on it. The whole codebase
  // passes the compiler's lint rules (eslint-plugin-react-hooks 7), which is
  // what makes switching it on safe.
  reactCompiler: true,
  env: {
    NEXT_PUBLIC_APP_REVISION: process.env.COMMIT_REF ?? "development",
  },
};

export default nextConfig;
