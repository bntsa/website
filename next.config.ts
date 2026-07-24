import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
    typescript: {
        ignoreBuildErrors: true,
    },
    // UniComp problem crops are pre-rendered WebP at a fixed size; the optimizer
    // would only re-encode them for no gain.
    images: { unoptimized: true },
    // Pin the workspace root: a package-lock.json further up the tree
    // (C:\Users\artma) otherwise makes Next infer the wrong root.
    turbopack: { root: __dirname },
};

export default nextConfig;
