import type { NextConfig } from "next";


const nextConfig: NextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [{ source: "/backend/:path*", destination: "http://localhost:3500/api/:path*" }];
  },  ///remove
  webpack: (config, { dev }) => {
    if (dev && process.env.NEXT_PUBLIC_SOURCE_INSPECTOR === "1") {
      const { xrayPlugin } = require("@stinsky/xray/plugin");
      const { SourceInspectorTextPlugin } = require("./scripts/source-inspector-loader.cjs");
      config.plugins.push(
        xrayPlugin({ bundler: "webpack", editor: "code" }),
        new SourceInspectorTextPlugin()
      );
    }
    return config;
  }
};

export default nextConfig;
